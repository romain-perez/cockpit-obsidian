# Plugin Obsidian « Cockpit »

Le tableau de bord du Cockpit dans un **onglet Obsidian**, en style « Hologramme » : cours en cours avec l'anneau de progression, cours suivant, semaine, examens, « À faire » et note CFC provisoire. Un clic sur un module ou une tâche ouvre la note dans Obsidian (nouvel onglet ; avec Ctrl, à côté), et Ctrl + survol en montre l'aperçu.

Le plugin **affiche** seulement : les données viennent du serveur du Cockpit (`npm start` ou le service `cockpit`), qui garde la synchro Google, l'état git des projets et le Drive. Il fonctionne sur ordinateur uniquement.

## Installation

```bash
npm run build                       # compile aussi le plugin dans extras/obsidian-plugin/dist/
ln -s "$PWD/extras/obsidian-plugin/dist" ~/vault/.obsidian/plugins/cockpit   # adapter le chemin du coffre
```

Puis dans Obsidian : **Réglages → Plugins communautaires → recharger la liste → activer « Cockpit »**. Avec un lien, chaque `npm run build` met le plugin à jour (désactiver puis réactiver le plugin, ou redémarrer Obsidian, pour charger la nouvelle version).

## Utilisation

- Icône de jauge dans la barre de gauche, ou commande **« Cockpit : Ouvrir le Cockpit »** (un raccourci peut lui être donné dans Réglages → Raccourcis).
- Réglages du plugin : **adresse du serveur** (par défaut `http://127.0.0.1:4321`) et **ouverture au démarrage**.
- Les données se rafraîchissent chaque minute, ou avec « Actualiser ». « Version web » ouvre l'interface complète dans le navigateur.

## Développement

- `src/logic.ts` : fonctions pures (testées par `test/obsidian-plugin.test.ts`).
- `src/Hud.tsx` : l'écran, en React, sans dépendance à Obsidian (données et actions en paramètres).
- `src/view.tsx` : l'onglet Obsidian (`ItemView`), lecture des données avec `requestUrl`, ouverture et aperçu des notes.
- `src/main.ts` : le plugin (icône, commande, réglages).
- `src/styles.css` : style limité à l'onglet (`.cockpit-view`), polices incluses (fonctionne hors ligne).
- `npm run build:plugin` compile seulement le plugin ; `npm run check` vérifie aussi ses types.
