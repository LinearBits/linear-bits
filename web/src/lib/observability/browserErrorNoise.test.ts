import { describe, expect, it } from 'vitest';
import {
  isExpectedExternalBrowserError,
  isExpectedExternalBrowserEvent,
} from './browserErrorNoise';

describe('browser error noise', () => {
  it('drops opaque cross-origin Script error events', () => {
    expect(isExpectedExternalBrowserError('Script error.')).toBe(true);
    expect(isExpectedExternalBrowserError(new Error('Script error.'))).toBe(true);
    expect(isExpectedExternalBrowserError(new Error('Script error while saving'))).toBe(false);
  });

  it('requires Cloudflare beacon provenance instead of filtering its minified message', () => {
    const external = new Error("Cannot read properties of undefined (reading 'at')");
    external.stack =
      "TypeError: Cannot read properties of undefined (reading 'at')\n" +
      '    at https://static.cloudflareinsights.com/beacon.min.js/v123:1:234';
    expect(isExpectedExternalBrowserError(external)).toBe(true);

    external.stack += '\n    at boot (https://linearbits.com/assets/app-initial-a1b2c3.js:1:2)';
    expect(isExpectedExternalBrowserError(external)).toBe(false);

    const app = new Error("Cannot read properties of undefined (reading 'at')");
    app.stack = 'TypeError\n    at https://linearbits.com/assets/app-initial-a1b2c3.js:1:234';
    expect(isExpectedExternalBrowserError(app)).toBe(false);
  });

  it('requires the embedded-browser bridge for Java object teardown noise', () => {
    const bridge = new Error('Error invoking postMessage: Java object is gone');
    bridge.stack =
      `${bridge.message}\n` +
      '    at sendDataToNative (iabjs://bridge:1:10198)\n' +
      '    at appCallback (https://linearbits.com/assets/app.js:1:2)';
    expect(isExpectedExternalBrowserError(bridge)).toBe(true);

    const app = new Error('Error invoking postMessage: Java object is gone');
    app.stack =
      `${app.message}\n` +
      '    at appCallback (https://linearbits.com/assets/app.js:1:2)\n' +
      '    at sendDataToNative (iabjs://bridge:1:10198)';
    expect(isExpectedExternalBrowserError(app)).toBe(false);

    expect(
      isExpectedExternalBrowserEvent({
        exception: {
          values: [
            {
              value: bridge.message,
              stacktrace: {
                frames: [
                  {
                    function: 'appCallback',
                    filename: 'https://linearbits.com/assets/app.js',
                  },
                  { function: 'sendDataToNative', filename: 'iabjs://bridge' },
                ],
              },
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('drops any failure thrown by the in-app-browser bridge itself', () => {
    expect(
      isExpectedExternalBrowserEvent({
        exception: {
          values: [
            {
              type: 'SyntaxError',
              value: 'Unexpected end of input',
              stacktrace: { frames: [{ filename: 'iabjs://' }] },
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('drops ResizeObserver notices and the Outlook link-scanner rejection', () => {
    expect(isExpectedExternalBrowserError(new Error('ResizeObserver loop limit exceeded'))).toBe(
      true,
    );
    expect(
      isExpectedExternalBrowserError(
        'ResizeObserver loop completed with undelivered notifications.',
      ),
    ).toBe(true);
    expect(
      isExpectedExternalBrowserEvent({
        exception: {
          values: [
            {
              type: 'UnhandledRejection',
              value:
                'Non-Error promise rejection captured with value: Object Not Found Matching Id:2, MethodName:update, ParamCount:4',
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('drops injected self.<random> calls unless an app bundle frame is involved', () => {
    const injected = {
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'self.0r29yhhlqekgny4 is not a function',
            stacktrace: { frames: [{ filename: 'https://linearbits.com/' }] },
          },
        ],
      },
    };
    expect(isExpectedExternalBrowserEvent(injected)).toBe(true);

    const fromApp = new TypeError('self.0r29yhhlqekgny4 is not a function');
    fromApp.stack = `TypeError: ${fromApp.message}\n    at x (https://linearbits.com/assets/index-abc12345.js:1:2)`;
    expect(isExpectedExternalBrowserError(fromApp)).toBe(false);
    expect(isExpectedExternalBrowserError(new TypeError('self.onMessage is not a function'))).toBe(
      false,
    );

    // Firefox/Safari stacks are `fn@url:line:col`; an app frame there still counts.
    const safari = new TypeError('self.0r29yhhlqekgny4 is not a function');
    safari.stack =
      'run@https://linearbits.com/assets/index-abc12345.js:1:2\n@https://linearbits.com/:3:4';
    expect(isExpectedExternalBrowserError(safari)).toBe(false);

    const safariIab = new SyntaxError('Unexpected end of input');
    safariIab.stack =
      'bridge@iabjs://bridge:1:10\nappCallback@https://linearbits.com/assets/app.js:1:2';
    expect(isExpectedExternalBrowserError(safariIab)).toBe(true);
  });

  it('drops removeChild only when every captured frame is the ReactDOM runtime', () => {
    const reactRuntime =
      'https://linearbits.com/assets/' +
      '_virtual_mf___mfe_internal__linearPad__mf_owner__1__loadShare__react_mf_2_dom__loadShare__.js-DVH-iH_w.js';
    const teardown = new DOMException(
      "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.",
      'NotFoundError',
    );
    teardown.stack = `${teardown.name}: ${teardown.message}\n    at Lc (${reactRuntime}:8:25841)\n    at zc (${reactRuntime}:8:27115)`;
    expect(isExpectedExternalBrowserError(teardown)).toBe(true);

    teardown.stack +=
      '\n    at closePopover (https://linearbits.com/assets/AuthPopover-a1b2.js:1:2)';
    expect(isExpectedExternalBrowserError(teardown)).toBe(false);
  });

  it('recognizes external provenance in a structured Sentry event', () => {
    expect(
      isExpectedExternalBrowserEvent({
        exception: {
          values: [
            {
              value: "Cannot read properties of undefined (reading 'at')",
              stacktrace: {
                frames: [
                  {
                    function: 'send',
                    filename: 'https://static.cloudflareinsights.com/beacon.min.js/v123',
                  },
                ],
              },
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('retains structured app frames and mixed linked exceptions', () => {
    const appScriptError = {
      value: 'Script error.',
      stacktrace: {
        frames: [{ function: 'save', filename: 'https://linearbits.com/assets/app.js' }],
      },
    };
    const cloudflare = {
      value: "Cannot read properties of undefined (reading 'at')",
      stacktrace: {
        frames: [
          {
            function: 'send',
            filename: 'https://static.cloudflareinsights.com/beacon.min.js/v123',
          },
        ],
      },
    };

    expect(isExpectedExternalBrowserEvent({ exception: { values: [appScriptError] } })).toBe(false);
    expect(
      isExpectedExternalBrowserEvent({ exception: { values: [appScriptError, cloudflare] } }),
    ).toBe(false);
  });
});
