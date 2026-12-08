/**
 * @fileoverview Turns a shader file (the TypeScript the app compiles for
 * the GPU) into JavaScript that runs on the CPU. A vector there is a number
 * with lanes, so `a + b` may add vectors; JavaScript cannot, so every
 * operator is rewritten to a call (`__add(a, b)`) that looks at what it is
 * given (runtime/language.js's `OPERATORS`). A lane or an entry that is
 * written (`c.rgb = v`, `list[i] = v`) becomes a new value put back in its
 * variable, so vectors copy as the language says. Types go, and the import
 * of 'claude-code/shader' becomes a `require` of it.
 *
 * Whatever syntax this does not know is an error, never passed through.
 */

import ts from 'typescript';

const K = ts.SyntaxKind;

/** The one module a shader may import. */
export const LANGUAGE = 'claude-code/shader';

/** What each operator between two values is rewritten to a call of. */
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

/** The operator each `op=` applies. */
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

/** Syntax that stands as it is, its parts looked at in turn. */
const KEPT = new Set([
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

/** Syntax that is only types: TypeScript drops it. */
const TYPES_ONLY = new Set([
  K.TypeAliasDeclaration,
  K.InterfaceDeclaration,
  K.TypeParameter,
]);

/**
 * @param {string} fileName The shader's, for errors.
 * @return {function(!ts.TransformationContext): function(!ts.SourceFile):
 *     !ts.SourceFile} The rewriting, as TypeScript takes one.
 */
function rewriting(fileName) {
  return context => file => {
    const f = context.factory;

    /**
     * @param {!ts.Node} node Where.
     * @param {string} what What is wrong there.
     */
    const fail = (node, what) => {
      const at = file.getLineAndCharacterOfPosition(node.getStart(file));
      throw new SyntaxError(
        `${fileName}:${at.line + 1}:${at.character + 1}: ${what}`,
      );
    };

    /**
     * @param {string} name One of `OPERATORS`.
     * @param {...!ts.Expression} values
     * @return {!ts.Expression} A call of it.
     */
    const call = (name, ...values) =>
      f.createCallExpression(
        f.createIdentifier('__' + name),
        undefined,
        values,
      );

    /**
     * @param {!ts.Expression} node What is written to, or what holds it.
     * @return {!ts.Expression} It, without the brackets and type notes
     *     about it.
     */
    const bare = node => {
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

    /**
     * Something written to is read as well, so it is worked out more than
     * once: nothing in it may do anything.
     * @param {!ts.Node} node Part of what is written to.
     */
    const mustBePlain = node => {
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
      ts.forEachChild(node, mustBePlain);
    };

    /**
     * @param {!ts.Expression} target What is written to.
     * @param {!ts.Expression} value What it is given, rewritten already.
     * @param {boolean} isAlone Whether nothing reads the assignment's own
     *     value.
     * @return {!ts.Expression} The write.
     */
    const assign = (target, value, isAlone) => {
      const to = bare(target);
      if (ts.isIdentifier(to)) {
        return f.createAssignment(to, value);
      }
      if (!isAlone) {
        fail(target, 'a lane or an entry is set in a statement of its own');
      }
      if (ts.isPropertyAccessExpression(to)) {
        mustBePlain(to.expression);
        const name = f.createStringLiteral(to.name.text);
        const whole = call('set', visit(to.expression), name, value);
        return assign(to.expression, whole, true);
      }
      if (ts.isElementAccessExpression(to)) {
        mustBePlain(to);
        const index = visit(to.argumentExpression);
        const whole = call('setAt', visit(to.expression), index, value);
        return assign(to.expression, whole, true);
      }
      return fail(target, 'this cannot be written to');
    };

    /**
     * @param {!ts.Expression} node An expression.
     * @param {boolean} isAlone Whether nothing reads its value: it is a
     *     statement, or a `for`'s step.
     * @return {!ts.Expression} It, rewritten.
     */
    const expression = (node, isAlone) => {
      if (ts.isBinaryExpression(node)) {
        const operator = node.operatorToken.kind;
        if (operator === K.EqualsToken) {
          return assign(node.left, visit(node.right), isAlone);
        }
        if (COMPOUND.has(operator)) {
          const name = COMPOUND.get(operator);
          mustBePlain(bare(node.left));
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
        mustBePlain(bare(node.operand));
        const name = node.operator === K.PlusPlusToken ? 'add' : 'sub';
        const one = f.createNumericLiteral(1);
        return assign(node.operand, call(name, visit(node.operand), one), true);
      }
      if (ts.isPrefixUnaryExpression(node)) {
        const value = visit(node.operand);
        switch (node.operator) {
          case K.MinusToken:
            // a number written with its sign stays a number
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

    /**
     * @param {!ts.Node} node Any syntax.
     * @return {!ts.Node} It, rewritten.
     */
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
          // a `const` vector's lanes may be written, which here puts a
          // new vector in the variable: every variable is a `let`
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
          if (KEPT.has(node.kind)) {
            return ts.visitEachChild(node, visit, context);
          }
          return fail(node, `the transformer does not know ${K[node.kind]}`);
      }
    };

    return visit(file);
  };
}

/**
 * @param {string} source A shader file's text.
 * @param {string} fileName Its name, for errors.
 * @return {string} The body of a function of `require`, `exports` and
 *     `__ops` (the operators, by name) that runs the shader: it asks
 *     `require` for the language, and sets `exports.default`.
 */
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

/**
 * @param {string} source An ES module of the runtime's.
 * @param {string} fileName
 * @return {string} It as the body of a function of `require` and
 *     `exports`.
 */
export function moduleBody(source, fileName) {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}
