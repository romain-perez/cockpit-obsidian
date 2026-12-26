# Plugin Obsidian « Cockpit »

**Tout le Cockpit dans un onglet Obsidian** : la même interface que la version web, avec ses tuiles et ses applis. Un clic sur une note l'ouvre dans un nouvel onglet (avec Ctrl, à côté), et Ctrl + survol en montre l'aperçu. `Ctrl+K` ouvre la recherche du Cockpit quand son onglet est actif. Les liens web s'ouvrent dans le navigateur.

Sur ordinateur uniquement.

## Ce qu'il faut sur l'ordinateur

Le plugin **affiche** le Cockpit ; c'est le **serveur du projet** qui lit les notes. Il faut donc, sur chaque ordinateur :

1. le projet, cloné n'importe où dans le dossier personnel (`npm install` et `npm run build` ne sont pas nécessaires pour le serveur) ;
2. Node.js 24 ou plus récent.

À l'ouverture de l'onglet, le plugin :

1. utilise le serveur s'il tourne déjà (service `cockpit`, `npm start`) ;
2. sinon, cherche le projet sur l'ordinateur : le lien d'installation du plugin, puis le dossier personnel, et sous Windows les disques C, D et E ;
3. propose de le démarrer la première fois, puis le fait tout seul. Le serveur s'arrête avec Obsidian ;
4. s'il manque quelque chose (projet, Node.js, mise à jour), dit quoi et comment faire.

Sans `cockpit.config.json`, le serveur utilise le coffre ouvert et les valeurs par défaut, et l'écran de premier démarrage demande quels **dossiers ne jamais lire**. Le dossier du projet, ces exclusions et l'accord de démarrage restent sur l'ordinateur : ils ne sont pas synchronisés avec le coffre.

Le plugin ne démarre rien si l'adresse du serveur est celle d'un autre ordinateur.

## Installation

```bash
npm install
npm run build:plugin    # crée extras/obsidian-plugin/dist/
```

Puis, au choix :

- un **lien** : `ln -s "$PWD/extras/obsidian-plugin/dist" ~/vault/.obsidian/plugins/cockpit` (adapter le chemin du coffre) ; chaque compilation met le plugin à jour ;
- une **copie** de `main.js`, `styles.css` et `manifest.json` dans `<coffre>/.obsidian/plugins/cockpit/`.

Dans Obsidian : **Réglages → Plugins communautaires → recharger la liste → activer « Cockpit »**. Après une mise à jour, désactiver puis réactiver le plugin, ou redémarrer Obsidian.

## Réglages

- **Adresse du serveur** : `http://127.0.0.1:4321` par défaut.
- **Dossier du projet** et **Démarrer le serveur tout seul** : propres à cet ordinateur.
- **Ouvrir au démarrage** d'Obsidian.

Commandes : « Ouvrir le Cockpit » et « Se reconnecter au serveur ».

## Comment c'est fait

- L'interface est celle de `src/`. Ce qui dépend de l'endroit passe par un **hôte** (`src/host.ts`) ; le plugin fournit le sien (`src/view.tsx`).
- Elle vit dans un **shadow root** : les styles d'Obsidian et de son thème ne l'atteignent pas. À la compilation, `scope-css.ts` transforme les tailles d'écran en tailles d'onglet.
- `src/project.ts` cherche le projet et Node, `src/server.ts` se connecte et démarre le serveur, `src/Connection.tsx` affiche l'état.
- Tests : `test/obsidian-plugin.test.ts`, `test/plugin-server.test.ts` (vrai démarrage, aussi exécuté sous Windows).
