# Viniflow

Viniflow est une PWA mobile pour scanner ses étiquettes de vin, constituer un répertoire personnel des bouteilles goûtées et retrouver ses domaines sur une carte. Une fiche peut aussi être saisie entièrement manuellement.

## Fonctionnalités

- Photo de l’étiquette avec l’appareil photo ou depuis la galerie.
- OCR Mistral et extraction du nom, de l’année, des cépages, du vigneron, de la région, du pays et du type de vin.
- Formulaire de vérification avant chaque enregistrement, avec repli manuel si l’OCR est indisponible.
- Historique local avec photo, date de dégustation, recherche insensible aux accents et filtre par type.
- Note de 1 à 5, arômes libres ou suggérés et commentaire de goût multiligne.
- Recherche dans les arômes, les commentaires et les lieux en plus des informations de la bouteille.
- Carte hors ligne avec marqueurs cliquables, zoom et liste des vins cartographiés.
- Coordonnées manuelles ou géolocalisation sur demande, avec mini-carte dans la fiche détaillée.
- Modification et suppression des fiches.
- Fonctionnement hors ligne de l’historique et de la carte grâce à IndexedDB et au service worker.
- Installation sur l’écran d’accueil via le manifeste PWA.

Les fiches, les photos, les notes et les coordonnées restent dans le stockage du navigateur. Elles ne sont ni synchronisées ni envoyées à un serveur de sauvegarde. Effacer les données du site dans le navigateur efface également l’historique.

La carte utilise un fond mondial simplifié intégré à l’application : aucun fond de carte ni service de cartographie externe n’est appelé. La géolocalisation n’est demandée qu’après un appui explicite sur « Utiliser ma position » et sa position n’est transmise à aucun tiers par Viniflow.

## Lancer l’application

Prérequis : Python 3.11+ et un navigateur récent. Aucune dépendance Python ou npm n’est nécessaire pour l’application.

```bash
python3 server.py
```

Ouvrir `http://127.0.0.1:8000`. Le serveur fourni écoute volontairement uniquement sur `127.0.0.1`.

Sans configuration supplémentaire, la saisie manuelle, la photo, les notes, la carte et l’historique fonctionnent. Pour utiliser l’appareil photo ou la géolocalisation sur un téléphone, l’application doit être servie depuis un contexte sécurisé HTTPS ; `localhost` est accepté pour les tests sur ordinateur.

## Activer la reconnaissance d’étiquette

L’OCR utilise deux appels à l’API Mistral : `mistral-ocr-latest` pour lire l’image, puis `mistral-small-latest` pour structurer les champs. La photo envoyée à Mistral sert uniquement à cette reconnaissance. La clé reste côté serveur et n’est jamais incluse dans le JavaScript du navigateur. Les notes de goût et les arômes ne sont jamais déduits de l’étiquette.

Dans un terminal Bash, charger la clé sans l’afficher ni l’écrire dans l’historique des commandes :

```bash
read -rsp "Clé API Mistral : " MISTRAL_API_KEY; echo
export MISTRAL_API_KEY
python3 server.py
```

Modèles facultatifs à surcharger avec `MISTRAL_OCR_MODEL` et `MISTRAL_EXTRACTION_MODEL`.

Sans clé, le endpoint `/api/scan` répond `OCR_NOT_CONFIGURED` et l’interface propose de continuer avec la photo en saisie manuelle. Une étiquette peu lisible peut aussi produire des champs vides ou incorrects : il faut toujours vérifier la fiche avant de l’enregistrer.

## Tests

Prérequis supplémentaires pour les tests JavaScript : Node.js 22+.

```bash
npm test
```

La suite couvre la validation des fiches et des coordonnées, les notes et arômes, la recherche, le tri, les statistiques, la projection et le zoom de la carte, les erreurs du scanner, l’extraction OCR simulée, les imports, les ressources PWA et les routes HTTP en loopback. Aucun test ne nécessite d’appel réseau à Mistral ou à un service de cartographie.

Commandes de vérification supplémentaires :

```bash
for file in public/js/*.js public/sw.js tests/*.test.js; do node --check "$file" || exit 1; done
python3 -m json.tool public/manifest.webmanifest >/dev/null
```

## Structure

- `public/js/app.js` : navigation et rendu des écrans.
- `public/js/db.js` : persistance IndexedDB.
- `public/js/wine.js` : modèle de fiche versionné, validation, recherche et statistiques.
- `public/js/scanner.js` : optimisation des images et appel au endpoint OCR.
- `public/js/geo.js` : projection géographique et calcul du cadrage.
- `public/js/map.js` : fond mondial simplifié et marqueurs SVG hors ligne.
- `server.py` : serveur statique loopback et proxy OCR sans exposition de la clé.
- `public/sw.js` : cache de l’application, avec exclusion explicite des routes `/api/`.
- `tests/` : tests JavaScript et Python sans dépendances externes.

## Modèle de données et évolutions

Les nouvelles fiches utilisent `schemaVersion: 2` avec les champs facultatifs `rating`, `aromas`, `tasteNotes` et `location`. Les fiches de la version 1 restent lisibles et passent en version 2 lorsqu’elles sont modifiées. Les dates de création et de modification sont conservées.

Les prochaines évolutions pourront porter sur l’export et la sauvegarde des données, la synchronisation chiffrée et un fond de carte plus détaillé, tout en préservant le fonctionnement local de l’historique.
