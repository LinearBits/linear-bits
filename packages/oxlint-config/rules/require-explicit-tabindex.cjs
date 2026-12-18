module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require explicit tabIndex on raw <button> and role="button" elements',
    },
    messages: {
      missingTabIndex:
        'Add an explicit tabIndex={0} (or -1 when disabled) on raw interactive controls, or use a @linearbits/design primitive.',
    },
    schema: [],
  },
  create(context) {
    function isButtonRole(attr) {
      if (!attr || attr.type !== 'JSXAttribute') return false;
      if (attr.name.type !== 'JSXIdentifier' || attr.name.name !== 'role') return false;
      const value = attr.value;
      if (!value) return false;
      if (value.type === 'Literal' && value.value === 'button') return true;
      return (
        value.type === 'JSXExpressionContainer' &&
        value.expression.type === 'Literal' &&
        value.expression.value === 'button'
      );
    }

    function hasTabIndex(openingElement) {
      return openingElement.attributes.some(
        (attr) =>
          attr.type === 'JSXAttribute' &&
          attr.name.type === 'JSXIdentifier' &&
          attr.name.name === 'tabIndex',
      );
    }

    return {
      JSXOpeningElement(node) {
        const isRawButton = node.name.type === 'JSXIdentifier' && node.name.name === 'button';
        const isRoleButton = node.attributes.some(isButtonRole);
        if ((isRawButton || isRoleButton) && !hasTabIndex(node)) {
          context.report({ node, messageId: 'missingTabIndex' });
        }
      },
    };
  },
};
