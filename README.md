# Kynn

Application de gestion des tâches, du calendrier et du budget pour familles nombreuses.

- Architecture complète et modèle de données : [ARCHITECTURE.md](ARCHITECTURE.md)
- Fondateur Angelos · co-fondatrice Néphélie

## Démarrer

```bash
npm install
node scripts/check-env.mjs     # vérifie .env.local et les accès Supabase
npm run dev                    # http://localhost:3000
```

`.env.local` est ignoré par git. Le modèle est dans `.env.example` ; quatre valeurs
proviennent du tableau de bord Supabase, le reste est déjà généré.

## Base de données

```bash
npm run db:push        # applique les migrations sur le projet distant
npm run db:types       # régénère src/lib/types/database.ts depuis le schéma
node scripts/sql.mjs "select ..."   # requête ponctuelle de vérification
```

Une migration par sujet. Un fichier déjà appliqué n'est jamais modifié : les
correctifs passent par une nouvelle migration, avec la raison du changement en
commentaire.

## Tests

```bash
npm run typecheck      # TypeScript
npm run build          # build de production
npm run test:db        # moteur de rotation et boucle de points, en SQL
npm run test:e2e       # parcours complet avec de vraies sessions
npm run build && npx next start --port 3210
npm run test:http      # rendu des pages et garde des routes protégées
```

`test:e2e` crée un foyer réel, trois enfants, une tâche en rotation, exerce un
pass de corvée puis la validation, et vérifie aussi ce qui doit échouer : un
enfant ne valide pas, ne s'attribue pas de points, ne lit pas le grand livre
d'un autre, et un foyer ne voit rien d'un autre foyer. Tout est supprimé à la fin.

## Organisation

```
src/app/(site)      pages publiques : landing, tarifs
src/app/(auth)      inscription, connexion, appairage, PIN enfant
src/app/(app)       application : aujourd'hui, calendrier, boutique, moi, admin
src/lib/domain      logique pure et testable : accent, dates, PIN
src/lib/supabase    clients navigateur, serveur et administrateur
supabase/migrations schéma, RLS, moteur, RPC
tests/db            tests SQL du moteur
tests/e2e           parcours applicatif et contrôles HTTP
```

Règle structurante : **lectures par RLS, écritures par RPC**. Les tables du grand
livre n'ont aucune policy d'écriture et le privilège lui-même est révoqué.

## Statut

Base de données, authentification, boucle de tâches, boutique, calendrier et
espace parent en place et testés. Restent le module budget (V2), les
notifications push et le mode hors ligne. Voir le séquencement en
[ARCHITECTURE.md §13](ARCHITECTURE.md).
