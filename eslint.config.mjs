import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'backend_fastapi/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
