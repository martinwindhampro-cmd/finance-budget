// Contrôle statique du JavaScript de l'application (sans style : seulement ce qui casse vraiment à l'exécution).
import globals from 'globals';
export default [{
  files: ['**/*.js'],
  languageOptions: {
    ecmaVersion: 2022, sourceType: 'script',
    globals: { ...globals.browser, firebase: 'readonly', Chart: 'readonly', XLSX: 'readonly', applyTheme: 'readonly' }   // applyTheme : défini dans le petit script d'en-tête de shell.html
  },
  linterOptions: { reportUnusedDisableDirectives: false },
  rules: { 'no-undef': 'error', 'no-redeclare': 'error', 'no-const-assign': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-unreachable': 'error',
    'no-func-assign': 'error', 'no-self-assign': 'error', 'no-unsafe-negation': 'error', 'use-isnan': 'error', 'valid-typeof': 'error' }
}];
