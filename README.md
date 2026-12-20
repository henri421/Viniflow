# Viniflow

Viniflow est une PWA mobile pour scanner ses étiquettes de vin et constituer un répertoire personnel des bouteilles goûtées. Une fiche peut aussi être saisie entièrement manuellement.

## Fonctionnalités

- Photo de l’étiquette avec l’appareil photo ou depuis la galerie.
- OCR Mistral et extraction du nom, de l’année, des cépages, du vigneron, de la région, du pays et du type de vin.
- Formulaire de vérification avant chaque enregistrement, avec repli manuel si l’OCR est indisponible.
- Historique local avec photo, date de dégustation, recherche insensible aux accents et filtre par type.
- Fiche détaillée, modification et suppression.
- Fonctionnement hors ligne de l’historique grâce à IndexedDB et au service worker.
- Installation sur l’écran d’accueil via le manifeste PWA.

Les fiches et les photos restent dans le stockage du navigateur. Elles ne sont ni synchronisées ni envoyées à un serveur de sauvegarde. Effacer les données du site dans le navigateur efface également l’historique.

## Lancer l’application

Prérequis : Python 3.11+ et un navigateur récent. Aucune dépendance Python ou npm n’est nécessaire pour l’application.

```bash
python3 server.py
```

Ouvrir `http://127.0.0.1:8000`. Le serveur fourni écoute volontairement uniquement sur `127.0.0.1`.

Sans configuration supplémentaire, la saisie manuelle, la photo et l’historique fonctionnent. Pour utiliser l’appareil photo sur un téléphone, l’application doit être servie depuis un contexte sécurisé HTTPS ; `localhost` est accepté pour les tests sur ordinateur.

## Activer la reconnaissance d’étiquette

L’OCR utilise deux appels à l’API Mistral : `mistral-ocr-latest` pour lire l’image, puis `mistral-small-latest` pour structurer les champs. La photo envoyée à Mistral sert uniquement à cette reconnaissance. La clé reste côté serveur et n’est jamais incluse dans le JavaScript du navigateur.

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

La suite couvre la validation des fiches, la recherche, le tri, les statistiques, les erreurs du scanner, l’extraction OCR simulée, les ressources PWA et les routes HTTP en loopback. Aucun test ne nécessite d’appel réseau à Mistral.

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
- `server.py` : serveur statique loopback et proxy OCR sans exposition de la clé.
- `public/sw.js` : cache de l’application, avec exclusion explicite des routes `/api/`.
- `tests/` : tests JavaScript et Python sans dépendances externes.

## Évolutions prévues

La version suivante pourra ajouter une carte des domaines, les coordonnées des producteurs, une note de goût et une liste d’arômes. Le champ `schemaVersion` et les dates de création/modification sont déjà présents sur chaque fiche pour faire évoluer le modèle sans confondre ces futures données avec l’identité de la bouteille.
