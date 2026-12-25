# Atrium Lab

Un hub Next.js qui garde sa sidebar pendant qu'on navigue dans des modules Next.js indépendants : chacun a ses dépendances, son build, son image et son déploiement. Sans fork de Next.js.

    packages/   le contrat commun, en deux packages versionnés
    gateway/    Caddy, seule porte d'entrée, et les réseaux Docker
    hub/        sidebar et accueil ; ne connaît aucun module au build
    modules/    un dossier autonome par module (peut vivre dans son propre dépôt)
    tools/      création de module, mise à jour de Next
    tests/

## Lancer avec Docker

    (cd gateway && docker compose up -d)            # en premier : crée les réseaux
    (cd hub && docker compose up -d --build)
    (cd modules/pricing && docker compose up -d --build)
    (cd modules/chatbot && docker compose up -d --build)

Ouvrir http://localhost:8080.

Caddy n'écoute que sur cette machine. `BIND=0.0.0.0` l'ouvre au réseau, à ne faire qu'une fois l'authentification en place.

## Gérer les modules

La page http://localhost:8080/hub/modules (« Gérer » dans la sidebar) montre l'état, l'activité sur une heure, la mémoire et le processeur de chaque module. Sans code, elle est en lecture seule. Pour redémarrer, éteindre, allumer et lire les journaux :

    npm run admin-code                      # crée le code dans hub/.env
    (cd hub && docker compose up -d)

- Le hub n'a pas accès à Docker. Il passe par le **superviseur** (`gateway/supervisor`), seul à détenir le socket, que les modules ne peuvent pas joindre et qui n'agit que sur les conteneurs étiquetés `atrium.module`.
- L'activité vient du journal de Caddy, sans adresse IP ni paramètre d'URL. Les préchargements de liens ne sont pas comptés, ni les chargements complets, servis d'abord par le hub.
- Un module éteint le reste après un redémarrage de la machine.
- Avec Entra ID, remplacer `isAdmin()` et `signIn()` dans `hub/hub/lib/admin.js` par un contrôle de rôle.

## Développer

Il faut pnpm et Caddy installés.

    npm run install:all
    npm run caddy                                                       # 8080
    (cd hub && MODULES_FILE=$PWD/config/modules.json pnpm dev)          # 3000
    (cd modules/pricing && pnpm dev)                                    # 3001

Lancer seulement les modules utiles. Un composant serveur modifié est mis à jour en gardant l'état de la page ; un composant client recharge la page.

## Ajouter un module

    npm run create-module -- stock "Stock" --beta

La commande crée le module, l'ajoute à `hub/config/modules.json` et met à jour la passerelle. `--dir=/autre/dossier` le crée hors du dépôt. Puis, avec Docker :

    (cd gateway && docker compose up -d)                  # coupure de moins d'une seconde
    (cd modules/stock && docker compose up -d --build)

Le hub n'a pas à redémarrer. Après une modification manuelle de `modules.json` : `npm run sync-gateway`.

## Modules internes et externes

- Un **module interne** suit le contrat : il s'affiche dans le hub, avec la sidebar. Il se crée avec `create-module`.
- Un **module externe** existait avant Atrium et ne change pas : il s'ouvre dans un nouvel onglet, sans la sidebar, mais profite du lien, de Caddy, d'un réseau privé et du suivi. Il se relie avec `link-app`.

## Relier un module externe

    npm run link-app -- wiki "Wiki" --port=3000 --dir=../wiki --service=web
    (cd gateway && docker compose up -d)
    (cd ../wiki && docker compose -f compose.yaml -f compose.atrium.yaml up -d)

`--port` est celui qu'il écoute dans son conteneur. La commande écrit `compose.atrium.yaml` à côté de son fichier compose, qui reste intact. Il ne doit plus publier son propre port, sinon il reste joignable sans passer par Caddy.

| Mode | Adresse | Convient à |
| --- | --- | --- |
| par défaut | `localhost:8101`, attribué | tous les modules |
| `--subdomain` | `wiki.localhost:8080` | tous, avec un DNS et un certificat génériques hors de localhost |
| `--path` | `/wiki/`, transmis tel quel | ceux qui ont un réglage de préfixe (`basePath`...) |
| `--strip` | `/wiki/`, retiré par Caddy | ceux dont toutes les adresses sont relatives |

