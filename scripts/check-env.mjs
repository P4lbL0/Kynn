// Vérifie que .env.local est complet et que les accès Supabase fonctionnent.
// Usage : node scripts/check-env.mjs
// N'affiche jamais la valeur d'un secret, uniquement son état.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv(file) {
  let raw;
  try {
    raw = readFileSync(join(root, file), 'utf8');
  } catch {
    return null;
  }
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    // retire un commentaire de fin de ligne puis les espaces et guillemets
    const value = m[2].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    env[m[1]] = value;
  }
  return env;
}

const env = loadEnv('.env.local');
if (!env) {
  console.error('.env.local introuvable. Copie .env.example et remplis-le.');
  process.exit(1);
}

const required = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_PROJECT_REF',
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_DB_PASSWORD',
  'MEMBER_PIN_PEPPER',
  'VAPID_PRIVATE_KEY',
  // Sans lui, /api/cron/purge-photos refuse de tourner et les fichiers
  // périmés restent dans le bucket.
  'CRON_SECRET',
];

let ok = true;
const missing = [];
console.log('Variables\n');
for (const key of required) {
  const filled = Boolean(env[key]);
  if (!filled) { ok = false; missing.push(key); }
  console.log(`  ${filled ? 'OK     ' : 'MANQUE '} ${key}`);
}

if (!ok) {
  console.log(`\n${missing.length} variable(s) à remplir dans .env.local.`);
  process.exit(1);
}

const url = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, '');
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = env.SUPABASE_SERVICE_ROLE_KEY;

async function probe(label, path, key) {
  // Les clés nouvelle génération (sb_publishable_ / sb_secret_) ne sont pas des JWT :
  // elles vont dans l'en-tête `apikey` uniquement. Un `Authorization: Bearer <clé>`
  // ferait échouer la vérification JWT de PostgREST avec un 401 trompeur.
  const legacyJwt = key.startsWith('eyJ');
  try {
    const res = await fetch(`${url}${path}`, {
      headers: legacyJwt
        ? { apikey: key, Authorization: `Bearer ${key}` }
        : { apikey: key },
    });
    const good = res.status < 400;
    if (!good) ok = false;
    console.log(`  ${good ? 'OK     ' : 'ECHEC  '} ${label} (HTTP ${res.status})`);
  } catch (e) {
    ok = false;
    console.log(`  ECHEC   ${label} : ${e.message}`);
  }
}

console.log('\nAccès Supabase\n');
await probe('Auth, clé publique', '/auth/v1/health', anon);
// Volontairement pas /rest/v1/ avec la clé publique : la racine OpenAPI de PostgREST
// est réservée aux clés secrètes et répond 401 même avec une clé publique valide.
await probe('Auth, réglages', '/auth/v1/settings', anon);
await probe('REST, clé serveur', '/rest/v1/', secret);

console.log(ok ? '\nTout est bon.' : '\nAu moins un accès a échoué.');
process.exit(ok ? 0 : 1);
