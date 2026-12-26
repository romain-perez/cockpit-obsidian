# Changements

Les versions suivent [SemVer](https://semver.org/lang/fr/) : `Y` pour une nouvelle fonctionnalité, `Z` pour une correction.

## [2.0.0] - 2026-12-26

Refonte complète : nouvelle interface en tuiles, Cockpit utilisable depuis le téléphone, conversation avec l'assistant Jarvis.

### À savoir avant la mise à jour

- L'interface de la 1.5 (espaces, carrousel, dock) et le style « Hologramme » du plugin n'existent plus. Les anciennes adresses (`#today/calendar`, `#school/stats`…) ouvrent la page équivalente.
- Le calendrier passe de `/api/calendar` à `/api/agenda/calendar`. Les identifiants des événements ne changent pas : aucun doublon sur Google Agenda.
- Le Cockpit ne répond plus qu'aux noms connus : `localhost`, `127.0.0.1` et `server.allowedOrigins`.
- Le plugin Obsidian demande le projet cloné et Node.js 24 ou plus sur l'ordinateur.
- Le widget Caelestia ne montre plus les cours, seulement un test proche.

### Interface

- **Tuiles** à organiser, une disposition pour le téléphone et une pour le PC, thème « Monarque ». Bandeau rouge seulement quand un serveur est vraiment arrêté.
- **Agenda** : ajout en une phrase (« dentiste mardi à 14 h »), rappels affichés pour information (`agenda.reminders`).
- **À faire, École, Projets, Notes** refaits, avec toutes leurs fonctions. « Annuler » pendant quelques secondes à la place d'une confirmation. École : évolution des branches qui continuent d'un semestre à l'autre.
- **Favoris** : des liens dans une note du vault, par groupe, avec une étoile pour l'accueil. `Ctrl K` les trouve avant les notes. Aucun site n'est contacté pour une icône.
- **Finances** (facultatif) : lit le plan de budget du vault, coche les factures, calcule le bilan du mois. Sur l'accueil, les montants ne sont demandés qu'en retournant la carte, qui se referme après 8 secondes.
- **Serveurs** (avec Jarvis) : état des machines, services, sauvegardes, alertes. Redémarrages listés dans la configuration, après confirmation.
- **Jarvis** (facultatif) : la même conversation que sur ses autres interfaces, à l'écrit ou à la voix, avec ses demandes d'accord. La reconnaissance de la voix se fait à la maison.
- Sur téléphone, un glissement du doigt passe d'un onglet à l'autre.

### Sur un serveur de la maison

- `docker/` : image sans aucune dépendance installée et exemple de `compose.yaml`.
- `server.deviceAccess` : chaque appareil est autorisé avec un code, et peut être retiré.
- Icône et plein écran pour l'écran d'accueil d'un téléphone.
- **Widgets iPhone** avec l'app gratuite Scriptable, un par tuile. Leur clé lit seulement les données des widgets, et les dernières restent visibles sans réseau.

### Plugin Obsidian et barre Caelestia

- Le plugin affiche la nouvelle interface. Il **trouve le projet** sur l'ordinateur, démarre le serveur s'il ne tourne pas, et dit ce qui manque sinon. Sans fichier de configuration, il demande les dossiers à ne jamais lire.
- `Ctrl K` ouvre la recherche du Cockpit dans son onglet, un clic sur une note l'ouvre dans Obsidian.
- Le widget Caelestia montre le prochain rendez-vous, les tâches et l'état des serveurs (`GET /api/widget`).
- La surcouche Caelestia accepte des **extensions** d'autres projets dans `~/.config/caelestia-overlay.d/`. Une extension invalide est écartée seule, avec une notification. Nouvelle commande `extensions`.

### Sous le capot

- Chaque partie nouvelle est un **module** : un manifeste, ses routes sous `/api/<id>/`, l'origine et la taille des requêtes vérifiées pour tous. `modules` dans la configuration en coupe un, `GET /api/modules` les liste.
- Variables d'environnement `COCKPIT_VAULT` (suffit sans fichier de configuration) et `COCKPIT_EXCLUDED`.
- Le journal lit aussi des encadrés (`journal.calloutTypes`).
- Tests lancés aussi sous Windows, et tests Python de la surcouche.

## [1.5.0] - 2026-11-30

- Ajouté : plugin Obsidian facultatif (`extras/obsidian-plugin`) : **tout le Cockpit dans un onglet Obsidian**, style « Hologramme » (mêmes espaces, vues et recherche ; accueil d'« Aujourd'hui » avec le cours en cours et son anneau de progression), notes ouvertes dans Obsidian avec aperçu, vue mémorisée par l'onglet, icône, commande et réglages. L'interface web passe par un hôte (`src/host.ts`) qui ne change rien à son comportement dans le navigateur. Compilé par `npm run build`.
- Corrigé : Perso → Dossiers : les titres de notes trop longs sont coupés au lieu d'élargir la carte (dates et nombre de notes de nouveau visibles).

## [1.4.0] - 2026-11-26

- Ajouté : rendez-vous sur plusieurs jours : case « Plusieurs jours » et champ « Jusqu'au » dans le calendrier, affichage sur chaque jour de la période (« du 21 au 27 décembre »), dernier jour écrit dans la colonne « Fin » de l'agenda (les lignes existantes ne changent pas), synchro Google dans les deux sens. Les examens restent sur un seul jour.
- Modifié : « À faire » : le titre des tâches masquées n'affiche plus « (elles reviennent si elles changent) ».

## [1.3.1] - 2026-11-20

- Corrigé : après un démarrage du PC, les boutons qui ouvrent une note dans Obsidian ou un dossier dans l'éditeur ne faisaient rien (le service démarrait avant Hyprland) ; le Cockpit trouve maintenant l'instance de Hyprland en cours à chaque clic.

## [1.3.0] - 2026-11-18

- Ajouté : « À faire » : bouton « Fait » qui masque une tâche jusqu'à ce qu'elle change (fichier d'état `server.stateFolder`), « Cocher » qui coche un test passé dans la note du module, liste des tâches masquées avec « Remettre ».
- Ajouté : widget facultatif pour la barre Caelestia (`extras/caelestia`) : pastille du cours en cours ou du prochain cours, salle, « Test » la veille et le jour d'un examen, bulle de détails ; un clic ouvre le Cockpit ou lance une commande choisie (`--open-command`) ; surcouche du shell reconstruite automatiquement après une mise à jour, retour au shell d'origine en cas d'erreur, jamais de redémarrage quand la session est verrouillée ; route `GET /api/widget`.

## [1.2.0] - 2026-11-18

- Ajouté : dock avec le nom de la vue dans une bulle au survol (au lieu de l'infobulle du navigateur), icônes qui grossissent autour de la souris, une couleur pastel par rôle d'icône (la même dans tous les espaces), point sous la vue active.
- Ajouté : bouton « Modifier » dans le calendrier pour les rendez-vous et examens de l'agenda (route `POST /api/agenda/update`) ; un événement créé sur le téléphone et modifié dans le Cockpit est ensuite géré par le Cockpit (l'original est retiré de Google à la synchro suivante).
- Ajouté : onglets Activité et Activité git en tableau de bord : chiffres clés (notes, commits, jours actifs, série en cours, jour le plus actif), grilles agrandies, projets les plus actifs, derniers commits.
- Ajouté : « Autres dossiers de code » classés par groupe (un par dossier racine, nom réglable avec `projects.codeRoots[].group`).
- Corrigé : la liste des résultats de la recherche défile (molette et flèches ↑ ↓) au lieu de déborder.

## [1.1.0] - 2026-11-18

- Ajouté : bouton « Ouvrir dans Google Drive » dans la vue Drive, vers l'adresse de la nouvelle option `drive.webUrl` (facultative).
- Ajouté : **note CFC provisoire** dans la vue Stats (calcul de l'ordonnance : domaines, arrondis, notes éliminatoires, dispense de culture générale) et note nécessaire au TPI pour 4, 5 et 5,5 ; nouvelle section de configuration `school.cfc`.
- Ajouté : la vue Stats affiche les barres de **tous les semestres notés** (le plus récent en haut) ; un clic sur une tuile de semestre y fait défiler et les faits suivent ce semestre.
- Corrigé : note CFC, chaque note de module et chaque note semestrielle de maths + anglais est arrondie à la demi-note avant les moyennes, comme sur les bulletins et ISA.

## [1.0.1] - 2026-11-18

- Vérification automatique des pull requests (GitHub Actions : types, Prettier, tests, build sur Node 24 et 26).
- `CONTRIBUTING.md`, modèle de pull request, `CHANGELOG.md`.
- Corrigé : le bouton « KB » d'une carte de projet pouvait ouvrir une autre note qui avait le même titre affiché ; le lien est maintenant résolu comme dans Obsidian (nom de fichier, puis chemin, puis titre).

## [1.0.0] - 2026-11-18

Première version publique.

- Espaces Aujourd'hui, École, Projets et Perso, recherche dans tout le vault.
- Calendrier avec agenda dans le vault, notes d'examen, activité, journal.
- Synchro Google Agenda facultative, script de partage facultatif, intégration Hyprland facultative.
- Configuration `cockpit.config.json` validée au démarrage, écritures ACID, tests `node --test`.
