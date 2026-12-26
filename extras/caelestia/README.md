# Widget Cockpit pour la barre Caelestia

Facultatif. Ajoute à la barre de [Caelestia](https://github.com/caelestia-dots/shell) une pastille du Cockpit : prochain rendez-vous (jour et heure, ou heure de fin s'il a commencé), nombre de tâches, icône rouge si un serveur est en panne, pastille rouge « Test » la veille et le jour d'un examen. Les couleurs sont celles de la barre. Au survol, une bulle montre les prochains rendez-vous, les premières tâches et l'état des serveurs ; un clic ouvre le Cockpit.

## Installer

```bash
python3 extras/caelestia/caelestia-overlay.py install            # Cockpit sur http://127.0.0.1:4321
python3 extras/caelestia/caelestia-overlay.py install --url URL  # autre adresse
python3 extras/caelestia/caelestia-overlay.py install --open-command "mon-script"  # commande lancée au clic (ex. passer sur un onglet déjà ouvert)
```

Le script :

1. construit une **surcouche** du shell dans `~/.config/quickshell/caelestia` (Quickshell la charge avant le shell du paquet, `/etc/xdg/quickshell/caelestia`) : des **liens** vers tous les fichiers du paquet, sauf `modules/bar/Bar.qml` et `modules/bar/popouts/Content.qml` (copiés avec quelques lignes en plus) et les trois fichiers de `shell/` ajoutés ;
2. ajoute l'entrée `cockpit` après `workspaces` dans `~/.config/caelestia/shell.json` (sauvegarde `shell.json.bak-cockpit`) ;
3. installe `cockpit-caelestia.path` (systemd utilisateur) : après chaque opération de pacman, `check` reconstruit la surcouche si `caelestia-shell` a changé ;
4. redémarre le shell (une seule instance, lancée par Hyprland) et lit son journal.

## Sécurité

- **Jamais pendant que la session est verrouillée** : l'écran de verrouillage fait partie du shell ; le redémarrage est alors reporté.
- Un dossier `~/.config/quickshell/caelestia` qui n'a pas été créé par ce script (pas de fichier `.cockpit-overlay.json`) n'est jamais touché.
- Si un point d'insertion a disparu après une mise à jour de Caelestia, ou si le shell redémarré signale une erreur, la surcouche est retirée et le shell d'origine relancé, avec une notification.
- Sans la surcouche, l'entrée `cockpit` restée dans `shell.json` est simplement ignorée.

## Extensions d'autres projets

La surcouche peut aussi porter les fichiers d'autres projets, par exemple l'onglet Jarvis du tableau de bord. Une extension est un dossier, ou un lien vers un dossier, placé dans `~/.config/caelestia-overlay.d/`. Il contient :

- `overlay.json`, le manifeste :

  ```json
  {
    "name": "jarvis",
    "label": "Jarvis",
    "added": ["services/JarvisData.qml"],
    "patches": {
      "modules/drawers/ContentWindow.qml": [{ "anchor": "texte présent une seule fois", "insert": "texte inséré juste avant" }]
    },
    "replacements": { "@JARVIS_PORT@": "4322" },
    "logPatterns": ["Jarvis"]
  }
  ```

- `shell/`, les fichiers ajoutés, avec les mêmes chemins que dans le shell.

```bash
ln -s ~/chemin/du/projet/extras/caelestia ~/.config/caelestia-overlay.d/jarvis
python3 extras/caelestia/caelestia-overlay.py check        # reconstruit la surcouche avec l'extension
python3 extras/caelestia/caelestia-overlay.py extensions   # liste les extensions et leur état
```

Une extension est **écartée seule**, avec une notification, dans ces cas :

- son nom est invalide ;
- un chemin sort du shell ;
- un fichier ajouté manque ;
- un fichier masquerait un fichier de Caelestia ou serait déjà ajouté par une autre extension ;
- un point d'insertion est absent ou présent plusieurs fois.

Le widget du Cockpit et les autres extensions restent actifs. Les lignes d'erreur du journal du shell qui contiennent un de ses `logPatterns` comptent dans la vérification après le redémarrage.

## Retirer

```bash
python3 extras/caelestia/caelestia-overlay.py remove
```

Retire la surcouche, l'entrée de `shell.json` et les unités systemd, puis relance le shell d'origine.

## Données

La pastille lit `GET /api/widget` toutes les minutes : prochains rendez-vous (`events`), examen dans les 7 jours (`exam`), tâches (`tasks`) et état des serveurs (`servers`, vide si Jarvis n'est pas configuré).
