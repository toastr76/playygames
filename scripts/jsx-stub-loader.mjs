// Node-Loader nur für Tests: .jsx-Dateien (React-Oberfläche) werden durch leere Platzhalter mit denselben
// Exportnamen ersetzt. So lassen sich die echten Spiel-Registrierungen (Regeln, Spielerzahlen, Online-Regeln)
// headless laden, ohne React oder JSX zu übersetzen.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function load(url, context, nextLoad) {
  if (!url.endsWith('.jsx')) return nextLoad(url, context);
  const src = fs.readFileSync(fileURLToPath(url), 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()).filter(Boolean).forEach((n) => names.add(n));
  const body = [...names].filter((n) => n !== 'default').map((n) => 'export const ' + n + ' = () => null;').join('\n');
  return { format: 'module', shortCircuit: true, source: body + (/export\s+default/.test(src) ? '\nexport default () => null;' : '') };
}
