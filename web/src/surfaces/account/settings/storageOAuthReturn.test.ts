import { describe, expect, it } from 'vitest';
import { readStorageOAuthReturn, storageOAuthReturnMessage } from './storageOAuthReturn';

describe('storage OAuth return', () => {
  it('reads the outcome the API callback appends and ignores unknown providers', () => {
    expect(readStorageOAuthReturn('?storageProvider=dropbox&storageStatus=connected')).toEqual({
      provider: 'dropbox',
      status: 'connected',
    });
    expect(readStorageOAuthReturn('?storageProvider=ftp&storageStatus=denied')).toEqual({
      provider: null,
      status: 'denied',
    });
    expect(readStorageOAuthReturn('?storageProvider=dropbox')).toBeNull();
  });

  it('writes success and each failure for the person coming back', () => {
    expect(
      storageOAuthReturnMessage({ provider: 'dropbox', status: 'connected' }, 'Dropbox'),
    ).toEqual({ tone: 'good', text: 'Dropbox is connected and verified.' });
    expect(
      storageOAuthReturnMessage({ provider: 'onedrive', status: 'exchange_failed' }, 'OneDrive'),
    ).toEqual({ tone: 'bad', text: 'OneDrive could not be connected. Try again in a moment.' });
    expect(storageOAuthReturnMessage({ provider: null, status: 'denied' }, 'Storage').tone).toBe(
      'bad',
    );
  });

  it('gives a status named like an object built-in the generic failure text', () => {
    for (const status of ['__proto__', 'constructor', 'toString']) {
      expect(storageOAuthReturnMessage({ provider: 'dropbox', status }, 'Dropbox').text).toBe(
        'Dropbox could not be connected. Try again in a moment.',
      );
    }
  });
});
