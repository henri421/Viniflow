# Viniflow

Viniflow est une PWA mobile pour scanner ses étiquettes de vin, constituer un répertoire personnel des bouteilles goûtées, retrouver ses domaines sur une carte et sauvegarder ses données. Une fiche peut aussi être saisie entièrement manuellement.

## Fonctionnalités

- Photo de l’étiquette avec l’appareil photo ou depuis la galerie.
- OCR Mistral en un seul appel, puis extraction locale du nom, de l’année, des cépages, du vigneron, de la région, du pays et du type de vin pour limiter les tokens.
- Sur Android, réception du texte reconnu par Google Lens via le menu Partager, sans clé Mistral.
- Catalogue GitHub de cuvées précises pour compléter le producteur, l’appellation, les cépages, le vignoble, le versant et la position sur la carte.
- Formulaire de vérification avant chaque enregistrement, avec repli manuel si l’OCR est indisponible.
- Historique local avec photo, date de dégustation, recherche insensible aux accents et filtre par type.
- Note de 1 à 5, arômes libres ou suggérés et commentaire de goût multiligne.
- Recherche dans les arômes, les commentaires et les lieux en plus des informations de la bouteille.
- Carte hors ligne avec marqueurs cliquables, zoom et liste des vins cartographiés.
- Coordonnées manuelles ou géolocalisation sur demande, avec mini-carte dans la fiche détaillée.
- Export JSON complet et import par fusion avec validation préalable et écriture atomique.
- Modification et suppression des fiches.
- Fonctionnement hors ligne de l’historique, de la carte et des sauvegardes grâce à IndexedDB et au service worker.
- Installation sur l’écran d’accueil via le manifeste PWA.

Les fiches, les photos, les notes et les coordonnées restent dans le stockage du navigateur. Elles ne sont ni synchronisées ni envoyées à un serveur de sauvegarde. Effacer les données du site dans le navigateur efface également l’historique : pense donc à exporter régulièrement une sauvegarde.

La carte utilise un fond mondial simplifié, complété en Europe par les frontières Natural Earth et des villes repères, le tout intégré à l’application : aucun fond de carte ni service de cartographie externe n’est appelé. La géolocalisation n’est demandée qu’après un appui explicite sur « Utiliser ma position » et sa position n’est transmise à aucun tiers par Viniflow.

Quand le nom d’un vin contient une appellation connue (liste intégrée dans `public/js/label.js`), la fiche propose une position approximative de cette appellation, sans appel à un service externe. Cette position reste modifiable et ne remplace jamais une position saisie.

## Sauvegarder et restaurer

1. Dans **Historique**, choisir **Exporter** pour télécharger `viniflow-AAAA-MM-JJ.json`.
2. Conserver ce fichier sur ton appareil ou dans l’espace de stockage de ton choix.
3. Pour restaurer, choisir **Importer**, sélectionner le JSON puis confirmer le nombre de fiches à ajouter.

L’export et l’import s’effectuent entièrement dans le navigateur. Le fichier contient les fiches, les photos, les notes de goût et les coordonnées : **il n’est pas chiffré et doit être conservé comme une donnée personnelle sensible**.

À l’import, le fichier est limité à 100 Mo et 10 000 fiches. Son format, ses identifiants, ses champs et ses images sont validés avant toute écriture. Les fiches dont l’identifiant existe déjà sont ignorées : l’import par fusion ne modifie ni ne supprime le travail local. Les nouvelles fiches sont ensuite écrites dans une seule transaction IndexedDB.

## Lancer l’application

Prérequis : Python 3.11+ et un navigateur récent. Aucune dépendance Python ou npm n’est nécessaire pour l’application.

```bash
python3 server.py
```

Ouvrir `http://127.0.0.1:8000`. Le serveur fourni écoute volontairement uniquement sur `127.0.0.1`.

Sans configuration supplémentaire, la saisie manuelle, la photo, les notes, la carte, les sauvegardes et l’historique fonctionnent. Pour utiliser l’appareil photo ou la géolocalisation sur un téléphone, l’application doit être servie depuis un contexte sécurisé HTTPS ; `localhost` est accepté pour les tests sur ordinateur.

## Version en ligne (GitHub Pages)

