package migrate

import (
	"io/fs"
	"path"
	"slices"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
)

// ModuleFS pairs a canonical migration module name (e.g. "erp", "jobs", or an
// extension module) with an fs.FS containing `<module>/*.sql` files.
type ModuleFS struct {
	Module string
	FS     fs.FS
}

var (
	moduleFSMu      sync.RWMutex
	moduleFSGen     atomic.Uint64
	registeredModFS = map[string]fs.FS{}
	cachedTrees     = map[string]*Runner{}
)

// ModuleFSGeneration returns a monotonically increasing counter bumped whenever
// module migration filesystems are registered or swapped.
func ModuleFSGeneration() uint64 {
	return moduleFSGen.Load()
}

// RegisterModuleFS registers an embedded migration filesystem for module so
// unified cmd/migrate and standalone runners can compose schemas across repos.
func RegisterModuleFS(module string, fsys fs.FS) {
	module = strings.TrimSpace(module)
	if module == "" || fsys == nil {
		return
	}
	moduleFSMu.Lock()
	registeredModFS[module] = fsys
	clear(cachedTrees)
	moduleFSGen.Add(1)
	moduleFSMu.Unlock()
}

// IsRegisteredModule reports whether mod is registered via RegisterModuleFS.
func IsRegisteredModule(mod string) bool {
	moduleFSMu.RLock()
	_, ok := registeredModFS[mod]
	moduleFSMu.RUnlock()
	return ok
}

// RegisteredModuleFS returns all registered module migration filesystems in
// canonical ModuleOrder (followed alphabetically by any extension modules).
func RegisteredModuleFS() []ModuleFS {
	moduleFSMu.RLock()
	out := make([]ModuleFS, 0, len(registeredModFS))
	for mod, fsys := range registeredModFS {
		out = append(out, ModuleFS{Module: mod, FS: fsys})
	}
	moduleFSMu.RUnlock()
	sort.Slice(out, func(i, j int) bool {
		ri, rj := moduleRank(out[i].Module), moduleRank(out[j].Module)
		if ri != rj {
			return ri < rj
		}
		return out[i].Module < out[j].Module
	})
	return out
}

// SwapModuleFSForTest replaces a registered module FS for the duration of a test.
func SwapModuleFSForTest(module string, fsys fs.FS) func() {
	moduleFSMu.Lock()
	prev, existed := registeredModFS[module]
	if fsys == nil {
		delete(registeredModFS, module)
	} else {
		registeredModFS[module] = fsys
	}
	clear(cachedTrees)
	moduleFSGen.Add(1)
	moduleFSMu.Unlock()
	return func() {
		moduleFSMu.Lock()
		if existed {
			registeredModFS[module] = prev
		} else {
			delete(registeredModFS, module)
		}
		clear(cachedTrees)
		moduleFSGen.Add(1)
		moduleFSMu.Unlock()
	}
}

// CachedTree returns a memoized Runner over base composed with all registered
// module overlays under cache key. The cache invalidates automatically when
// RegisterModuleFS or SwapModuleFSForTest mutates the registry.
func CachedTree(key string, base fs.FS) *Runner {
	moduleFSMu.RLock()
	if r, ok := cachedTrees[key]; ok {
		moduleFSMu.RUnlock()
		return r
	}
	moduleFSMu.RUnlock()

	moduleFSMu.Lock()
	defer moduleFSMu.Unlock()
	if r, ok := cachedTrees[key]; ok {
		return r
	}
	overlays := make([]ModuleFS, 0, len(registeredModFS))
	for mod, fsys := range registeredModFS {
		overlays = append(overlays, ModuleFS{Module: mod, FS: fsys})
	}
	sort.Slice(overlays, func(i, j int) bool {
		ri, rj := moduleRank(overlays[i].Module), moduleRank(overlays[j].Module)
		if ri != rj {
			return ri < rj
		}
		return overlays[i].Module < overlays[j].Module
	})
	composed := base
	if len(overlays) > 0 {
		composed = ComposeFS(base, overlays...)
	}
	r := Tree(composed)
	cachedTrees[key] = r
	return r
}

// ComposeFS merges base with overlay module filesystems into a single read-only
// fs.FS. Later overlays win on matching paths.
func ComposeFS(base fs.FS, overlays ...ModuleFS) fs.FS {
	sources := make([]fs.FS, 0, 1+len(overlays))
	if base != nil {
		sources = append(sources, base)
	}
	for _, ov := range overlays {
		if ov.FS != nil {
			sources = append(sources, ov.FS)
		}
	}
	return &composedFS{sources: sources}
}

type composedFS struct {
	sources []fs.FS
}

func (c *composedFS) Open(name string) (fs.File, error) {
	if !fs.ValidPath(name) {
		return nil, &fs.PathError{Op: "open", Path: name, Err: fs.ErrInvalid}
	}
	for i := len(c.sources) - 1; i >= 0; i-- {
		f, err := c.sources[i].Open(name)
		if err == nil {
			return f, nil
		}
	}
	return nil, &fs.PathError{Op: "open", Path: name, Err: fs.ErrNotExist}
}

func (c *composedFS) ReadFile(name string) ([]byte, error) {
	if !fs.ValidPath(name) {
		return nil, &fs.PathError{Op: "readfile", Path: name, Err: fs.ErrInvalid}
	}
	for i := len(c.sources) - 1; i >= 0; i-- {
		b, err := fs.ReadFile(c.sources[i], name)
		if err == nil {
			return b, nil
		}
	}
	return nil, &fs.PathError{Op: "readfile", Path: name, Err: fs.ErrNotExist}
}

func (c *composedFS) ReadDir(name string) ([]fs.DirEntry, error) {
	if !fs.ValidPath(name) {
		return nil, &fs.PathError{Op: "readdir", Path: name, Err: fs.ErrInvalid}
	}
	seen := map[string]fs.DirEntry{}
	foundAny := false
	for _, src := range c.sources {
		entries, err := fs.ReadDir(src, name)
		if err != nil {
			continue
		}
		foundAny = true
		for _, e := range entries {
			seen[e.Name()] = e
		}
	}
	if !foundAny {
		return nil, &fs.PathError{Op: "readdir", Path: name, Err: fs.ErrNotExist}
	}
	names := make([]string, 0, len(seen))
	for k := range seen {
		names = append(names, k)
	}
	sort.Strings(names)
	out := make([]fs.DirEntry, 0, len(names))
	for _, k := range names {
		out = append(out, seen[k])
	}
	return out, nil
}

func (c *composedFS) Glob(pattern string) ([]string, error) {
	if _, err := path.Match(pattern, ""); err != nil {
		return nil, err
	}
	var out []string
	seen := map[string]struct{}{}
	for _, src := range c.sources {
		matches, err := fs.Glob(src, pattern)
		if err != nil {
			return nil, err
		}
		for _, m := range matches {
			if _, ok := seen[m]; !ok {
				seen[m] = struct{}{}
				out = append(out, m)
			}
		}
	}
	slices.Sort(out)
	return out, nil
}