- **Port attribué** : le premier libre entre 8101 et 8199, gardé dans `modules.json` pour que l'adresse ne change plus. `--public-port=8150` pour l'imposer. Sur un serveur, ouvrir la plage une fois pour toutes dans le pare-feu.
- **Adresse à partager** : `/wiki` sur le hub redirige vers le bon port ou sous-domaine.
- **Pourquoi pas un préfixe ou un cookie ?** Le navigateur fabrique lui-même les demandes comme `/static/app.js`. Le préfixe y est perdu, et un cookie est commun à tous les onglets : avec deux modules ouverts, les requêtes de l'un partent chez l'autre. Seul l'en-tête `Host` (nom et port) accompagne chaque requête et reste propre à l'onglet.
- **Cookies** : le navigateur les partage entre les ports d'une même machine. Caddy range donc les cookies de session (`HttpOnly`) sous un nom propre au module, et ne transmet ni ceux des autres, ni ceux du hub. Les cookies lisibles en JavaScript ne sont pas isolés. `--subdomain` isole tout.
- **`--path` et `--strip`** : le module partage l'origine du hub, donc son JavaScript peut agir sur le hub au nom de l'utilisateur.
- **Hors de Docker** : `--upstream=host.docker.internal:3000` ou `--upstream=10.0.0.12:8080`. Il est alors visible dans la page Modules, sans pouvoir être piloté.
- **État** : un module externe est « en marche » dès qu'il répond, même par une page de connexion. `--health=/health` choisit l'adresse interrogée.

## Règles pour un module interne

- Son code vit dans un dossier à son nom, et toutes ses routes sont sous `/<nom>`.
- `app/layout.js` ne contient que `<Frame>`. Styles et providers vont dans `app/<nom>/layout.js`.
- Même version de Next et de React que le hub (`packages/contract/version.mjs`). Le build échoue sinon. Les autres librairies sont libres.
- Installer avec pnpm : les versions des librairies font partie de leur chemin, ce qui évite les collisions.

- Son `compose.yaml` porte l'étiquette `atrium.module` (générée), sans quoi la page Modules ne peut pas le piloter.
- Il expose `/<nom>/atrium-status` (généré), que le hub interroge pour connaître son état.

## Le contrat

- **`@atrium-lab/contract`** : réglages Next, versions, contrôles. Une nouvelle version peut être adoptée module par module.
- **`@atrium-lab/frame`** : le cadre partagé dans le navigateur. Il ne devrait presque jamais changer : une nouvelle version oblige à tout redéployer.

Les deux sont livrés en archives dans le dossier `atrium/` de chaque app, sans registre à configurer. Après une modification, augmenter la version puis `npm run sync-contract`. Avec un registre, remplacer `file:atrium/...tgz` par le numéro de version dans `package.json`.

## Mettre à jour Next

    npm run bump-next -- 16.6.0

Change le contrat, les `package.json` et les lockfiles de toutes les apps du dépôt. Lancer ensuite les tests, puis tout redéployer. Un module en retard est grisé « à mettre à jour » dans la sidebar, sans gêner les autres.

## Comment ça marche

- **Navigation fluide** : Next recharge la page si l'autre app a un `deploymentId` différent. Il est ici commun, et dérivé du contrat.
- **Pas de collision** : Turbopack identifie chaque fichier par son chemin (`turbopackModuleIds: 'named'`). Le code des apps a des chemins uniques, Next et React ont le même.
- **Sidebar conservée** : `router.refresh()` et `revalidatePath` redemandent le layout racine au module. `Frame` étant identique partout, React garde la sidebar du hub.
- **F5 et liens directs** : Caddy envoie les pages complètes au hub, dont la route `[...path]` va chercher le module.
- **État des modules** : le hub les interroge à travers Caddy et garde la réponse 3 secondes. La sidebar se met à jour toutes les 10 secondes et à chaque navigation.
- **Redéploiement** : chaque build a un identifiant. S'il change pendant qu'un onglet est ouvert, la sidebar propose de recharger.

## Tests

    npm run build:all && npm test    # production
    npm run test:dev                 # next dev et rechargement à chaud
    DOCKER=1 npm test                # conteneurs déjà lancés
    python3 tests/test_isolation.py  # idem, réseau entre modules
    python3 tests/test_admin.py      # idem, page Modules (demande un code admin)
    python3 tests/test_external.py   # idem, modules externes

GitHub Actions lance le tout à chaque push. « Compatibilité Next » essaie la dernière version chaque lundi, une fois le workflow sur la branche par défaut.

## Limites

- Repose sur des comportements non documentés de Next, dont des options `experimental`. Relancer les tests à chaque mise à jour.
- Au F5, la sidebar arrive d'abord, le contenu du module ensuite.
- Un redéploiement est détecté en 10 secondes environ. D'ici là, un onglet ouvert peut mélanger ancien et nouveau code.
- Les modules ne se joignent pas directement, mais peuvent passer par Caddy comme n'importe quel client.
- **Pas d'authentification**, sauf un code partagé pour gérer les modules : ne pas exposer. Chaque module devra vérifier l'identité lui-même.
- Le CSS global d'un module s'applique à toute la page : préférer les CSS modules.
- Coût en JS des réglages du contrat : environ 6 Ko compressés sur 290, mesuré sur un module avec recharts, date-fns, lucide et valibot.
