package content

import (
	"regexp"
	"sort"
	"strings"
)

type sigRange struct {
	start int
	open  int
	end   int
}

func maskCommentsAndStrings(source string) string {
	const (
		stateCode = iota
		stateLineComment
		stateBlockComment
		stateString
	)
	state := stateCode
	var quote byte
	escaped := false
	var out strings.Builder
	out.Grow(len(source))

	for i := 0; i < len(source); i++ {
		ch := source[i]
		var next byte
		if i+1 < len(source) {
			next = source[i+1]
		}
		switch state {
		case stateLineComment:
			if ch == '\n' {
				state = stateCode
				out.WriteByte('\n')
			} else {
				out.WriteByte(' ')
			}
		case stateBlockComment:
			if ch == '*' && next == '/' {
				out.WriteString("  ")
				i++
				state = stateCode
			} else if ch == '\n' {
				out.WriteByte('\n')
			} else {
				out.WriteByte(' ')
			}
		case stateString:
			if ch == '\n' && quote != '`' {
				out.WriteByte('\n')
				state = stateCode
				escaped = false
			} else if escaped {
				out.WriteByte(' ')
				escaped = false
			} else if ch == '\\' {
				out.WriteByte(' ')
				escaped = true
			} else if ch == quote {
				out.WriteByte(ch)
				state = stateCode
			} else if ch == '\n' {
				out.WriteByte('\n')
			} else {
				out.WriteByte(' ')
			}
		default:
			if ch == '/' && next == '/' {
				out.WriteString("  ")
				i++
				state = stateLineComment
			} else if ch == '/' && next == '*' {
				out.WriteString("  ")
				i++
				state = stateBlockComment
			} else if ch == '#' {
				out.WriteByte(' ')
				state = stateLineComment
			} else if ch == '"' || ch == '\'' || ch == '`' {
				out.WriteByte(ch)
				quote = ch
				state = stateString
			} else {
				out.WriteByte(ch)
			}
		}
	}
	return out.String()
}

func blockEnd(source string, open int) int {
	depth := 0
	var quote byte
	escaped := false
	for i := open; i < len(source); i++ {
		ch := source[i]
		if quote != 0 {
			if escaped {
				escaped = false
			} else if ch == '\\' {
				escaped = true
			} else if ch == quote {
				quote = 0
			}
			continue
		}
		if ch == '"' || ch == '\'' || ch == '`' {
			quote = ch
			continue
		}
		if ch == '{' {
			depth++
			continue
		}
		if ch != '}' {
			continue
		}
		depth--
		if depth == 0 {
			return i
		}
	}
	return -1
}

func signatureRanges(source string, signatures []*regexp.Regexp) []sigRange {
	safeSource := maskCommentsAndStrings(source)
	var ranges []sigRange
	for _, re := range signatures {
		for _, loc := range re.FindAllStringIndex(safeSource, -1) {
			openOffset := strings.IndexByte(safeSource[loc[0]:], '{')
			if openOffset < 0 {
				continue
			}
			open := loc[0] + openOffset
			end := blockEnd(safeSource, open)
			if end > open {
				ranges = append(ranges, sigRange{start: loc[0], open: open, end: end})
			}
		}
	}
	outermost := make([]sigRange, 0, len(ranges))
	for i, candidate := range ranges {
		nested := false
		for j, other := range ranges {
			if i != j && other.open < candidate.open && other.end > candidate.end {
				nested = true
				break
			}
		}
		if !nested {
			outermost = append(outermost, candidate)
		}
	}
	sort.Slice(outermost, func(i, j int) bool {
		return outermost[i].start < outermost[j].start
	})
	return outermost
}

