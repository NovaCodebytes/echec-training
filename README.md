# Échec & Conseil

Petit coach d’échecs en français, jouable dans un navigateur.

## Démarrer

Depuis ce dossier, lance `npm start`, puis ouvre <http://127.0.0.1:4173>.

Le jeu et Stockfish 19 Lite monocœur sont inclus dans le dossier, sans connexion Internet nécessaire. Le moteur (environ 2 Mo) est servi localement et mis en cache par le navigateur. Cette version est très forte tout en démarrant rapidement. La voix utilise la synthèse vocale du navigateur.

Le niveau démarre à 1500 Elo et évolue au fil des coups de 400 à 3190 Elo. Le menu « Mode de difficulté » permet aussi de choisir un Elo fixe entre 400 et 3190 ; ce choix reste appliqué pendant la partie. De 1320 à 3190, l’Elo natif Stockfish est calibré approximativement sur CCRL Blitz. Sous 1320, le bot combine Stockfish niveau faible et des coups légaux plus aléatoires ; ces niveaux sont indicatifs. Le calibrage CCRL est une référence de moteurs, pas un classement FIDE de joueurs.

À la fin d’une partie, le coach analyse les coups et résume les positions importantes à revoir avec des suggestions de coups.
Le bilan fournit aussi une estimation indicative de l’Elo du joueur, avec une fourchette, si au moins quatre coups ont pu être analysés. Cette estimation n’est pas un classement officiel.

Pour afficher un bilan de démonstration sans jouer une partie complète, ouvre <http://127.0.0.1:4173/?demo=review>.

## Publier sur GitHub Pages

Le site est compatible avec l’adresse de projet `https://novacodebytes.github.io/echec-training/`. Les fichiers HTML, CSS, JavaScript et le moteur utilisent des chemins relatifs pour fonctionner sous `/echec-training/`.

Pour le publier, dépose le contenu de cette archive à la racine du dépôt GitHub `echec-training`, en conservant le dossier `public/` et le fichier `.nojekyll`. Dans les réglages du dépôt, ouvre **Pages**, sélectionne le déploiement depuis la branche `main` et le dossier `/ (root)`, puis enregistre. GitHub Pages publiera le site à l’adresse ci-dessus.

Le mode démonstration du bilan est accessible sur `https://novacodebytes.github.io/echec-training/?demo=review`. Le démarrage local avec `npm start` reste disponible.
