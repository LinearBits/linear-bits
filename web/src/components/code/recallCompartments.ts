import { Compartment } from '@codemirror/state';

export type RecallCompartments = {
  readOnly: Compartment;
  vim: Compartment;
  wrap: Compartment;
  closeBrackets: Compartment;
  themeA: Compartment;
  themeB: Compartment;
  fontA: Compartment;
  fontB: Compartment;
  lineNumA: Compartment;
  lineNumB: Compartment;
  highlightA: Compartment;
  highlightB: Compartment;
  gutterA: Compartment;
  gutterB: Compartment;
  lang: Compartment;
};

export function createRecallCompartments(): RecallCompartments {
  return {
    readOnly: new Compartment(),
    vim: new Compartment(),
    wrap: new Compartment(),
    closeBrackets: new Compartment(),
    themeA: new Compartment(),
    themeB: new Compartment(),
    fontA: new Compartment(),
    fontB: new Compartment(),
    lineNumA: new Compartment(),
    lineNumB: new Compartment(),
    highlightA: new Compartment(),
    highlightB: new Compartment(),
    gutterA: new Compartment(),
    gutterB: new Compartment(),
    lang: new Compartment(),
  };
}
