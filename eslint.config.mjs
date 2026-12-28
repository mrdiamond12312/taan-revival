import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { importX } from 'eslint-plugin-import-x';
import noRelativeImportPaths from 'eslint-plugin-no-relative-import-paths';
import prettier from 'eslint-plugin-prettier/recommended';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const importOrder = [
  'error',
  {
    groups: ['builtin', 'external', 'parent', 'sibling', 'index'],
    'newlines-between': 'always',
    pathGroups: [{ pattern: '@/**', group: 'parent', position: 'before' }],
    pathGroupsExcludedImportTypes: ['type'],
    alphabetize: { order: 'asc', caseInsensitive: true },
  },
];

const absoluteImports = (rootDir) => ['error', { allowSameFolder: true, rootDir, prefix: '@' }];

export default defineConfig(
  globalIgnores(['**/dist', '**/coverage', 'apps/web/public', 'tools/jmd-unpack/unpacked']),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { 'import-x': importX, 'no-relative-import-paths': noRelativeImportPaths },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: ['apps/*/tsconfig.json', 'packages/*/tsconfig.json', 'tools/*/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
    rules: { 'import-x/order': importOrder },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      eqeqeq: 'error',
      'no-console': 'error',
      'import-x/order': importOrder,
      'import-x/no-cycle': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/no-extraneous-dependencies': 'error',
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-relative-import-paths/no-relative-import-paths': absoluteImports('apps/web/src'),
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // Routes export the router next to lazy components, as the boilerplate does.
    files: ['apps/web/configs/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Nest reads constructor types at runtime, so type-only imports would break injection here.
    files: ['apps/server/**/*.ts'],
    rules: {
      'no-relative-import-paths/no-relative-import-paths': absoluteImports('apps/server/src'),
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      // Response DTOs are returned as plain objects of their shape.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
    },
  },
  {
    files: ['tools/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  prettier,
);
