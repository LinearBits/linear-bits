/**
 * Clipboard write for the app's `ClipboardPort`. The real work — the
 * permissions-policy check and the legacy `execCommand` fallback — lives in the
 * shared module so the two apps and the feedback widget cannot drift apart.
 */
export {
  copyText,
  writeClipboardText,
  clipboardWriteSupported,
} from '@linearbits/shared/browser/clipboard';
