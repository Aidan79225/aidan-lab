import ts from 'typescript';

const K = ts.SyntaxKind;

export const LANGUAGE = 'claude-code/shader';

const BINARY = new Map([
  [K.PlusToken, 'add'],
  [K.MinusToken, 'sub'],
  [K.AsteriskToken, 'mul'],
  [K.SlashToken, 'div'],
  [K.PercentToken, 'rem'],
  [K.AsteriskAsteriskToken, 'pow'],
  [K.AmpersandToken, 'and'],
  [K.BarToken, 'or'],
  [K.CaretToken, 'xor'],
  [K.LessThanLessThanToken, 'shl'],
  [K.GreaterThanGreaterThanToken, 'shr'],
  [K.GreaterThanGreaterThanGreaterThanToken, 'ushr'],
  [K.LessThanToken, 'lt'],
  [K.GreaterThanToken, 'gt'],
  [K.LessThanEqualsToken, 'le'],
  [K.GreaterThanEqualsToken, 'ge'],
  [K.EqualsEqualsEqualsToken, 'eq'],
  [K.ExclamationEqualsEqualsToken, 'ne'],
]);

const COMPOUND = new Map([
  [K.PlusEqualsToken, 'add'],
  [K.MinusEqualsToken, 'sub'],
  [K.AsteriskEqualsToken, 'mul'],
  [K.SlashEqualsToken, 'div'],
  [K.PercentEqualsToken, 'rem'],
  [K.AsteriskAsteriskEqualsToken, 'pow'],
  [K.AmpersandEqualsToken, 'and'],
  [K.BarEqualsToken, 'or'],
  [K.CaretEqualsToken, 'xor'],
  [K.LessThanLessThanEqualsToken, 'shl'],
  [K.GreaterThanGreaterThanEqualsToken, 'shr'],
  [K.GreaterThanGreaterThanGreaterThanEqualsToken, 'ushr'],
]);

const SYNTAX_PASSED_THROUGH = new Set([
  K.SourceFile,
  K.VariableStatement,
  K.VariableDeclaration,
  K.ObjectBindingPattern,
  K.ArrayBindingPattern,
  K.BindingElement,
  K.OmittedExpression,
  K.FunctionDeclaration,
  K.FunctionExpression,
  K.ArrowFunction,
  K.Parameter,
  K.Block,
  K.IfStatement,
  K.ForOfStatement,
  K.ReturnStatement,
  K.BreakStatement,
  K.ContinueStatement,
  K.EmptyStatement,
  K.ExportAssignment,
  K.CallExpression,
  K.PropertyAccessExpression,
  K.ObjectLiteralExpression,
  K.PropertyAssignment,
  K.ShorthandPropertyAssignment,
  K.ArrayLiteralExpression,
  K.ParenthesizedExpression,
  K.ConditionalExpression,
  K.AsExpression,
  K.SatisfiesExpression,
  K.NonNullExpression,
  K.TypeAssertionExpression,
  K.Identifier,
  K.NumericLiteral,
  K.StringLiteral,
  K.TrueKeyword,
  K.FalseKeyword,
  K.ExportKeyword,
  K.DefaultKeyword,
]);

const TYPES_ONLY = new Set([
  K.TypeAliasDeclaration,
  K.InterfaceDeclaration,
  K.TypeParameter,
]);

