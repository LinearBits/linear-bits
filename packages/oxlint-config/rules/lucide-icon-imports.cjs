module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Prefer `*Icon` suffix for named lucide-react icon imports',
    },
    messages: {
      lucideIconImports:
        'Import Lucide icons with the `Icon` suffix (e.g. `CheckIcon`, not `Check`).',
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'lucide-react' || node.importKind === 'type') return;
        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier' || specifier.importKind === 'type') continue;
          const name = specifier.imported.name ?? specifier.imported.value;
          if (
            name.endsWith('Icon') ||
            name.startsWith('Lucide') ||
            name === 'icons' ||
            name.startsWith('create')
          ) {
            continue;
          }
          context.report({ node: specifier, messageId: 'lucideIconImports' });
        }
      },
    };
  },
};
