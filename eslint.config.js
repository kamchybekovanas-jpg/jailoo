// ESLint flat config for editors and optional CI use (`npx eslint .`).
export default [
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module' },
    rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', ignoreRestSiblings: true }], eqeqeq: ['error', 'smart'], 'no-eval': 'error' },
  },
  { ignores: ['src/vendor/**', 'node_modules/**'] },
];