Le workflow `.github/workflows/pages.yml` lance les tests sur les pull requests, puis publie le dossier `public/` à chaque mise à jour de `main`. Dans **Settings → Pages**, la source doit être **GitHub Actions**. L’adresse est `https://henri421.github.io/Viniflow/` et le lien direct du scanner est `https://henri421.github.io/Viniflow/#scanner`.

Cette version est statique. Pour la reconnaissance automatique d’une photo, chaque utilisateur saisit sa propre clé Mistral dans l’écran **Scanner** ; elle est conservée dans le navigateur et n’est envoyée qu’à `api.mistral.ai`. Sans clé, la photo est jointe à la fiche. Sur Android, on peut aussi partager directement le texte reconnu par Google Lens vers Viniflow, sans clé Mistral. Dans tous les cas, on peut coller dans la fiche le texte reconnu par le téléphone (Google Lens, Texte en direct) ; seuls les champs vides sont remplis et le catalogue est consulté. Les fiches restent dans le navigateur, dans un stockage distinct de celui de la version locale (utiliser l’export puis l’import pour les transférer). Toutes les pages de `henri421.github.io` partagent la même origine et peuvent donc techniquement accéder à ce stockage.

## Activer la reconnaissance d’étiquette

L’application utilise un seul appel à `mistral-ocr-latest` pour lire l’image. Le texte est ensuite structuré localement par `public/js/label.js`, puis enrichi par le catalogue, sans appel à `mistral-small-latest` : cela réduit la consommation de tokens. Le serveur local accepte `extraction: "local"`, utilisé par l’app, et conserve l’ancien mode structuré pour compatibilité. La photo envoyée à Mistral sert uniquement à cette reconnaissance. Les notes de goût et les arômes ne sont jamais déduits de l’étiquette.

Dans un terminal Bash, charger la clé sans l’afficher ni l’écrire dans l’historique des commandes :

```bash
read -rsp "Clé API Mistral : " MISTRAL_API_KEY; echo
export MISTRAL_API_KEY
python3 server.py
```

`MISTRAL_OCR_MODEL` permet de changer le modèle OCR. `MISTRAL_EXTRACTION_MODEL` ne concerne que l’ancien mode structuré du serveur, pas le mode économe de l’app.

Sans clé, le endpoint `/api/scan` répond `OCR_NOT_CONFIGURED` et l’interface propose de continuer avec la photo en saisie manuelle. Une étiquette peu lisible peut aussi produire des champs vides ou incorrects : il faut toujours vérifier la fiche avant de l’enregistrer.

## OCR depuis Android sans clé Mistral

1. Dans Chrome, installer Viniflow depuis la version GitHub Pages et ouvrir l’application installée une première fois.
2. Ouvrir Google Lens, photographier l’étiquette et sélectionner le texte reconnu.
3. Choisir **Partager → Viniflow** dans le menu Android.
4. Vérifier la fiche préremplie puis l’enregistrer. Le catalogue complète les champs vides comme pour le scan Mistral.

Le manifeste déclare une cible de partage en `POST`. Le service worker intercepte cette requête, conserve le texte temporairement dans le cache `viniflow-shares`, puis redirige vers la fiche avec un identifiant aléatoire. L’URL ne contient pas le texte ; celui-ci est lu puis supprimé du cache temporaire. Aucune photo n’est envoyée par ce parcours et le texte n’est ajouté à l’historique qu’après validation de la fiche.

Si Viniflow n’apparaît pas dans le menu Partager, vérifier que la PWA est bien installée et à jour, puis l’ouvrir une fois. Le copier-coller dans **Coller le texte de l’étiquette** reste disponible en solution de repli.

## Catalogue de cuvées

`public/data/wines.json` est le référentiel de cuvées versionné sur GitHub. Il contient cinq entrées initiales documentées par une URL `source`, mais il n’est pas exhaustif : il doit être enrichi avec les domaines et les cuvées que tu rencontres. Le fichier est inclus dans le cache de la PWA.

Après l’OCR, lors d’un collage ou d’un partage Android, `public/js/catalog.js` recherche le nom et les alias de chaque cuvée dans les champs structurés et dans le texte reconnu. Le producteur et l’appellation renforcent la correspondance ; une ambiguïté entre plusieurs entrées est ignorée plutôt que devinée. Seuls les champs vides sont complétés : les informations OCR déjà présentes et le millésime ne sont jamais écrasés. Les coordonnées du catalogue sont approximatives et restent modifiables dans le formulaire.

