import { normalizeSearch } from "./wine.js";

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
