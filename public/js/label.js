import { normalizeGrapes, normalizeSearch } from "./wine.js";

// Répartit dans les champs d’une fiche le texte d’une étiquette reconnu par le téléphone.
// Seules les informations présentes dans le texte, ou liées sans ambiguïté à une appellation
// (région et pays), sont proposées. Le cépage et la couleur ne sont jamais devinés.

const APPELLATIONS = {
  "Bourgogne|France": "Aloxe-Corton,Auxey-Duresses,Beaune,Bouzeron,Chablis,Chambolle-Musigny,Chassagne-Montrachet,Chorey-lès-Beaune,Corton,Fixin,Gevrey-Chambertin,Givry,Irancy,Ladoix,Mâcon,Maranges,Marsannay,Mercurey,Meursault,Montagny,Monthélie,Morey-Saint-Denis,Nuits-Saint-Georges,Pernand-Vergelesses,Pommard,Pouilly-Fuissé,Puligny-Montrachet,Rully,Saint-Aubin,Saint-Romain,Saint-Véran,Santenay,Savigny-lès-Beaune,Viré-Clessé,Volnay,Vosne-Romanée,Vougeot",
  "Bordeaux|France": "Fronsac,Graves,Haut-Médoc,Margaux,Médoc,Moulis,Pauillac,Pessac-Léognan,Pomerol,Saint-Émilion,Saint-Estèphe,Saint-Julien,Sauternes",
  "Vallée du Rhône|France": "Châteauneuf-du-Pape,Condrieu,Cornas,Côte-Rôtie,Côtes du Rhône,Crozes-Hermitage,Gigondas,Hermitage,Lirac,Saint-Joseph,Tavel,Vacqueyras",
  "Vallée de la Loire|France": "Anjou,Bourgueil,Chinon,Menetou-Salon,Muscadet,Pouilly-Fumé,Quincy,Sancerre,Saumur,Savennières,Vouvray",
  "Beaujolais|France": "Brouilly,Chénas,Chiroubles,Côte de Brouilly,Fleurie,Juliénas,Morgon,Moulin-à-Vent,Régnié,Saint-Amour",
  "Sud-Ouest|France": "Cahors,Jurançon,Madiran,Monbazillac",
  "Languedoc|France": "Corbières,Faugères,Fitou,Minervois,Pic Saint-Loup,Saint-Chinian",
  "Provence|France": "Bandol,Cassis,Côtes de Provence",
  "Moselle luxembourgeoise|Luxembourg": "Moselle Luxembourgeoise",
  "Piémont|Italie": "Barolo,Barbaresco",
  "Toscane|Italie": "Chianti,Brunello di Montalcino",
  "Rioja|Espagne": "Rioja"
};
// Positions approximatives (latitude, longitude) du centre de chaque appellation.
const COORDINATES = {
  "Aloxe-Corton": [47.07, 4.86],
  "Auxey-Duresses": [46.99, 4.76],
  "Beaune": [47.02, 4.84],
  "Bouzeron": [46.90, 4.73],
  "Chablis": [47.81, 3.80],
  "Chambolle-Musigny": [47.19, 4.95],
  "Chassagne-Montrachet": [46.94, 4.73],
  "Chorey-lès-Beaune": [47.05, 4.86],
  "Corton": [47.07, 4.86],
  "Fixin": [47.25, 4.98],
  "Gevrey-Chambertin": [47.23, 4.97],
  "Givry": [46.78, 4.74],
  "Irancy": [47.71, 3.68],
  "Ladoix": [47.07, 4.89],
  "Mâcon": [46.31, 4.83],
  "Maranges": [46.91, 4.65],
  "Marsannay": [47.27, 4.99],
  "Mercurey": [46.83, 4.72],
  "Meursault": [46.98, 4.77],
  "Montagny": [46.76, 4.66],
  "Monthélie": [47.00, 4.77],
  "Morey-Saint-Denis": [47.20, 4.96],
  "Nuits-Saint-Georges": [47.14, 4.95],
  "Pernand-Vergelesses": [47.08, 4.85],
  "Pommard": [47.01, 4.80],
  "Pouilly-Fuissé": [46.28, 4.74],
  "Puligny-Montrachet": [46.95, 4.75],
  "Rully": [46.87, 4.75],
  "Saint-Aubin": [46.95, 4.71],
  "Saint-Romain": [46.99, 4.71],
  "Saint-Véran": [46.28, 4.73],
  "Santenay": [46.91, 4.69],
  "Savigny-lès-Beaune": [47.06, 4.82],
  "Viré-Clessé": [46.45, 4.85],
  "Volnay": [47.00, 4.78],
  "Vosne-Romanée": [47.16, 4.95],
  "Vougeot": [47.17, 4.96],
  "Fronsac": [44.92, -0.27],
  "Graves": [44.55, -0.33],
  "Haut-Médoc": [45.11, -0.75],
  "Margaux": [45.04, -0.68],
  "Médoc": [45.30, -0.94],
  "Moulis": [45.06, -0.77],
  "Pauillac": [45.20, -0.75],
  "Pessac-Léognan": [44.75, -0.60],
  "Pomerol": [44.93, -0.20],
  "Saint-Émilion": [44.89, -0.16],
  "Saint-Estèphe": [45.26, -0.77],
  "Saint-Julien": [45.16, -0.74],
  "Sauternes": [44.53, -0.34],
  "Châteauneuf-du-Pape": [44.06, 4.83],
  "Condrieu": [45.46, 4.77],
  "Cornas": [44.96, 4.85],
  "Côte-Rôtie": [45.49, 4.81],
  "Côtes du Rhône": [44.20, 4.80],
  "Crozes-Hermitage": [45.10, 4.85],
  "Gigondas": [44.16, 5.01],
  "Hermitage": [45.07, 4.84],
  "Lirac": [44.03, 4.69],
  "Saint-Joseph": [45.17, 4.81],
  "Tavel": [44.01, 4.70],
  "Vacqueyras": [44.14, 4.98],
  "Anjou": [47.35, -0.55],
  "Bourgueil": [47.28, 0.17],
  "Chinon": [47.17, 0.24],
  "Menetou-Salon": [47.23, 2.49],
  "Muscadet": [47.10, -1.28],
  "Pouilly-Fumé": [47.28, 2.96],
  "Quincy": [47.13, 2.16],
  "Sancerre": [47.33, 2.84],
  "Saumur": [47.26, -0.08],
  "Savennières": [47.38, -0.66],
  "Vouvray": [47.41, 0.80],
  "Brouilly": [46.11, 4.66],
  "Chénas": [46.22, 4.72],
  "Chiroubles": [46.19, 4.66],
  "Côte de Brouilly": [46.11, 4.64],
  "Fleurie": [46.19, 4.70],
  "Juliénas": [46.24, 4.71],
  "Morgon": [46.16, 4.68],
  "Moulin-à-Vent": [46.20, 4.73],
  "Régnié": [46.16, 4.65],
  "Saint-Amour": [46.25, 4.75],
  "Cahors": [44.45, 1.44],
  "Jurançon": [43.29, -0.39],
  "Madiran": [43.55, -0.06],
  "Monbazillac": [44.80, 0.49],
  "Corbières": [43.10, 2.70],
  "Faugères": [43.57, 3.19],
  "Fitou": [42.89, 2.98],
  "Minervois": [43.32, 2.70],
  "Pic Saint-Loup": [43.78, 3.80],
  "Saint-Chinian": [43.42, 2.95],
  "Bandol": [43.14, 5.75],
  "Cassis": [43.22, 5.54],
  "Côtes de Provence": [43.45, 6.30],
  "Moselle Luxembourgeoise": [49.60, 6.38],
  "Barolo": [44.61, 7.94],
  "Barbaresco": [44.73, 8.08],
  "Chianti": [43.55, 11.30],
  "Brunello di Montalcino": [43.06, 11.49],
  "Rioja": [42.45, -2.45]
};
const REGIONS = {
  Bourgogne: "France", Bordeaux: "France", Alsace: "France", Champagne: "France", Beaujolais: "France",
  Provence: "France", Languedoc: "France", Roussillon: "France", Jura: "France", Savoie: "France"
};
const COUNTRIES = ["France", "Luxembourg", "Italie", "Espagne", "Portugal", "Allemagne", "Autriche", "Suisse", "Belgique"];
const GRAPES = ["Auxerrois", "Cabernet Franc", "Cabernet Sauvignon", "Carignan", "Chardonnay", "Chenin", "Cinsault", "Gamay", "Gewurztraminer", "Grenache", "Malbec", "Merlot", "Mourvèdre", "Muscat", "Nebbiolo", "Pinot Blanc", "Pinot Gris", "Pinot Noir", "Riesling", "Rivaner", "Sangiovese", "Sauvignon Blanc", "Sémillon", "Syrah", "Tempranillo", "Viognier"];