Le catalogue est distinct de l’historique personnel. Les vins que tu valides sont enregistrés dans IndexedDB sur l’appareil, avec leurs photos, notes et millésimes ; le catalogue ne synchronise ni ne modifie ces fiches.

Pour ajouter une cuvée, copie une entrée dans le tableau `wines` et adapte ses champs :

```json
{
  "id": "producteur-cuvee",
  "name": "Nom de la cuvée",
  "aliases": ["Autre nom présent sur l’étiquette"],
  "winemaker": "Producteur ou domaine",
  "appellation": "Appellation",
  "region": "Région viticole",
  "country": "Pays",
  "vineyard": "Vignoble ou lieu-dit",
  "hillside": "Versant, coteau et exposition",
  "grapes": ["Cépage"],
  "wineType": "red",
  "location": { "latitude": 47.0, "longitude": 4.0, "label": "Lieu (position approximative)" },
  "source": "https://example.com/source"
}
```

`id` doit être unique ; `name`, `winemaker` et `appellation` sont obligatoires. `grapes` doit être un tableau, et les autres champs peuvent être omis. `wineType` accepte `red`, `white`, `rose`, `sparkling`, `dessert` ou `other`. Toute source fournie doit utiliser HTTPS. Le catalogue décrit une cuvée commerciale, pas un millésime particulier : l’année est lue sur la bouteille et conservée dans le champ `vintage` de chaque fiche locale.

## Tests

Prérequis supplémentaires pour les tests JavaScript : Node.js 22+.

```bash
npm test
```

La suite couvre la validation des fiches et des coordonnées, les notes et arômes, la recherche, le tri, les statistiques, la reconnaissance en mode économe avec un seul appel OCR, l’enrichissement par le catalogue, le partage Android et la suppression du texte temporaire, la projection et le zoom de la carte, les allers-retours et refus de sauvegardes JSON, les transactions IndexedDB simulées, les erreurs du scanner, l’extraction OCR simulée, les imports de modules, les ressources PWA et les routes HTTP en loopback. Aucun test ne nécessite d’appel réseau à Mistral ou à un service de cartographie.

Commandes de vérification supplémentaires :

```bash
for file in public/js/*.js public/sw.js tests/*.test.js; do node --check "$file" || exit 1; done
python3 -m json.tool public/manifest.webmanifest >/dev/null
python3 -m json.tool public/data/wines.json >/dev/null
```

## Structure

- `public/js/app.js` : navigation, rendu des écrans, export et import.
- `public/js/backup.js` : format JSON versionné, validation et fusion des sauvegardes.
- `public/js/catalog.js` : chargement, validation et reconnaissance des cuvées du catalogue.
- `public/data/wines.json` : référentiel GitHub des cuvées, cépages, terroirs et positions.
- `public/js/db.js` : persistance IndexedDB et transactions groupées.
- `public/js/wine.js` : modèle de fiche versionné, validation, recherche et statistiques.
- `public/js/scanner.js` : optimisation des images et appel au endpoint OCR.
- `public/js/share.js` : lecture validée et suppression des textes partagés temporairement.
- `public/js/geo.js` : projection géographique et calcul du cadrage.
- `public/js/map.js` : fond mondial simplifié et marqueurs SVG hors ligne.
- `server.py` : serveur statique loopback et proxy OCR sans exposition de la clé.
- `public/sw.js` : cache de l’application, réception des partages Android et exclusion explicite des routes `/api/`.
- `tests/` : tests JavaScript et Python sans dépendances externes.

## Modèle de données et évolutions

Les nouvelles fiches utilisent `schemaVersion: 3` avec les champs facultatifs `rating`, `aromas`, `tasteNotes`, `location`, `appellation`, `vineyard` et `hillside`. Les fiches des versions 1 et 2 restent lisibles et passent en version 3 lorsqu’elles sont modifiées ou importées. Les dates de création et de modification sont conservées.

Les sauvegardes utilisent un format enveloppe distinct avec `application: "Viniflow"` et `formatVersion: 1`. Les prochaines évolutions pourront porter sur la synchronisation chiffrée et un fond de carte plus détaillé, tout en préservant le fonctionnement local de l’historique.
