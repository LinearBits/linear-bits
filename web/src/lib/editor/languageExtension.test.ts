import { describe, expect, it } from 'vitest';
import { languageExtension, loadLanguageExtension } from './languageExtension';

describe('languageExtension', () => {
  it('maps known language ids after load', async () => {
    expect(await loadLanguageExtension('go')).not.toBeNull();
    expect(await loadLanguageExtension('javascript')).not.toBeNull();
    expect(await loadLanguageExtension('python')).not.toBeNull();
    expect(await loadLanguageExtension('java')).not.toBeNull();
    expect(languageExtension('go')).not.toBeNull();
    expect(languageExtension('javascript')).not.toBeNull();
    expect(languageExtension('python')).not.toBeNull();
    expect(languageExtension('java')).not.toBeNull();
  });

  it('normalizes case and aliases', async () => {
    expect(await loadLanguageExtension('GO')).not.toBeNull();
    expect(await loadLanguageExtension('js')).not.toBeNull();
    expect(await loadLanguageExtension('py')).not.toBeNull();
  });

  it('returns null for unknown languages', async () => {
    expect(await loadLanguageExtension('rust')).toBeNull();
    expect(await loadLanguageExtension('')).toBeNull();
    expect(languageExtension('rust')).toBeNull();
  });
});
