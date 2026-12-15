/** Minimal ImportMeta.env typings for runtime package typecheck (EffectControls DEV stub). */
interface ImportMetaEnv {
  readonly DEV?: boolean;
}

interface ImportMeta {
  readonly env?: ImportMetaEnv;
}