func findMatchingParen(text string, openIndex int) int {
	depth := 0
	var quote byte
	escaped := false
	for i := openIndex; i < len(text); i++ {
		ch := text[i]
		if quote != 0 {
			if escaped {
				escaped = false
			} else if ch == '\\' {
				escaped = true
			} else if ch == quote {
				quote = 0
			}
			continue
		}
		if ch == '"' || ch == '\'' || ch == '`' {
			quote = ch
			continue
		}
		if ch == '(' {
			depth++
		} else if ch == ')' {
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

var (
	identStartRe = regexp.MustCompile(`^([A-Za-z_]\w*)`)
	funcLeadRe   = regexp.MustCompile(`^func\s+`)
)

func parseGoHeader(header string) (name, returnType string) {
	rest := strings.TrimSpace(funcLeadRe.ReplaceAllString(header, ""))
	if strings.HasPrefix(rest, "(") {
		if closeRecv := findMatchingParen(rest, 0); closeRecv >= 0 {
			rest = strings.TrimSpace(rest[closeRecv+1:])
		}
	}
	name = "solution"
	if m := identStartRe.FindStringSubmatch(rest); len(m) > 1 {
		name = m[1]
	}
	paramOffset := strings.IndexByte(rest[len(name):], '(')
	if paramOffset < 0 {
		return name, ""
	}
	paramOpen := len(name) + paramOffset
	paramClose := findMatchingParen(rest, paramOpen)
	if paramClose < 0 {
		return name, ""
	}
	return name, strings.TrimSpace(rest[paramClose+1:])
}

func goBodyForHeader(header string) string {
	name, returnType := parseGoHeader(header)
	if returnType == "" {
		return "\n\t// TODO: implement " + name + "\n"
	}
	if strings.HasPrefix(returnType, "(") {
		return "\n\t// TODO: implement " + name + "\n\tpanic(\"TODO: implement\")\n"
	}
	return "\n\t// TODO: implement " + name + "\n\tvar result " + returnType + "\n\treturn result\n"
}

var (
	goMethodRe   = regexp.MustCompile(`(?m)^func\s+(?:\([^)]*\)\s*)?[A-Za-z_]\w*\s*\([^)]*\)\s*(?:(?:\([^{}]*\)|[^\n{]+)\s*)?\{`)
	goRecvTypeRe = regexp.MustCompile(`^func\s+\(\s*[A-Za-z_]\w*\s+\*?([A-Za-z_]\w*)\s*\)`)
	goPublicHdr  = regexp.MustCompile(`^func\s+\([^)]*\)\s*`)
	goStructRe   = regexp.MustCompile(`(?m)^[ \t]*type\s+([A-Za-z_]\w*)\s+struct\s*\{`)
)

func isGoIdentByte(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_'
}

func containsBoundedIdent(text, ident string, isIdentByte func(byte) bool) bool {
	if ident == "" || len(ident) > len(text) {
		return false
	}
	for offset := 0; offset+len(ident) <= len(text); {
		idx := strings.Index(text[offset:], ident)
		if idx < 0 {
			return false
		}
		start := offset + idx
		end := start + len(ident)
		leftOK := start == 0 || !isIdentByte(text[start-1])
		rightOK := end == len(text) || !isIdentByte(text[end])
		if leftOK && rightOK {
			return true
		}
		offset = start + 1
	}
	return false
}

func containsIdentifier(text, ident string) bool {
	return containsBoundedIdent(text, ident, isGoIdentByte)
}

func goStarter(reference string) string {
	ranges := signatureRanges(reference, []*regexp.Regexp{goMethodRe})
	if len(ranges) == 0 {
		return ""
	}
	headers := make([]string, 0, len(ranges))
	stubs := make([]string, 0, len(ranges))
	for _, r := range ranges {
		headerWithBrace := strings.TrimSpace(reference[r.start : r.open+1])
		headerOnly := strings.TrimSpace(reference[r.start:r.open])
		headers = append(headers, headerOnly)
		stubs = append(stubs, headerWithBrace+goBodyForHeader(headerOnly)+"}")
	}

	var receiverTypes []string
	seenRecv := make(map[string]bool)
	for _, stub := range stubs {
		if m := goRecvTypeRe.FindStringSubmatch(stub); len(m) > 1 {
			name := m[1]
			if !seenRecv[name] {
				seenRecv[name] = true
				receiverTypes = append(receiverTypes, name)
			}
		}
	}

	publicHeaders := make([]string, len(headers))
	for i, h := range headers {
		publicHeaders[i] = goPublicHdr.ReplaceAllString(h, "func ")
	}
	safeSource := maskCommentsAndStrings(reference)
	publicStructs := make(map[string]string)
	var publicStructOrder []string
	for _, loc := range goStructRe.FindAllStringSubmatchIndex(safeSource, -1) {
		name := safeSource[loc[2]:loc[3]]
		referenced := false
		for _, h := range publicHeaders {
			if containsIdentifier(h, name) {
				referenced = true
				break
			}
		}
		if !referenced {
			continue
		}
		openOffset := strings.IndexByte(safeSource[loc[0]:], '{')
		if openOffset < 0 {
			continue
		}
		open := loc[0] + openOffset
		end := blockEnd(safeSource, open)
		if end > open {
			if _, exists := publicStructs[name]; !exists {
				publicStructOrder = append(publicStructOrder, name)
			}
			publicStructs[name] = strings.TrimSpace(reference[loc[0] : end+1])
		}
	}

	var types []string
	for _, name := range publicStructOrder {
		types = append(types, publicStructs[name])
	}
	for _, name := range receiverTypes {
		if _, ok := publicStructs[name]; !ok {
			types = append(types, "type "+name+" struct{}")
		}
	}
	typeBlock := ""
	if len(types) > 0 {
		typeBlock = strings.Join(types, "\n\n") + "\n\n"
	}
	return "package main\n\n" + typeBlock + strings.Join(stubs, "\n\n") + "\n"
}

var (
	pyTopDefRe    = regexp.MustCompile(`^(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(.*\)\s*(?:->\s*[^:]+)?\s*:\s*$`)
	pyClassRe     = regexp.MustCompile(`^class\s+([A-Za-z_]\w*)[^:]*:\s*$`)
	pyMemberDefRe = regexp.MustCompile(`^\s+(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(.*\)\s*(?:->\s*[^:]+)?\s*:\s*$`)
	pyDefNameRe   = regexp.MustCompile(`^(?:async\s+)?def\s+([A-Za-z_]\w*)`)
)

func pythonStarter(reference string) string {
	lines := strings.Split(maskCommentsAndStrings(reference), "\n")
	originals := strings.Split(reference, "\n")
	signatureAt := func(index int) string {
		orig := ""
		if index < len(originals) {
			orig = originals[index]
		}
		maskedLen := 0
		if index < len(lines) {
			maskedLen = len(strings.TrimRight(lines[index], " \t\r"))
		}
		if maskedLen > len(orig) {
			maskedLen = len(orig)
		}
		return strings.TrimSpace(orig[:maskedLen])
	}
	fnNameFromSig := func(sig string) string {
		if m := pyDefNameRe.FindStringSubmatch(sig); len(m) > 1 {
			return m[1]
		}
		return "solution"
	}

	var output []string
	for index, line := range lines {
		if pyTopDefRe.MatchString(line) {
			sig := signatureAt(index)
			fnName := fnNameFromSig(sig)
			output = append(output,
				sig,
				"    # TODO: implement "+fnName,
				"    result = None",
				"    return result",
				"",
			)
			continue
		}
		classMatch := pyClassRe.FindStringSubmatch(line)
		if len(classMatch) < 2 {
			continue
		}
		var methods []string
		memberIndent := -1
		for member := index + 1; member < len(lines); member++ {
			candidate := lines[member]
			if strings.TrimSpace(candidate) != "" && candidate[0] != ' ' && candidate[0] != '\t' {
				break
			}
			if strings.TrimSpace(candidate) == "" {
				continue
			}
			indent := len(candidate) - len(strings.TrimLeft(candidate, " \t"))
			if memberIndent < 0 {
				memberIndent = indent
			}
			if indent != memberIndent {
				continue
			}
			if pyMemberDefRe.MatchString(candidate) {
				sig := signatureAt(member)
				fnName := fnNameFromSig(sig)
				if fnName == "__init__" {
					methods = append(methods, "    "+sig, "        # TODO: implement "+fnName, "        pass")
				} else {
					methods = append(methods,
						"    "+sig,
						"        # TODO: implement "+fnName,
						"        result = None",
						"        return result",
					)
				}
			}
		}
		if len(methods) > 0 {
			output = append(output, "class "+classMatch[1]+":")
			output = append(output, methods...)
			output = append(output, "")
		}
	}
	if len(output) == 0 {
		return ""
	}
	return "from typing import Any, Dict, List, Optional, Set, Tuple\n\n" +
		strings.TrimSpace(strings.Join(output, "\n")) + "\n"
}

var (
	jsDeclRe     = regexp.MustCompile(`(?m)(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*(?:<[^>{}]*>)?\s*\([^)]*\)\s*(?::\s*[^={]+)?\s*\{`)
	jsAssignedRe = regexp.MustCompile(`(?m)(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::\s*[^=]+)?=>\s*\{`)
	jsFnNameRe   = regexp.MustCompile(`function\s+([A-Za-z_$][\w$]*)`)
	jsVarNameRe  = regexp.MustCompile(`(?:const|let|var)\s+([A-Za-z_$][\w$]*)`)
)

func javascriptStarter(reference string, isTypeScript bool) string {
	ranges := signatureRanges(reference, []*regexp.Regexp{jsDeclRe, jsAssignedRe})
	if len(ranges) == 0 {
		return ""
	}
	declLine := "let result;"
	if isTypeScript {
		declLine = "let result: any;"
	}
	stubs := make([]string, 0, len(ranges))
	for _, r := range ranges {
		headerWithBrace := strings.TrimSpace(reference[r.start : r.open+1])
		fnName := "solution"
		if m := jsFnNameRe.FindStringSubmatch(headerWithBrace); len(m) > 1 {
			fnName = m[1]
		} else if m := jsVarNameRe.FindStringSubmatch(headerWithBrace); len(m) > 1 {
			fnName = m[1]
		}
		stubs = append(stubs, headerWithBrace+"\n  // TODO: implement "+fnName+"\n  "+declLine+"\n  return result;\n}")
	}
	return strings.Join(stubs, "\n\n") + "\n"
}

func normalizeStarterLang(lang string) string {
	switch strings.ToLower(strings.TrimSpace(lang)) {
	case "go", "golang":
		return "go"
	case "py", "python":
		return "python"
	case "java":
		return "java"
	case "js", "javascript":
		return "javascript"
	case "ts", "typescript":
		return "typescript"
	default:
		return ""
	}
}

// starterStubFor generates a signature-only starter skeleton with no solution logic.
func starterStubFor(reference, lang string) string {
	if strings.TrimSpace(reference) == "" {
		return ""
	}
	switch normalizeStarterLang(lang) {
	case "go":
		return goStarter(reference)
	case "python":
		return pythonStarter(reference)
	case "java":
		return javaStarter(reference)
	case "javascript":
		return javascriptStarter(reference, false)
	case "typescript":
		return javascriptStarter(reference, true)
	default:
		return ""
	}
}