const PRODUCER = /\b(domaine|chateau|maison|caves?|vignobles?|weingut|bodegas?|tenuta)\b/;
const NOISE = /\b(appellation|controlee|protegee|mis en bouteille|grands? vins?|product|produit|contient|sulfites|alc|vol|depuis|since|recoltant|proprietaire|negociant)\b|%|\b\d+([.,]\d+)? ?(cl|ml)\b|www\./;

const fold = (value) => normalizeSearch(value).replace(/[’'-]/g, " ").replace(/\s+/g, " ").trim();
const contains = (haystack, needle) => ` ${haystack.replace(/[^a-z0-9]+/g, " ")} `.includes(` ${fold(needle)} `);

function readableCase(line) {
  const letters = line.replace(/\d(er|ère|ème)\b/g, "");
  if (letters !== letters.toLocaleUpperCase("fr")) return line;
  return line
    .toLocaleLowerCase("fr")
    .replace(/(^|[\s\-’'])(\p{L})/gu, (_, before, letter) => before + letter.toLocaleUpperCase("fr"))
    .replace(/(\d)(Er|Ère|Ème)\b/g, (_, digit, suffix) => digit + suffix.toLocaleLowerCase("fr"))
    .replace(/ (De|Du|Des|La|Le|Les|Di) /g, (word) => word.toLocaleLowerCase("fr"));
}

function findAppellation(folded) {
  let best = null;
  for (const [origin, list] of Object.entries(APPELLATIONS)) {
    for (const name of list.split(",")) {
      if (contains(folded, name) && name.length > (best?.name.length ?? 0)) {
        const [region, country] = origin.split("|");
        best = { name, region, country };
      }
    }
  }
  return best;
}

function findVintage(lines) {
  const maximum = new Date().getFullYear() + 1;
  for (const line of lines) {
    if (/\b(depuis|since|fonde|anno)\b/.test(fold(line))) continue;
    for (const match of line.matchAll(/\b(19|20)\d{2}\b/g)) {
      if (Number(match[0]) <= maximum) return Number(match[0]);
    }
  }
  return null;
}

function findWineType(folded) {
  const withoutGrapes = GRAPES.reduce((text, grape) => text.replaceAll(fold(grape), " "), folded);
  if (/\b(cremant|champagne|mousseux|effervescent)\b/.test(withoutGrapes)) return "sparkling";
  if (/\brouge\b/.test(withoutGrapes)) return "red";
  if (/\brose\b/.test(withoutGrapes)) return "rose";
  if (/\bblanc\b/.test(withoutGrapes)) return "white";
  return "";
}

export function findAppellationLocation(name) {
  const appellation = findAppellation(fold(String(name ?? "")));
  if (!appellation) return null;
  const [latitude, longitude] = COORDINATES[appellation.name];
  return { latitude, longitude, label: `${appellation.name} (position approximative)` };
}

export function parseLabelText(text) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 60);
  const folded = fold(lines.join(" "));
  const appellation = findAppellation(folded);

  const producerIndex = lines.findIndex((line) => PRODUCER.test(fold(line)) && !NOISE.test(fold(line)));
  const winemaker = producerIndex < 0 ? "" : readableCase(lines[producerIndex]);

  let name = "";
  const nameIndex = appellation
    ? lines.findIndex((line, index) => index !== producerIndex && !NOISE.test(fold(line)) && contains(fold(line), appellation.name))
    : -1;
  if (nameIndex >= 0) {
    name = readableCase(lines[nameIndex]);
    const next = lines[nameIndex + 1];
    // La ligne qui suit l’appellation porte souvent la cuvée ou le climat.
    if (next && nameIndex + 1 !== producerIndex && !/\d{4}/.test(next) && /\p{L}{3}/u.test(next) && next.length <= 40 && !NOISE.test(fold(next))) {
      name = `${name} ${readableCase(next)}`;
    }
  }

  const region = appellation?.region ?? Object.keys(REGIONS).find((item) => contains(folded, item)) ?? "";
  const country = appellation?.country ?? COUNTRIES.find((item) => contains(folded, item)) ?? REGIONS[region] ?? "";

  return {
    name: name.slice(0, 160),
    vintage: findVintage(lines),
    grapes: GRAPES.filter((grape) => contains(folded, grape)).join(", "),
    winemaker: winemaker.slice(0, 160),
    region,
    country,
    wineType: findWineType(folded)
  };
}

export function fieldsFromOcrText(text) {
  const fields = parseLabelText(text);
  return {
    ...fields,
    grapes: normalizeGrapes(fields.grapes),
    wineType: fields.wineType || null
  };
}
