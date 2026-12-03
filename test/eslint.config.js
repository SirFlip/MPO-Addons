// Prüft die Quellen in src/ auf die zwei Regeln, die sich maschinell prüfen lassen (siehe CODING_STANDARDS.md):
// ES5-Syntax (Userscripts laufen auf iOS ohne Transpiler, der Test-Build per eval in jsdom) und kein HTML aus
// Zeichenketten. Aufruf aus dem Repo-Wurzelverzeichnis, weil ESLint nur Dateien unter dem Arbeitsverzeichnis prüft:
//   cd test && npm run lint
module.exports = [
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 5, sourceType: 'script' },
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]",
          message: 'Kein HTML aus Zeichenketten: DOM mit MPO.el bauen, Text über textContent setzen.' },
        { selector: "CallExpression[callee.property.name=/^(insertAdjacentHTML|write|writeln)$/]",
          message: 'Kein HTML aus Zeichenketten: DOM mit MPO.el bauen, Text über textContent setzen.' }
      ]
    }
  }
];
