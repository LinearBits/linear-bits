export type PreparedProgramState =
  | { ok: true; program: { entrypoint: string; harness: string } }
  | { ok: false; error: string };

export type ParsedInputState = { ok: true; value: unknown } | { ok: false; error: string };
