# POC Atrium : navigation fluide entre apps Next.js, sans fork

    npm install
    npm run build
    npm run start:hub       # terminal 1
    npm run start:pricing   # terminal 2

Ouvrir http://localhost:3000, cliquer sur le compteur de la sidebar, puis sur « pricing » : le compteur garde sa valeur.
Couper `start:pricing` : le hub reste utilisable.

## Les trois réglages
1. Même `deploymentId` dans toutes les apps (sinon Next recharge la page).
2. Un monorepo, un seul `node_modules`, `turbopack.root` à la racine (sinon collisions de modules).
3. Le hub répond aux chargements directs avec `/shell`, qui va ensuite chercher le module.

## Limites
- Même version de Next et de React partout.
- Comportement non documenté par Next : à retester à chaque mise à jour.
- Testé en build de production avec Next 16.5.3. Non testé : `next dev`, Caddy, Entra ID.
