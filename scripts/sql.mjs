// Exécute du SQL sur la base distante via l'API Management (rôle postgres).
// Réservé à la vérification et au débogage : les migrations passent par la CLI.
//
// Usage :
//   node scripts/sql.mjs "select count(*) from public.profiles"
//   node scripts/sql.mjs --file chemin/vers/requete.sql

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const env = {};
for (const line of readFileSync(join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
}

const args = process.argv.slice(2);
const query = args[0] === '--file' ? readFileSync(args[1], 'utf8') : args.join(' ');
if (!query?.trim()) {
  console.error('Aucune requête fournie.');
  process.exit(1);
}

const res = await fetch(
  `https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/database/query`,
  {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
  },
);

const text = await res.text();
if (!res.ok) {
  console.error(`HTTP ${res.status}`);
  console.error(text);
  process.exit(1);
}

let rows;
try {
  rows = JSON.parse(text);
} catch {
  console.log(text);
  process.exit(0);
}

if (Array.isArray(rows) && rows.length === 0) {
  console.log('(aucune ligne)');
} else if (Array.isArray(rows) && typeof rows[0] === 'object' && rows[0] !== null) {
  console.table(rows);
} else {
  console.log(JSON.stringify(rows, null, 2));
}
