package authoring

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
)

var (
	exportNameSplit         = regexp.MustCompile(`[^a-zA-Z0-9]+`)
	exportNameLeadChar      = regexp.MustCompile(`^[A-Za-z_$]`)
	sourceDeclaredIDPattern = regexp.MustCompile(`(?:manifestId\s*=\s*|\bid\s*:\s*)(?:'([^']*)'|"([^"]*)")`)
	revisionPattern         = regexp.MustCompile(`(?i)^[a-f0-9]{64}$`)
)

func sourceDeclaresID(src, id string) bool {
	if id == "" || !strings.Contains(src, id) {
		return false
	}
	for _, match := range sourceDeclaredIDPattern.FindAllStringSubmatch(src, -1) {
		if match[1] == id || match[2] == id {
			return true
		}
	}
	return false
}

func sourceRevision(source *string) string {
	text := ""
	if source != nil {
		text = *source
	}
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:])
}

func revisionHeader(ifMatch, baseHash string) string {
	raw := strings.TrimSpace(ifMatch)
	if raw == "" {
		raw = strings.TrimSpace(baseHash)
	}
	raw = strings.TrimPrefix(raw, "W/")
	raw = strings.Trim(raw, `"`)
	return raw
}

func contentHash(text string) string {
	return sourceRevision(&text)
}

func uniqueExportName(id, indexSource string) string {
	name := pluginExportName(id)
	base := strings.TrimSuffix(name, "Plugin")
	k := 2
	for strings.Contains(indexSource, name) {
		name = fmt.Sprintf("%s%dPlugin", base, k)
		k++
	}
	return name
}

func pluginExportName(id string) string {
	parts := exportNameSplit.Split(id, -1)
	var b strings.Builder
	for i, part := range parts {
		if part == "" {
			continue
		}
		if i == 0 {
			b.WriteString(strings.ToLower(part[:1]))
			b.WriteString(part[1:])
			continue
		}
		b.WriteString(strings.ToUpper(part[:1]))
		b.WriteString(part[1:])
	}
	n := b.String()
	if n == "" || !exportNameLeadChar.MatchString(n) {
		n = "anim" + n
	}
	return n + "Plugin"
}

// curatedRegistry opens the array in src/curated.generated.ts, the barrel
// scripts/build-manifest.mjs renders: one import per curated directory, then
// one array entry per import, both in directory order.
const curatedRegistry = "export const curatedPluginModules: readonly ProblemPlugin<any, any>[] = [\n"

var curatedImport = regexp.MustCompile(`^import (?:\{ [A-Za-z_$][\w$]* \}|[A-Za-z_$][\w$]*) from '\./([^']+)';\n$`)

// insertIndex adds animationID to the curated barrel where the generator would
// put it, so the next build:manifest run leaves the barrel as it is.
func insertIndex(indexSource, animationID, name string) (string, error) {
	if strings.Contains(indexSource, "from './"+animationID+"';") {
		return "", fmt.Errorf("animation %s is already registered", animationID)
	}
	lines := strings.SplitAfter(indexSource, "\n")
	open, end := -1, -1
	for i, line := range lines {
		if open < 0 && line == curatedRegistry {
			open = i
		} else if open >= 0 && strings.HasPrefix(line, "];") {
			end = i
			break
		}
	}
	if open < 0 || end < 0 {
		return "", errors.New("animation index contains no curated registry")
	}
	var imports []int
	lastImport := -1
	for i := range open {
		if curatedImport.MatchString(lines[i]) {
			imports = append(imports, i)
		}
		if strings.HasPrefix(lines[i], "import ") {
			lastImport = i
		}
	}
	if len(imports) != end-open-1 || lastImport < 0 {
		return "", errors.New("curated registry does not list one entry per import")
	}
	pos := len(imports)
	for i, at := range imports {
		if curatedImport.FindStringSubmatch(lines[at])[1] > animationID {
			pos = i
			break
		}
	}
	importAt := lastImport + 1
	if pos < len(imports) {
		importAt = imports[pos]
	}
	out := make([]string, 0, len(lines)+2)
	out = append(out, lines[:importAt]...)
	out = append(out, fmt.Sprintf("import { %s } from './%s';\n", name, animationID))
	out = append(out, lines[importAt:open+1+pos]...)
	out = append(out, "  "+name+",\n")
	out = append(out, lines[open+1+pos:]...)
	return strings.Join(out, ""), nil
}

func addVariantEntry(raw []byte, problemID, animationID, label string) (string, error) {
	var data map[string]any
	if err := json.Unmarshal(raw, &data); err != nil {
		return "", err
	}
	variants, _ := data["variants"].(map[string]any)
	if variants == nil {
		variants = map[string]any{}
	}
	entry, _ := variants[problemID].(map[string]any)
	if entry == nil {
		entry = map[string]any{
			"animations": []any{problemID},
			"default":    problemID,
			"labels":     map[string]any{},
		}
	}
	animations := stringList(entry["animations"])
	if !contains(animations, problemID) {
		animations = append([]string{problemID}, animations...)
	}
	if !contains(animations, animationID) {
		animations = append(animations, animationID)
	}
	entry["animations"] = animations
	labels, _ := entry["labels"].(map[string]any)
	if labels == nil {
		labels = map[string]any{}
	}
	if label != "" {
		labels[animationID] = label
	}
	entry["labels"] = labels
	variants[problemID] = entry
	data["variants"] = variants
	encoded, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return "", err
	}
	return string(encoded) + "\n", nil
}

func stringList(value any) []string {
	items, _ := value.([]any)
	out := make([]string, 0, len(items))
	for _, item := range items {
		if text, ok := item.(string); ok {
			out = append(out, text)
		}
	}
	return out
}

func contains(items []string, want string) bool {
	for _, item := range items {
		if item == want {
			return true
		}
	}
	return false
}

func scaffoldSource(animationID, label, name string) string {
	return fmt.Sprintf(`import { definePlugin, type Frame } from '@linear-anim/runtime';
import { ArrayRow, VizStage, RailGroup, RailStat } from '@linear-anim/runtime';

type S = { values: number[]; i: number };

export const %s = definePlugin<number[], S>({
  meta: {
    id: %q,
    title: %q,
    difficulty: 'Medium',
    tags: ['draft'],
    summary: 'New animation variant — edit record()/View() to teach your idea.',
  },
  inputs: [{ id: 'demo', label: 'Demo', value: [5, 3, 8, 1, 9, 2] }],
  record(values): Frame<S>[] {
    return values.map((_, i) => ({
      state: { values, i },
      move: { type: 'STEP', note: 'i=' + i, caption: 'Step ' + (i + 1) },
    }));
  },
  View({ frame }) {
    const s = frame.state;
    return (
      <VizStage rail={<RailGroup label="state"><RailStat k="i" v={s.i} tone="accent" /></RailGroup>}>
        <ArrayRow values={s.values} active={s.i} />
      </VizStage>
    );
  },
});
`, name, animationID, label)
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}

func emptyAsNil(value string) any {
	if value == "" {
		return nil
	}
	return value
}
