# Changements

Les versions suivent [SemVer](https://semver.org/lang/fr/) : `Y` pour une nouvelle fonctionnalité, `Z` pour une correction.

## [Non publié]

- Ajouté : **widgets pour l'écran d'accueil de l'iPhone**, un par tuile de l'accueil (heure et agenda, serveurs, école, à faire, projets, finances, favoris, Jarvis), avec l'app gratuite Scriptable (`public/cockpit-widget.js`, à copier depuis **Applis > Appareils**). Ils gardent les dernières données sans réseau. Leur clé, autorisée comme un appareil, lit seulement `/api/widgets/…`.
- Ajouté : sur téléphone, un glissement du doigt passe d'un onglet de la barre à l'autre, et d'une app à l'accueil ou à Jarvis ; la barre devient une capsule de verre, avec une bulle sur l'onglet ouvert.
- Ajouté : le Cockpit sur un serveur de la maison, ouvert depuis le téléphone ou la tablette.
  - `docker/` : image sans aucune dépendance installée, exemple de `compose.yaml`.
  - `server.deviceAccess` : seuls les appareils autorisés un par un ouvrent le Cockpit. Un nouvel appareil affiche un code, confirmé dans **Applis > Appareils** ou dans un terminal (`node server/devices-cli.ts allow <code>`). Un appareil retiré est refusé aussitôt.
  - Icône et mode plein écran pour l'écran d'accueil d'un téléphone.
  - Quand le serveur n'est pas sur l'ordinateur utilisé (`desktop.enabled` à `false`), les liens vers les notes sont ouverts par l'appareil lui-même.
- Ajouté : app **Finances**, qui lit le plan de budget du vault (section `finances`, facultative).
  - Argent prévu pour vivre, année en un coup d'œil, factures à cocher, répartition du mois, remboursements, épargne.
  - Bilan du mois : trois montants déjà remplis avec le plan, l'écart est calculé et écrit dans la note du budget.
  - Accueil : une carte à retourner. Les montants ne sont demandés qu'à ce moment, et la carte se referme seule après 8 secondes.
- Ajouté : app **Favoris**, dans une note du vault (`vault.favoritesFile`, créée au premier ajout) qui reste modifiable à la main.
  - Un seul champ pour chercher ou coller une adresse à ajouter ; nom proposé d'après l'adresse ; groupes ; ordre avec les flèches ou en glissant ; suppression annulable.
  - Les favoris marqués d'une étoile sont sur l'accueil. `Ctrl K` les trouve aussi, avant les notes.
  - Seules les adresses `http` et `https` sont acceptées. Les initiales sont dessinées sur place : aucun site n'est contacté pour une icône.

- Modifié : **la nouvelle interface remplace l'ancienne**, à l'adresse principale. `/v2` y mène, et les anciennes adresses (`#today/calendar`, `#school/stats`…) ouvrent la page équivalente. L'ancienne interface reste dans le plugin Obsidian.
- Corrigé : même en-tête (date, menu, recherche, heure) sur l'accueil, Organiser et Applis : le menu ne se décale plus.

- Ajouté (refonte v2, étape 3) : **parler à Jarvis**.
  - PC : clic sur l'anneau (un silence envoie la question) ou barre d'espace maintenue ; Échap annule ou l'interrompt. Téléphone : écran vocal complet.
  - Une question posée à voix haute reçoit une réponse à voix haute, une question écrite une réponse silencieuse. L'anneau montre les ondes de la voix entendue.
  - La reconnaissance et la voix tournent chez Jarvis, à la maison. Le micro est coupé dès la fin de la phrase.

- Ajouté (refonte v2, étape 3) : **conversation avec Jarvis**, la même que sur ses autres interfaces.
  - Origine et heure de chaque message, activité en direct, demandes d'accord (Autoriser, Refuser), carte des rendez-vous qu'il ajoute, demandes rapides, nouvelle conversation après confirmation.
  - Barre de l'accueil : chercher dans les notes ou demander à Jarvis (Ctrl Entrée). La tuile Jarvis montre sa dernière réponse, ou qu'il attend un accord.
  - Ses réponses sont mises en forme sans jamais passer par du HTML brut.
- Sécurité : le Cockpit ne répond plus qu'aux noms connus (`localhost`, `127.0.0.1` et `server.allowedOrigins`), pour qu'un site web ne puisse pas lire ses données en détournant un nom de domaine.

- Ajouté (refonte v2, étape 3) : app **Serveurs** et bandeau d'alerte.
  - État de chaque machine (batterie, température, mémoire, disque), services, sauvegardes et historique des alertes, donnés par Jarvis. Sans réponse de Jarvis, le dernier état connu reste affiché, marqué comme tel.
  - Redémarrer un service ou lancer la sauvegarde, après confirmation. Seules les actions listées dans la configuration passent, et Jarvis a sa propre liste.
  - Accueil : tuile Serveurs remplie, et bandeau rouge seulement quand quelque chose est vraiment arrêté.
  - Nouveaux réglages `jarvis` et `servers`, désactivés par défaut. Le jeton de Jarvis ne quitte pas le serveur.

- Corrigé (v2) : les cases entièrement cliquables s'éclairent au survol ; dans Projets, le détail de chaque jour d'activité s'affiche de nouveau.

- Modifié (v2) : les liens vers les notes Obsidian sont centrés sous leur case (agenda, notes d'examen).

- Modifié (v2) : École, Notes : les branches qui continuent (maths, anglais) sont suivies sous la courbe des semestres, « À retenir » garde l'essentiel.

- Modifié (v2) : dans École, Notes, un lien ouvre la note des examens dans Obsidian, sous « Ce qu'il te faut au TPI ».

- Corrigé (v2) : la main apparaît aussi sur les cases à cocher, pas seulement autour.

- Modifié (v2) : dans une app, le bouton retour ramène aux Applis au lieu de l'accueil.

- Corrigé (v2) : dans l'agenda, le calendrier garde la même taille quel que soit le nombre de rendez-vous du jour choisi.

- Ajouté (refonte v2, étape 2) : **À faire, École, Projets et Notes** dans la nouvelle interface (`/v2`). Toutes les fonctions actuelles y sont.
  - À faire : une liste par urgence, « Annuler » après avoir coché, tâches faites en bas avec « Remettre ».
  - École : Semaine, Modules (séquences et refcard sur chaque carte, autres modules par année), Notes (note CFC, note nécessaire au TPI, semestres) et Drive. S'ouvre sur la semaine quand il y a des cours, sur les notes sinon.
  - Projets : le plus actif en grand, une fiche par projet (dossiers, état Git, liens), archivés, dossiers de code, activité sur 90 jours.
  - Notes : journal par jour, notes récentes, dossiers perso.
- Ajouté : le journal lit aussi des **encadrés** (`> [!type] Titre`) comme des entrées : réglage `journal.calloutTypes`, vide par défaut.

- Ajouté (refonte v2, étape 1) : **nouvelle interface en tuiles à l'adresse `/v2`**, thème « Monarque », pour téléphone et PC. L'interface actuelle (`/`) et le plugin Obsidian ne changent pas.
  - Accueil : l'agenda en tuile principale (prochain rendez-vous ou examen), puis À faire, École (prochain cours, ou note CFC provisoire quand il n'y en a pas) et Projets. Les tuiles des étapes suivantes ont déjà leur place.
  - Organiser : déplacer (flèches ou glisser), élargir, cacher ; une disposition pour le téléphone et une pour le PC, gardées par le serveur (module `home`, `GET` / `POST /api/home/layout`).
  - Agenda : toutes les fonctions du calendrier actuel, plus l'ajout en une phrase (« dentiste mardi à 14 h »).
  - « Annuler » pendant quelques secondes à la place d'une confirmation.
  - Applis : tout le Cockpit au même endroit, les parties pas encore refaites s'ouvrent dans l'interface actuelle.
  - Nouveau réglage facultatif `agenda.reminders` (texte affiché dans l'agenda).

- Changé (plateforme v2, étape 2.2) : l'**agenda devient le premier module** (`server/modules/agenda/`) : rendez-vous, examens et calendrier. Les routes `POST /api/agenda`, `/api/agenda/update` et `/api/agenda/remove` ne changent pas ; le calendrier passe de `/api/calendar` à `/api/agenda/calendar`. Identifiants des événements inchangés (synchro Google). Aucun changement visible.

- Ajouté (plateforme v2, étape 2.1) : **contrat des modules et registre**. Un module déclare un manifeste et ses routes sous `/api/<id>/` ; le cœur vérifie l'origine et la taille des requêtes pour tous. Nouvelle section `modules` dans `cockpit.config.json` (un module est actif sauf `"enabled": false`) et route `GET /api/modules`. Aucun changement visible : les fonctions actuelles passent dans des modules dans les versions suivantes, en commençant par l'agenda.

- Ajouté : la surcouche Caelestia (`extras/caelestia/caelestia-overlay.py`) accepte des **extensions** d'autres projets, déposées dans `~/.config/caelestia-overlay.d/` (manifeste `overlay.json` + dossier `shell/`) : fichiers ajoutés, insertions, remplacements.
  - Une extension invalide, ou dont un point d'insertion a disparu, est écartée seule avec une notification. Le widget du Cockpit continue de marcher.
  - `check` reconstruit aussi quand une extension apparaît, change ou disparaît.
  - Nouvelle commande `extensions`, qui les liste.
  - Tests Python lancés par `npm run check`.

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
