export function meaningfulImplementation(value: string): boolean {
  const text = value.trim();
  const hasExecutableShape =
    /[{};]|=>/.test(text) ||
    (/\b(?:return|func|def|class|for|while|if)\b/.test(text) && /[()[\]:=]/.test(text));
  return text.length >= 32 && text.split(/\s+/).length >= 4 && hasExecutableShape;
}

export function quizPassScore(total: number, ratio = 0.7): number {
  if (total <= 0) return 0;
  return Math.max(1, Math.ceil(total * ratio));
}
