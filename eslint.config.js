import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['tools/**/*.ts', 'tests/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // M0 spec §2: the simulation is pure and deterministic.
    files: ['src/sim/**/*.ts', 'src/content/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/render/**', '**/ui/**', '**/worker/**', 'react', 'react-dom', 'zustand'],
          message: 'src/sim must not depend on rendering, UI or the worker.',
        }],
      }],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG (src/sim/rng.ts).' },
        { object: 'Date', property: 'now', message: 'The sim has no real time: use state.tick.' },
        { object: 'performance', property: 'now', message: 'The sim has no real time: use state.tick.' },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'self', 'setTimeout', 'setInterval'],
      'no-restricted-syntax': ['error', { selector: "NewExpression[callee.name='Date']", message: 'The sim has no real time: use state.tick.' }],
    },
  },
);
