// The Google JavaScript and TypeScript style guides, as far as a linter can
// hold code to them. Prettier (.prettierrc.json) holds the layout: two
// spaces, single quotes, semicolons, 80 columns, no space inside braces.
import js from '@eslint/js';
import globals from 'globals';
import ts from 'typescript-eslint';

const GOOGLE = {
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
};

export default [
  {
    ignores: [
      'node_modules/',
      'covers/',
      '.claude-plugin/',
      'hooks/make-colors.js',
      'hooks/make-colors.d.ts',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {...globals.browser, ...globals.node},
    },
    rules: GOOGLE,
  },
  ...ts.configs.recommended.map(config => ({
    ...config,
    files: ['**/*.ts', '**/*.tsx'],
  })),
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      ...GOOGLE,
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {args: 'none', caughtErrors: 'none'},
      ],
      // the surface hands out its elements untyped, and JSX compiles to `h`
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
