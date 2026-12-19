const lucideIconImports = require('./rules/lucide-icon-imports.cjs');
const noAwaitBeforeCopyToClipboard = require('./rules/no-await-before-copy-to-clipboard.cjs');
const noReExportAll = require('./rules/no-re-export-all.cjs');
const requireExplicitTabindex = require('./rules/require-explicit-tabindex.cjs');

module.exports = {
  meta: {
    name: 'linearbits',
  },
  rules: {
    'lucide-icon-imports': lucideIconImports,
    'no-await-before-copy-to-clipboard': noAwaitBeforeCopyToClipboard,
    'no-re-export-all': noReExportAll,
    'require-explicit-tabindex': requireExplicitTabindex,
  },
};
