export const WINE_TYPES = Object.freeze([
  { value: "red", label: "Rouge" },
  { value: "white", label: "Blanc" },
  { value: "rose", label: "Rosé" },
  { value: "sparkling", label: "Effervescent" },
  { value: "dessert", label: "Doux ou liquoreux" },
  { value: "other", label: "Autre" }
]);

const TYPE_VALUES = new Set(WINE_TYPES.map((type) => type.value));

export function cleanText(value, maxLength = 160) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function normalizeGrapes(value) {
  const grapes = Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]/);
  return [...new Set(grapes.map((grape) => cleanText(grape, 80)).filter(Boolean))].slice(0, 12);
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
  return errors;
}

export function wineFromForm(form, existing = null) {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: existing?.id ?? crypto.randomUUID(),
    name: cleanText(form.name),
    vintage: normalizeVintage(form.vintage),
    grapes: normalizeGrapes(form.grapes),
    winemaker: cleanText(form.winemaker),
    region: cleanText(form.region),
    country: cleanText(form.country),
    wineType: normalizeWineType(form.wineType),
    tastedAt: isValidDateString(form.tastedAt ?? "") ? form.tastedAt : "",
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
        wine.region,
        wine.country,
        ...(wine.grapes ?? [])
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
