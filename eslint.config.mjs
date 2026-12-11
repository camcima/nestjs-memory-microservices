import tseslint from 'typescript-eslint';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'commitlint.config.mjs',
      'vitest.config.mts',
      'eslint.config.mjs',
      // Byte-copied from lib-standards (same list as .prettierignore).
      'scripts/lib/',
      'scripts/release-guard.mjs',
      'scripts/release-notes.mjs',
      'scripts/verify-pack.mjs',
    ],
  },
  ...tseslint.configs.recommended,
  prettierRecommended,
  {
    languageOptions: {
      parserOptions: {
        project: 'tsconfig.spec.json',
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.node,
        ...globals.vitest,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
