# Plugin Obsidian « Cockpit »

**Tout le Cockpit dans un onglet Obsidian**, en style « Hologramme » (cyan sur bleu nuit, lignes fines, coins carrés) : les mêmes espaces (Aujourd'hui, École, Projets, Perso), les mêmes vues (calendrier avec ajout et modification, À faire avec « Fait » et « Cocher », journal, activité, semaine, modules, stats, refcards, Drive, projets, dossiers, notes récentes) et la recherche (`/` ou Ctrl+K quand l'onglet est actif).

L'accueil d'« Aujourd'hui » est un écran propre au plugin : cours en cours avec l'anneau de progression, cours suivant, semaine et examens, À faire, note CFC provisoire.

Dans Obsidian, un clic sur une note l'ouvre dans un nouvel onglet (avec Ctrl, à côté) et Ctrl + survol en montre l'aperçu. Les liens web (Drive, connexion Google) s'ouvrent dans le navigateur.

Le plugin **affiche** l'interface : les données et les actions passent par le serveur du Cockpit (`npm start` ou le service `cockpit`), qui garde la synchro Google, l'état git des projets, le Drive et les écritures sûres dans le vault. Il fonctionne sur ordinateur uniquement.

## Installation

```bash
npm run build                       # compile l'interface web et le plugin (extras/obsidian-plugin/dist/)
ln -s "$PWD/extras/obsidian-plugin/dist" ~/vault/.obsidian/plugins/cockpit   # adapter le chemin du coffre
```

Puis dans Obsidian : **Réglages → Plugins communautaires → recharger la liste → activer « Cockpit »**. Avec un lien, chaque `npm run build` met le plugin à jour : désactiver puis réactiver le plugin (ou redémarrer Obsidian) pour charger la nouvelle version.

## Utilisation

- Icône de jauge dans la barre de gauche, ou commande **« Cockpit : Ouvrir le Cockpit »** (un raccourci peut lui être donné dans Réglages → Raccourcis).
- L'onglet retient la vue ouverte (même vue après un redémarrage d'Obsidian).
- Réglages du plugin : **adresse du serveur** (par défaut `http://127.0.0.1:4321`) et **ouverture au démarrage**.

## Comment c'est fait

- L'interface est **celle de la version web** (`src/App.tsx` et ses composants) : toute amélioration du Cockpit arrive dans les deux.
- Ce qui dépend de l'endroit passe par un **hôte** (`src/host.ts`) : appels au serveur, ouverture des notes, navigation, raccourcis. Le navigateur garde son comportement ; le plugin fournit le sien (`src/view.tsx` : `requestUrl` d'Obsidian, `openLinkText`, vue mémorisée par l'onglet, raccourcis seulement dans l'onglet).
- **Styles** : à la compilation, `scope-css.ts` limite la feuille de style web à l'onglet (`.cockpit-app`), transforme les tailles d'écran en tailles d'onglet (`vw`/`vh` → `cqw`/`cqh`, `@media` de largeur → `@container`) et remplace ses couleurs fixes ; `src/hologram.css` redéfinit ses couleurs et polices et retouche les composants ; `src/styles.css` est le style de l'accueil (`src/TodayHud.tsx`). Polices incluses (fonctionne hors ligne).
- `src/logic.ts` et `scope-css.ts` sont testés par `test/obsidian-plugin.test.ts`. `npm run build:plugin` compile seulement le plugin ; `npm run check` vérifie aussi ses types.
