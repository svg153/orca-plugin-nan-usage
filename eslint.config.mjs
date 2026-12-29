// Flat ESLint config. Focus: real bugs in the TypeScript sources (the Orca frame
// and worker). Media, generated types and CI scratch dirs are ignored.
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['media/**', '.orca/**', 'node_modules/**', '.ci-tmp/**', 'dist/**', 'orca-types/**'] },
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: false }],
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
)