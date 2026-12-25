export const WINE_TYPES = Object.freeze([
  { value: "red", label: "Rouge" },
  { value: "white", label: "Blanc" },
  { value: "rose", label: "Rosé" },
  { value: "sparkling", label: "Effervescent" },
  { value: "dessert", label: "Doux ou liquoreux" },
  { value: "other", label: "Autre" }
]);

export const COMMON_AROMAS = Object.freeze([
  "Fruits rouges",
  "Fruits noirs",
  "Agrumes",
  "Fruits à noyau",
  "Fruits exotiques",
  "Fleurs blanches",
  "Violette",
  "Herbes aromatiques",
  "Vanille",
  "Bois toasté",
  "Épices douces",
  "Poivre",
  "Miel",
  "Minéral",
  "Cacao",
  "Cuir"
]);

const TYPE_VALUES = new Set(WINE_TYPES.map((type) => type.value));

export function cleanText(value, maxLength = 160) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function cleanMultilineText(value, maxLength = 2000) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\r\n?/g, "\n").split("\n").map((line) => line.trim()).join("\n").trim().slice(0, maxLength);
}

function normalizeTags(value, maxItems) {
  const tags = Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]/);
  return [...new Set(tags.map((tag) => cleanText(tag, 80)).filter(Boolean))].slice(0, maxItems);
}

export function normalizeGrapes(value) {
  return normalizeTags(value, 12);
}

export function normalizeAromas(value) {
  return normalizeTags(value, 20);
}

export function normalizeVintage(value, currentYear = new Date().getFullYear()) {
  if (value === "" || value === null || value === undefined) return null;
  const vintage = Number(value);
  return Number.isInteger(vintage) && vintage >= 1800 && vintage <= currentYear + 1 ? vintage : null;
}

export function normalizeWineType(value) {
  const normalized = cleanText(value, 30).toLowerCase();
  return TYPE_VALUES.has(normalized) ? normalized : null;
}

export function normalizeRating(value) {
  if (value === "" || value === null || value === undefined) return null;
  const rating = Number(value);
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
}

function isEmptyCoordinate(value) {
  return value === null || value === undefined || (typeof value === "string" && !value.trim());
}

export function normalizeLocation(value) {
  if (!value || typeof value !== "object") return null;
  if (isEmptyCoordinate(value.latitude) || isEmptyCoordinate(value.longitude)) return null;
  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return {
    latitude,
    longitude,
    label: cleanText(value.label ?? value.locationLabel)
  };
}

export function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateWine(wine, currentYear = new Date().getFullYear()) {
  const errors = {};
  if (!cleanText(wine.name)) errors.name = "Indiquez le nom du vin.";
  if (wine.vintage !== "" && wine.vintage !== null && wine.vintage !== undefined && normalizeVintage(wine.vintage, currentYear) === null) {
    errors.vintage = `Indiquez une année entre 1800 et ${currentYear + 1}.`;
  }
  if (wine.tastedAt && !isValidDateString(wine.tastedAt)) errors.tastedAt = "Indiquez une date valide.";
  if (wine.rating !== "" && wine.rating !== null && wine.rating !== undefined && normalizeRating(wine.rating) === null) {
    errors.rating = "Choisissez une note entre 1 et 5.";
  }
  const location = wine.location ?? { latitude: wine.latitude, longitude: wine.longitude, label: wine.locationLabel };
  const hasCoordinates = [location?.latitude, location?.longitude].some((value) => !isEmptyCoordinate(value));
  if (hasCoordinates && !normalizeLocation(location)) {
    errors.location = "Renseignez une latitude (-90 à 90) et une longitude (-180 à 180) valides.";
  }
  return errors;
}

export function wineFromForm(form, existing = null) {
  const now = new Date().toISOString();
  return {
    schemaVersion: 3,
    id: existing?.id ?? crypto.randomUUID(),
    name: cleanText(form.name),
    vintage: normalizeVintage(form.vintage),
    grapes: normalizeGrapes(form.grapes),
    winemaker: cleanText(form.winemaker),
    appellation: cleanText(form.appellation),
    region: cleanText(form.region),
    country: cleanText(form.country),
    vineyard: cleanText(form.vineyard),
    hillside: cleanText(form.hillside),
    wineType: normalizeWineType(form.wineType),
    tastedAt: isValidDateString(form.tastedAt ?? "") ? form.tastedAt : "",
    rating: normalizeRating(form.rating),
    aromas: normalizeAromas(form.aromas),
    tasteNotes: cleanMultilineText(form.tasteNotes),
    location: normalizeLocation(form.location ?? { latitude: form.latitude, longitude: form.longitude, label: form.locationLabel }),
    photo: typeof form.photo === "string" && form.photo.startsWith("data:image/") ? form.photo : null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  };
}

export function normalizeSearch(value) {
  return cleanText(value).toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function filterAndSortWines(wines, query = "", type = "all") {
  const normalizedQuery = normalizeSearch(query);
  return wines
    .filter((wine) => type === "all" || wine.wineType === type)
    .filter((wine) => {
      if (!normalizedQuery) return true;
      const haystack = normalizeSearch([
        wine.name,
        wine.vintage,
        wine.winemaker,
        wine.appellation,
        wine.region,
        wine.country,
        wine.vineyard,
        wine.hillside,
        wine.tasteNotes,
        wine.location?.label,
        ...(wine.grapes ?? []),
        ...(wine.aromas ?? [])
      ].join(" "));
      return haystack.includes(normalizedQuery);
    })
    .sort((a, b) => {
      const dateComparison = (b.tastedAt || b.createdAt || "").localeCompare(a.tastedAt || a.createdAt || "");
      return dateComparison || (b.createdAt || "").localeCompare(a.createdAt || "");
    });
}

export function getWineStats(wines) {
  const regions = new Set(wines.map((wine) => normalizeSearch(wine.region)).filter(Boolean));
  const grapes = new Set(wines.flatMap((wine) => wine.grapes ?? []).map(normalizeSearch).filter(Boolean));
  return { total: wines.length, regions: regions.size, grapes: grapes.size };
}

export function wineTypeLabel(value) {
  return WINE_TYPES.find((type) => type.value === value)?.label ?? "Type non renseigné";
}

export function formatRating(value) {
  const rating = normalizeRating(value);
  return rating ? `${rating}/5` : "Non noté";
}
