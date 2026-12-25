import { cleanText, normalizeGrapes, normalizeLocation, normalizeWineType } from "./wine.js";

const CATALOG_URL = new URL("../data/wines.json", import.meta.url);
const CATALOG_FORMAT_VERSION = 1;
const MAX_CATALOG_WINES = 5000;

const fold = (value) => String(value ?? "")
  .toLocaleLowerCase("fr")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

const containsPhrase = (haystack, needle) => {
  const foldedHaystack = fold(haystack);
  const foldedNeedle = fold(needle);
  return Boolean(foldedHaystack && foldedNeedle && ` ${foldedHaystack} `.includes(` ${foldedNeedle} `));
};

const isBlank = (value) => value === null || value === undefined || (typeof value === "string" && !value.trim());

function cleanSource(value) {
  const source = cleanText(value, 500);
  if (!source) return "";
  try {
    const url = new URL(source);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeRecord(record, index) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error(`La cuvée ${index + 1} du catalogue est invalide.`);
  }
  const id = cleanText(record.id, 100);
  const name = cleanText(record.name);
  const winemaker = cleanText(record.winemaker);
  const appellation = cleanText(record.appellation);
  if (!id || !name || !winemaker || !appellation) {
    throw new Error(`La cuvée ${index + 1} doit avoir un identifiant, un nom, un producteur et une appellation.`);
  }
  const location = normalizeLocation(record.location);
  if (record.location && !location) throw new Error(`La position de la cuvée ${index + 1} est invalide.`);
  const wineType = normalizeWineType(record.wineType);
  if (!isBlank(record.wineType) && !wineType) throw new Error(`Le type de la cuvée ${index + 1} est invalide.`);
  const source = cleanSource(record.source);
  if (!isBlank(record.source) && !source) throw new Error(`La source de la cuvée ${index + 1} doit être une URL HTTPS.`);
  if (record.grapes !== undefined && !Array.isArray(record.grapes)) throw new Error(`Les cépages de la cuvée ${index + 1} doivent former un tableau.`);
  return {
    id,
    name,
    aliases: (Array.isArray(record.aliases) ? record.aliases : []).map((alias) => cleanText(alias)).filter(Boolean).slice(0, 12),
    winemaker,
    appellation,
    region: cleanText(record.region),
    country: cleanText(record.country),
    vineyard: cleanText(record.vineyard),
    hillside: cleanText(record.hillside),
    grapes: normalizeGrapes(record.grapes),
    wineType,
    location,
    source
  };
}

export async function loadWineCatalog(fetchImplementation = fetch) {
  const response = await fetchImplementation(CATALOG_URL.href, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Le catalogue des vins a répondu avec une erreur ${response.status}.`);
  const payload = await response.json();
  if (!payload || payload.formatVersion !== CATALOG_FORMAT_VERSION || !Array.isArray(payload.wines) || payload.wines.length > MAX_CATALOG_WINES) {
    throw new Error("Le format du catalogue des vins est invalide.");
  }
  const ids = new Set();
  return payload.wines.map((record, index) => {
    const normalized = normalizeRecord(record, index);
    if (ids.has(normalized.id)) throw new Error(`L’identifiant ${normalized.id} apparaît plusieurs fois dans le catalogue.`);
    ids.add(normalized.id);
    return normalized;
  });
}

export function findWineCatalogMatch(fields = {}, records = [], ocrText = "") {
  const candidates = [];
  for (const record of records) {
    const names = [record.name, ...(record.aliases ?? [])].filter((name) => fold(name).length >= 3);
    const exactName = names.some((name) => fold(name) === fold(fields.name));
    const nameInField = names.some((name) => containsPhrase(fields.name, name));
    const nameInOcr = names.some((name) => containsPhrase(ocrText, name));
    if (!exactName && !nameInField && !nameInOcr) continue;
    const producerInField = containsPhrase(fields.winemaker, record.winemaker);
    const producerInOcr = containsPhrase(ocrText, record.winemaker);
    const appellationMatch = containsPhrase(
      [fields.name, fields.appellation, fields.region, ocrText].join(" "),
      record.appellation
    );
    let score = exactName ? 7 : nameInField ? 5 : 3;
    if (producerInField) score += 3;
    else if (producerInOcr) score += 2;
    if (appellationMatch) score += 1;
    const supportedOcrName = nameInOcr && (producerInField || producerInOcr || appellationMatch);
    if (score < 6 || (!exactName && !nameInField && !supportedOcrName)) continue;
    candidates.push({ record, score });
  }
  candidates.sort((a, b) => b.score - a.score || b.record.name.length - a.record.name.length);
  if (!candidates.length || (candidates.length > 1 && candidates[0].score === candidates[1].score)) return null;
  return candidates[0];
}

export function enrichFieldsFromCatalog(fields = {}, match) {
  if (!match) return { fields: { ...fields }, reference: null };
  const record = match.record ?? match;
  const enriched = { ...fields };
  const fillText = (key, value) => {
    if (isBlank(enriched[key]) && !isBlank(value)) enriched[key] = value;
  };
  fillText("name", record.name);
  fillText("winemaker", record.winemaker);
  fillText("appellation", record.appellation);
  fillText("region", record.region);
  fillText("country", record.country);
  fillText("vineyard", record.vineyard);
  fillText("hillside", record.hillside);
  fillText("wineType", record.wineType);
  const hasGrapes = Array.isArray(enriched.grapes) ? enriched.grapes.length > 0 : !isBlank(enriched.grapes);
  if (!hasGrapes && (record.grapes ?? []).length) enriched.grapes = [...record.grapes];
  if (!normalizeLocation(enriched.location) && record.location) enriched.location = { ...record.location };
  return {
    fields: enriched,
    reference: {
      id: record.id,
      name: record.name,
      winemaker: record.winemaker,
      source: record.source
    }
  };
}

export async function enrichScanPayload(payload, fetchImplementation = fetch) {
  const records = await loadWineCatalog(fetchImplementation);
  const match = findWineCatalogMatch(payload.fields, records, payload.ocrText);
  const enriched = enrichFieldsFromCatalog(payload.fields, match);
  return { ...payload, fields: enriched.fields, catalogMatch: enriched.reference };
}
