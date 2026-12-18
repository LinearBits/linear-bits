/** Shared shapes for the per-language harness builders. */

export interface RunnableProgram {
  source: string;
  harness: string;
  stdin: string;
  entrypoint: string;
}

export type RunnableProgramResult =
  | { ok: true; program: RunnableProgram }
  | { ok: false; error: string };

export interface Callable {
  name: string;
  params: string[];
  paramTypes: string[];
  returnType: string;
  /** Owning class for instance/static methods discovered as entry points. */
  owner?: string;
  static?: boolean;
}

export interface JavaCallable extends Callable {
  owner: string;
  static: boolean;
  visibility: string;
}

export interface PythonCallable extends Callable {
  owner?: string;
}

export interface GoMethod extends Callable {
  owner: string;
}

export interface GoStructField {
  name: string;
  type: string;
}

export type GoStructs = ReadonlyMap<string, readonly GoStructField[]>;
