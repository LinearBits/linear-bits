const SERVER_ROOT = new URL('../', import.meta.url);

export function publicArtifactCandidates(name) {
  return [
    new URL(`./dist/${name}`, SERVER_ROOT),
    new URL(`../dist/${name}`, SERVER_ROOT),
    new URL(`../public/${name}`, SERVER_ROOT),
  ];
}
