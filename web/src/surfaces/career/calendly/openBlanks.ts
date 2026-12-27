/** The names of the `[[blanks]]` a finished text still shows; a guest must never see one. */
export function openBlanks(texts: readonly (string | undefined)[]): string[] {
  return texts.flatMap((text) =>
    [...(text ?? '').matchAll(/\[\[([^[\]\n]+)\]\]/g)].map((match) => match[1]!.trim()),
  );
}
