package content

import (
	"regexp"
	"strings"
)

func isJavaIdentByte(c byte) bool {
	return isGoIdentByte(c) || c == '$'
}

func containsJavaIdentifier(text, ident string) bool {
	return containsBoundedIdent(text, ident, isJavaIdentByte)
}

func javaDefaultLiteral(returnType string) string {
	clean := strings.TrimSpace(returnType)
	switch clean {
	case "boolean":
		return "false"
	case "byte", "short", "int", "long":
		return "0"
	case "float":
		return "0.0f"
	case "double":
		return "0.0"
	case "char":
		return `'\0'`
	default:
		return "null"
	}
}

var (
	javaModsRe     = regexp.MustCompile(`^\s*(?:(?:public|protected|private|static|final|synchronized)\s+)+`)
	javaNameTailRe = regexp.MustCompile(`([A-Za-z_$][\w$]*)\s*$`)
	javaMethodRe   = regexp.MustCompile(`(?m)^[ \t]*(?:(?:public|protected|private)\s+)?(?:static\s+)?(?:final\s+)?(?:<[^>{}]+>\s+)?([A-Za-z_$][\w$<>, ?\[\].]*)\s+[A-Za-z_$][\w$]*\s*\([^;{}]*\)\s*(?:throws\s+[^{}]+)?\{`)
	javaRecordRe   = regexp.MustCompile(`(?m)^[ \t]*(?:(?:public|protected|private)\s+)?(?:static\s+)?(record\s+[A-Za-z_$][\w$]*\s*(?:<[^>{}]*>)?\s*\([^)]*\))`)
	javaClassRe    = regexp.MustCompile(`(?m)\b(?:public\s+)?(?:final\s+)?class\s+([A-Za-z_$][\w$]*)\b`)
	javaValueClsRe = regexp.MustCompile(`(?m)^[ \t]*(?:(?:public|protected|private|static|final)\s+)*class\s+([A-Za-z_$][\w$]*)[^;{}]*\{`)
)

func parseJavaMethodHeader(header string) (name, returnType string) {
	openParen := strings.IndexByte(header, '(')
	if openParen < 0 {
		return "solution", ""
	}
	prefix := strings.TrimSpace(javaModsRe.ReplaceAllString(header[:openParen], ""))
	if strings.HasPrefix(prefix, "<") {
		depth := 0
		for i := 0; i < len(prefix); i++ {
			if prefix[i] == '<' {
				depth++
			} else if prefix[i] == '>' {
				depth--
				if depth == 0 {
					prefix = strings.TrimSpace(prefix[i+1:])
					break
				}
			}
		}
	}
	idx := javaNameTailRe.FindStringSubmatchIndex(prefix)
	if idx == nil {
		return "solution", ""
	}
	name = prefix[idx[2]:idx[3]]
	returnType = strings.TrimSpace(prefix[:idx[0]])
	return name, returnType
}

func isJavaKeywordDecl(firstTypeToken string) bool {
	switch firstTypeToken {
	case "record", "class", "interface", "enum":
		return true
	default:
		return false
	}
}

func indentLines(text, prefix string) string {
	lines := strings.Split(text, "\n")
	for i, line := range lines {
		lines[i] = prefix + line
	}
	return strings.Join(lines, "\n")
}

func javaStarter(reference string) string {
	safeSource := maskCommentsAndStrings(reference)
	className := "Solution"
	if m := javaClassRe.FindStringSubmatch(safeSource); len(m) > 1 {
		className = m[1]
	}

	// Filter out record/class/interface/enum declarations that match the broad method pattern.
	var candidates []sigRange
	for _, r := range signatureRanges(reference, []*regexp.Regexp{javaMethodRe}) {
		m := javaMethodRe.FindStringSubmatch(safeSource[r.start : r.end+1])
		if len(m) > 1 && isJavaKeywordDecl(m[1]) {
			continue
		}
		candidates = append(candidates, r)
	}
	if len(candidates) == 0 {
		return ""
	}

	methods := make([]string, 0, len(candidates))
	headers := make([]string, 0, len(candidates))
	for _, r := range candidates {
		headerWithBrace := strings.TrimSpace(reference[r.start : r.open+1])
		headerOnly := strings.TrimSpace(reference[r.start:r.open])
		headers = append(headers, safeSource[r.start:r.open])
		name, returnType := parseJavaMethodHeader(headerOnly)
		if returnType == "" || returnType == "void" {
			methods = append(methods, headerWithBrace+"\n  // TODO: implement "+name+"\n}")
		} else {
			literal := javaDefaultLiteral(returnType)
			methods = append(methods, headerWithBrace+"\n  // TODO: implement "+name+"\n  "+returnType+" result = "+literal+";\n  return result;\n}")
		}
	}

	var parts []string
	for _, loc := range javaRecordRe.FindAllStringSubmatchIndex(safeSource, -1) {
		recordDecl := reference[loc[2]:loc[3]]
		parts = append(parts, recordDecl+" {}")
	}
	for _, loc := range javaValueClsRe.FindAllStringSubmatchIndex(safeSource, -1) {
		name := safeSource[loc[2]:loc[3]]
		if name == className {
			continue
		}
		used := false
		for _, h := range headers {
			if containsJavaIdentifier(h, name) {
				used = true
				break
			}
		}
		if !used {
			continue
		}
		openOffset := strings.IndexByte(safeSource[loc[0]:], '{')
		if openOffset < 0 {
			continue
		}
		open := loc[0] + openOffset
		end := blockEnd(safeSource, open)
		if end <= open {
			continue
		}
		inner := safeSource[open+1 : end]
		hasMethod := false
		for _, r := range signatureRanges(inner, []*regexp.Regexp{javaMethodRe}) {
			m := javaMethodRe.FindStringSubmatch(inner[r.start : r.end+1])
			if !(len(m) > 1 && isJavaKeywordDecl(m[1])) {
				hasMethod = true
				break
			}
		}
		if hasMethod {
			continue
		}
		parts = append(parts, strings.TrimSpace(reference[loc[0]:end+1]))
	}
	parts = append(parts, methods...)
	for i, part := range parts {
		parts[i] = indentLines(part, "  ")
	}
	return "import java.util.*;\n\nclass " + className + " {\n" + strings.Join(parts, "\n\n") + "\n}\n"
}
