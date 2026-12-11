import {dirname, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const TIDEPOOL = fileURLToPath(new URL('../../', import.meta.url));

export const COMMENT_RULE_FILES = [
  '**/*.js',
  '**/*.mjs',
  '**/*.cjs',
  '**/*.ts',
  '**/*.tsx',
];

export const COMMENT_RULE_IGNORES = [
  'node_modules/**',
  '.claude-plugin/types/**',
  'hooks/make-colors.js',
  'hooks/make-colors.d.ts',
];

const LAYER_FOLDERS = [
  ['src/domain/', 'domain'],
  ['src/application/', 'application'],
  ['src/presenter/', 'presenter'],
  ['src/adapter/web/', 'adapter/web'],
  ['src/adapter/claude/', 'adapter/claude'],
  ['src/infrastructure/web/', 'infrastructure/web'],
  ['src/infrastructure/claude/', 'infrastructure/claude'],
  ['hooks/', 'hooks'],
  ['test/', 'test'],
  ['tools/', 'tools'],
];

const EVERY_SOURCE_LAYER = [
  'domain',
  'application',
  'presenter',
  'adapter/web',
  'adapter/claude',
  'infrastructure/web',
  'infrastructure/claude',
];

export const LAYER_MAY_IMPORT = {
  domain: ['domain'],
  application: ['domain', 'application'],
  presenter: ['domain', 'application', 'presenter'],
  'adapter/web': [
    'domain',
    'application',
    'presenter',
    'adapter/web',
    'infrastructure/web',
  ],
  'adapter/claude': [
    'domain',
    'application',
    'presenter',
    'adapter/claude',
    'infrastructure/claude',
  ],
  'infrastructure/web': ['domain', 'application', 'infrastructure/web'],
  'infrastructure/claude': ['domain', 'application', 'infrastructure/claude'],
  hooks: [...EVERY_SOURCE_LAYER, 'hooks'],
  test: [...EVERY_SOURCE_LAYER, 'tools', 'test'],
  tools: [...EVERY_SOURCE_LAYER, 'tools'],
  other: [...EVERY_SOURCE_LAYER, 'tools', 'test'],
};

const CLAUDE_CODE = /^claude-code(\/.*)?$/;
const NODE_BUILTIN =
  /^(node:.*|assert|fs|path|url|os|child_process|worker_threads)$/;

const PACKAGES_ALLOWED = {
  domain: [],
  application: [],
  presenter: [],
  'adapter/web': [],
  'adapter/claude': [CLAUDE_CODE],
  'infrastructure/web': [],
  'infrastructure/claude': [CLAUDE_CODE],
  hooks: [CLAUDE_CODE],
  test: [CLAUDE_CODE],
  'test/node': [NODE_BUILTIN],
  tools: [/./],
  other: [/./],
};

export const KNOWN_LAYER_BREACHES = [
  {from: 'src/adapter/claude/look.ts', to: 'hooks/make-colors.js'},
];

function tidepoolPathOf(file) {
  return relative(TIDEPOOL, file).split(sep).join('/');
}

export function layerOf(file) {
  const path = tidepoolPathOf(file);
  const found = LAYER_FOLDERS.find(([folder]) => path.startsWith(folder));
  return found ? found[1] : 'other';
}

function packageRulesOf(file, layer) {
  if (layer === 'test' && /\.js$/.test(file)) {
    return PACKAGES_ALLOWED['test/node'];
  }
  return PACKAGES_ALLOWED[layer];
}

function isKnownBreach(from, to) {
  return KNOWN_LAYER_BREACHES.some(
    breach => breach.from === from && breach.to === to,
  );
}

function sourcesOf(node) {
  if (node.source && typeof node.source.value === 'string') {
    return [node.source];
  }
  return [];
}

const layers = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Imports point inward only: each layer names what it may import.',
    },
    schema: [],
    messages: {
      inward:
        '{{from}} ({{fromLayer}}) may not import {{to}} ({{toLayer}}): ' +
        'the {{fromLayer}} layer imports only {{allowed}}.',
      hooks: '{{from}} may not import from hooks/, which only wires.',
      outsidePackage:
        '{{from}} ({{fromLayer}}) may not import the package "{{to}}".',
    },
  },
  create(context) {
    const file = context.filename;
    const from = tidepoolPathOf(file);
    const fromLayer = layerOf(file);
    function check(source) {
      const name = source.value;
      if (!name.startsWith('.')) {
        const allowed = packageRulesOf(file, fromLayer);
        if (!allowed.some(pattern => pattern.test(name))) {
          context.report({
            node: source,
            messageId: 'outsidePackage',
            data: {from, fromLayer, to: name},
          });
        }
        return;
      }
      const target = resolve(dirname(file), name);
      const to = tidepoolPathOf(target);
      const toLayer = layerOf(target);
      if (isKnownBreach(from, to)) {
        return;
      }
      if (toLayer === 'hooks' && fromLayer !== 'hooks') {
        context.report({node: source, messageId: 'hooks', data: {from}});
        return;
      }
      const allowed = LAYER_MAY_IMPORT[fromLayer];
      if (!allowed.includes(toLayer)) {
        context.report({
          node: source,
          messageId: 'inward',
          data: {from, fromLayer, to, toLayer, allowed: allowed.join(', ')},
        });
      }
    }
    return {
      ImportDeclaration: node => sourcesOf(node).forEach(check),
      ExportNamedDeclaration: node => sourcesOf(node).forEach(check),
      ExportAllDeclaration: node => sourcesOf(node).forEach(check),
      ImportExpression(node) {
        if (node.source.type === 'Literal') {
          check(node.source);
        }
      },
    };
  },
};

const noComments = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'No comments: a name, a function, a test name or docs/ says it.',
    },
    schema: [],
    messages: {
      comment:
        'No comments in this project. Say it with a name, a smaller ' +
        'function or a test name; why a number is what it is, or what was ' +
        'measured in the app, goes to docs/.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type !== 'Shebang') {
            context.report({loc: comment.loc, messageId: 'comment'});
          }
        }
      },
    };
  },
};

export const harness = {
  meta: {name: 'harness'},
  rules: {layers, 'no-comments': noComments},
};
