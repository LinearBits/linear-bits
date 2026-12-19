module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow value `export *` re-exports that hurt tree-shaking',
    },
    messages: {
      avoidReExportAll:
        'Avoid `export *` from a module; list named exports explicitly so unused code can tree-shake.',
    },
    schema: [],
  },
  create(context) {
    return {
      ExportAllDeclaration(node) {
        if (node.exportKind !== 'type') {
          context.report({ node, messageId: 'avoidReExportAll' });
        }
      },
    };
  },
};
