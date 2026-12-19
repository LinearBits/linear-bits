/**
 * Prevents calling `copyToClipboard` or `navigator.clipboard.writeText` after an
 * `await` expression in the same async function (Safari drops the user gesture
 * activation after the first microtask yield). Pass a Promise<string> directly
 * to `copyToClipboard(...)` from `@linearbits/design`.
 */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow clipboard writes after an await expression (Safari gesture rule)',
    },
    messages: {
      noAwaitBeforeCopy:
        'Do not write to the clipboard after an await. Pass a Promise<string> to copyToClipboard from @linearbits/design to keep the Safari user gesture alive.',
    },
    schema: [],
  },
  create(context) {
    const scopes = new Map();

    function nearestFn(node) {
      let cur = node.parent;
      while (cur) {
        if (
          cur.type === 'FunctionDeclaration' ||
          cur.type === 'FunctionExpression' ||
          cur.type === 'ArrowFunctionExpression'
        ) {
          return cur;
        }
        cur = cur.parent;
      }
      return null;
    }

    function isClipboardCall(callee) {
      if (callee.type === 'Identifier' && callee.name === 'copyToClipboard') return true;
      if (
        callee.type === 'MemberExpression' &&
        callee.property.type === 'Identifier' &&
        callee.property.name === 'copyToClipboard'
      ) {
        return true;
      }
      if (
        callee.type === 'MemberExpression' &&
        callee.property.type === 'Identifier' &&
        callee.property.name === 'writeText' &&
        callee.object.type === 'MemberExpression' &&
        callee.object.property.type === 'Identifier' &&
        callee.object.property.name === 'clipboard'
      ) {
        return true;
      }
      return false;
    }

    function enterFn(node) {
      scopes.set(node, { isAsync: Boolean(node.async), awaits: [] });
    }

    function exitFn(node) {
      scopes.delete(node);
    }

    return {
      FunctionDeclaration: enterFn,
      FunctionExpression: enterFn,
      ArrowFunctionExpression: enterFn,
      'FunctionDeclaration:exit': exitFn,
      'FunctionExpression:exit': exitFn,
      'ArrowFunctionExpression:exit': exitFn,
      AwaitExpression(node) {
        const fn = nearestFn(node);
        if (fn && scopes.has(fn)) scopes.get(fn).awaits.push(node);
      },
      'CallExpression:exit'(node) {
        if (!isClipboardCall(node.callee)) return;
        const fn = nearestFn(node);
        if (!fn || !scopes.has(fn)) return;
        const info = scopes.get(fn);
        if (!info.isAsync) return;
        for (const awaitNode of info.awaits) {
          if (awaitNode.range[1] <= node.range[0]) {
            context.report({ node, messageId: 'noAwaitBeforeCopy' });
            return;
          }
          if (awaitNode.range[0] >= node.range[0] && awaitNode.range[1] <= node.range[1]) {
            context.report({ node, messageId: 'noAwaitBeforeCopy' });
            return;
          }
        }
      },
    };
  },
};
