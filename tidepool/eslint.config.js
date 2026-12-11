import js from '@eslint/js';
import globals from 'globals';
import ts from 'typescript-eslint';

import {
  COMMENT_RULE_FILES,
  COMMENT_RULE_IGNORES,
  harness,
} from './tools/harness/eslint_rules.js';

const NO_COMMENTS = 'error';

const GOOGLE_STYLE_RULES = {
  'no-var': 'error',
  'prefer-const': ['error', {destructuring: 'all'}],
  'one-var': ['error', 'never'],
  curly: ['error', 'all'],
  eqeqeq: ['error', 'always'],
  camelcase: ['error', {properties: 'never'}],
  'new-cap': 'error',
  'no-array-constructor': 'error',
  'no-new-wrappers': 'error',
  'no-throw-literal': 'error',
  'prefer-rest-params': 'error',
  'prefer-spread': 'error',
  'guard-for-in': 'error',
  'no-multi-str': 'error',
  'no-caller': 'error',
  'no-extend-native': 'error',
  'no-with': 'error',
  'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none'}],
  'no-empty': ['error', {allowEmptyCatch: true}],
};

const SURFACE_ELEMENTS_ARE_UNTYPED = {
  '@typescript-eslint/no-explicit-any': 'off',
};

const DOMAIN_READS_NO_CLOCK_AND_NO_IO = {
  'no-restricted-globals': [
    'error',
    ...[
      'Date',
      'performance',
      'setTimeout',
      'setInterval',
      'clearTimeout',
      'clearInterval',
      'requestAnimationFrame',
      'localStorage',
      'sessionStorage',
      'document',
      'window',
      'navigator',
      'fetch',
      'console',
      'process',
    ].map(name => ({
      name,
      message: 'The domain reads no clock and no I/O: hand it in.',
    })),
  ],
  'no-restricted-properties': [
    'error',
    {
      object: 'Math',
      property: 'random',
      message: 'The domain takes its randomness handed in.',
    },
  ],
};

export default [
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
  },
  {
    ignores: [
      'node_modules/',
      'covers/',
      '_emu/',
      '.claude-plugin/',
      'hooks/make-colors.js',
      'hooks/make-colors.d.ts',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {...globals.browser, ...globals.node},
    },
    rules: GOOGLE_STYLE_RULES,
  },
  ...ts.configs.recommended.map(config => ({
    ...config,
    files: ['**/*.ts', '**/*.tsx'],
  })),
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      ...GOOGLE_STYLE_RULES,
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {args: 'none', caughtErrors: 'none'},
      ],
      ...SURFACE_ELEMENTS_ARE_UNTYPED,
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs', '**/*.ts', '**/*.tsx'],
    plugins: {harness},
    rules: {'harness/layers': 'error'},
  },
  {
    files: ['src/domain/**'],
    rules: DOMAIN_READS_NO_CLOCK_AND_NO_IO,
  },
  {
    files: COMMENT_RULE_FILES,
    ignores: COMMENT_RULE_IGNORES,
    plugins: {harness},
    rules: {'harness/no-comments': NO_COMMENTS},
  },
];