function rewriting(fileName) {
  return context => file => {
    const f = context.factory;

    const fail = (node, what) => {
      const at = file.getLineAndCharacterOfPosition(node.getStart(file));
      throw new SyntaxError(
        `${fileName}:${at.line + 1}:${at.character + 1}: ${what}`,
      );
    };

    const call = (name, ...values) =>
      f.createCallExpression(
        f.createIdentifier('__' + name),
        undefined,
        values,
      );

    const withoutParensAndTypeNotes = node => {
      let inner = node;
      while (
        ts.isParenthesizedExpression(inner) ||
        ts.isNonNullExpression(inner) ||
        ts.isAsExpression(inner)
      ) {
        inner = inner.expression;
      }
      return inner;
    };

    const failIfHasSideEffects = node => {
      if (BINARY.has(node.kind)) {
        return;
      }
      const isPlain =
        ts.isIdentifier(node) ||
        ts.isNumericLiteral(node) ||
        ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node) ||
        ts.isParenthesizedExpression(node) ||
        (ts.isPrefixUnaryExpression(node) && node.operator === K.MinusToken) ||
        (ts.isBinaryExpression(node) && BINARY.has(node.operatorToken.kind));
      if (!isPlain) {
        fail(node, 'what is written to may hold names and sums only');
      }
      ts.forEachChild(node, failIfHasSideEffects);
    };

    const assign = (target, value, isAlone) => {
      const to = withoutParensAndTypeNotes(target);
      if (ts.isIdentifier(to)) {
        return f.createAssignment(to, value);
      }
      if (!isAlone) {
        fail(target, 'a lane or an entry is set in a statement of its own');
      }
      if (ts.isPropertyAccessExpression(to)) {
        failIfHasSideEffects(to.expression);
        const name = f.createStringLiteral(to.name.text);
        const whole = call('set', visit(to.expression), name, value);
        return assign(to.expression, whole, true);
      }
      if (ts.isElementAccessExpression(to)) {
        failIfHasSideEffects(to);
        const index = visit(to.argumentExpression);
        const whole = call('setAt', visit(to.expression), index, value);
        return assign(to.expression, whole, true);
      }
      return fail(target, 'this cannot be written to');
    };

    const expression = (node, isAlone) => {
      if (ts.isBinaryExpression(node)) {
        const operator = node.operatorToken.kind;
        if (operator === K.EqualsToken) {
          return assign(node.left, visit(node.right), isAlone);
        }
        if (COMPOUND.has(operator)) {
          const name = COMPOUND.get(operator);
          failIfHasSideEffects(withoutParensAndTypeNotes(node.left));
          const value = call(name, visit(node.left), visit(node.right));
          return assign(node.left, value, isAlone);
        }
        if (BINARY.has(operator)) {
          const name = BINARY.get(operator);
          return call(name, visit(node.left), visit(node.right));
        }
        if (
          operator === K.AmpersandAmpersandToken ||
          operator === K.BarBarToken
        ) {
          return ts.visitEachChild(node, visit, context);
        }
        return fail(node.operatorToken, `the operator ${K[operator]}`);
      }
      const isStep =
        (ts.isPostfixUnaryExpression(node) ||
          ts.isPrefixUnaryExpression(node)) &&
        (node.operator === K.PlusPlusToken ||
          node.operator === K.MinusMinusToken);
      if (isStep) {
        if (!isAlone) {
          fail(node, '++ and -- stand in a statement of their own');
        }
        failIfHasSideEffects(withoutParensAndTypeNotes(node.operand));
        const name = node.operator === K.PlusPlusToken ? 'add' : 'sub';
        const one = f.createNumericLiteral(1);
        return assign(node.operand, call(name, visit(node.operand), one), true);
      }
      if (ts.isPrefixUnaryExpression(node)) {
        const value = visit(node.operand);
        switch (node.operator) {
          case K.MinusToken:
            return ts.isNumericLiteral(node.operand)
              ? node
              : call('neg', value);
          case K.PlusToken:
            return value;
          case K.TildeToken:
            return call('not', value);
          case K.ExclamationToken:
            return f.updatePrefixUnaryExpression(node, value);
          default:
            return fail(node, `the operator ${K[node.operator]}`);
        }
      }
      if (ts.isElementAccessExpression(node)) {
        return call(
          'at',
          visit(node.expression),
          visit(node.argumentExpression),
        );
      }
      return visit(node);
    };

    const visit = node => {
      if (ts.isTypeNode(node) || TYPES_ONLY.has(node.kind)) {
        return node;
      }
      if (node.questionDotToken || node.dotDotDotToken || node.asteriskToken) {
        fail(node, 'the transformer does not know ?. or ... or function*');
      }
      switch (node.kind) {
        case K.BinaryExpression:
        case K.PrefixUnaryExpression:
        case K.PostfixUnaryExpression:
        case K.ElementAccessExpression:
          return expression(node, false);
        case K.ExpressionStatement:
          return f.updateExpressionStatement(
            node,
            expression(node.expression, true),
          );
        case K.ForStatement:
          return f.updateForStatement(
            node,
            node.initializer && visit(node.initializer),
            node.condition && visit(node.condition),
            node.incrementor && expression(node.incrementor, true),
            visit(node.statement),
          );
        case K.VariableDeclarationList:
          return f.createVariableDeclarationList(
            node.declarations.map(visit),
            ts.NodeFlags.Let,
          );
        case K.ImportDeclaration:
          if (node.moduleSpecifier.text !== LANGUAGE) {
            fail(node, `an import of anything but '${LANGUAGE}'`);
          }
          return node;
        default:
          if (SYNTAX_PASSED_THROUGH.has(node.kind)) {
            return ts.visitEachChild(node, visit, context);
          }
          return fail(node, `the transformer does not know ${K[node.kind]}`);
      }
    };

    return visit(file);
  };
}

export function transformShader(source, fileName) {
  const {outputText} = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    transformers: {before: [rewriting(fileName)]},
  });
  const names = new Set([
    ...BINARY.values(),
    'neg',
    'not',
    'set',
    'at',
    'setAt',
  ]);
  const operators = [...names]
    .map(name => `const __${name} = __ops.${name};`)
    .join('\n');
  return `${operators}\n${outputText}`;
}

export function moduleBody(source, fileName) {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}
