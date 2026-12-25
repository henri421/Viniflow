import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  enrichFieldsFromCatalog,
  enrichScanPayload,
  findWineCatalogMatch,
  loadWineCatalog
} from "../public/js/catalog.js";

const reply = (status, payload) => ({ ok: status < 300, status, json: async () => payload });
const catalogPayload = JSON.parse(await readFile(new URL("../public/data/wines.json", import.meta.url), "utf8"));
const fetchCatalog = async () => reply(200, catalogPayload);
const records = await loadWineCatalog(fetchCatalog);

test("le catalogue JSON initial est valide et contient des cuvées documentées", () => {
  assert.ok(records.length >= 5);
  assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  for (const record of records) {
    assert.ok(record.name);
    assert.ok(record.winemaker);
    assert.ok(record.appellation);
    assert.ok(Array.isArray(record.grapes));
    if (record.source) assert.match(record.source, /^https:\/\//);
  }
});

test("chaque cuvée du catalogue peut être retrouvée par son nom et son producteur", () => {
  for (const record of records) {
    const match = findWineCatalogMatch({ name: record.name, winemaker: record.winemaker }, records, "");
    assert.equal(match?.record.id, record.id);
  }
});

test("reconnaît une cuvée avec alias, accents ignorés et année OCR conservée", () => {
  const fields = { name: "vouvray le mont sec", vintage: 2022, grapes: [], winemaker: "", region: "", country: "", wineType: null };
  const match = findWineCatalogMatch(fields, records, "Domaine Huet\nVouvray Le Mont Sec\n2022");
  assert.equal(match.record.id, "huet-vouvray-le-mont-sec");
  const enriched = enrichFieldsFromCatalog(fields, match);
  assert.equal(enriched.fields.vintage, 2022);
  assert.equal(enriched.fields.winemaker, "Domaine Huet");
  assert.equal(enriched.fields.appellation, "Vouvray");
  assert.equal(enriched.fields.region, "Vallée de la Loire");
  assert.equal(enriched.fields.vineyard, "Le Mont");
  assert.equal(enriched.fields.hillside, "Première côte, exposition sud");
  assert.deepEqual(enriched.fields.grapes, ["Chenin"]);
  assert.equal(enriched.fields.location.label, "Le Mont, Vouvray (position approximative)");
  assert.equal(enriched.reference.id, "huet-vouvray-le-mont-sec");
});

test("retrouve une cuvée dans le texte OCR même si le nom structuré est vide", () => {
  const fields = { name: "", vintage: null, grapes: [], winemaker: "", region: "" };
  const match = findWineCatalogMatch(fields, records, "Domaine Leflaive\nChevalier-Montrachet Grand Cru\n2021");
  assert.equal(match.record.id, "leflaive-chevalier-montrachet");
  const enriched = enrichFieldsFromCatalog(fields, match);
  assert.equal(enriched.fields.name, "Chevalier-Montrachet");
  assert.equal(enriched.fields.vintage, null);
  assert.deepEqual(enriched.fields.grapes, ["Chardonnay"]);
});

test("complète seulement les champs vides sans écraser les données OCR", () => {
  const fields = {
    name: "Les Monts Damnés",
    vintage: 2020,
    grapes: ["Sauvignon Gris"],
    winemaker: "Producteur lu sur l’étiquette",
    region: "Région lue sur l’étiquette",
    country: "",
    wineType: null
  };
  const match = findWineCatalogMatch(fields, records, "Sancerre Les Monts Damnés 2020");
  const enriched = enrichFieldsFromCatalog(fields, match);
  assert.equal(enriched.fields.winemaker, fields.winemaker);
  assert.equal(enriched.fields.region, fields.region);
  assert.deepEqual(enriched.fields.grapes, ["Sauvignon Gris"]);
  assert.equal(enriched.fields.appellation, "Sancerre");
  assert.equal(enriched.fields.country, "France");
  assert.equal(enriched.fields.vintage, 2020);
});

test("refuse une identification ambiguë ou fondée seulement sur le producteur", () => {
  const montsDamnes = records.find((record) => record.id === "fournier-les-monts-damnes");
  const otherProducer = { ...montsDamnes, id: "autre-monts-damnes", winemaker: "Autre producteur" };
  const ambiguous = findWineCatalogMatch({ name: "Les Monts Damnés", winemaker: "" }, [montsDamnes, otherProducer], "");
  assert.equal(ambiguous, null);
  const producerOnly = findWineCatalogMatch({ name: "", winemaker: "Domaine Huet" }, records, "Domaine Huet");
  assert.equal(producerOnly, null);
});

test("enrichScanPayload charge le catalogue et expose la correspondance", async () => {
  let requestedUrl = "";
  const result = await enrichScanPayload({
    fields: { name: "Romanée-Conti", vintage: 2019, grapes: [], winemaker: "", region: "" },
    ocrText: "Domaine de la Romanée-Conti\nRomanée-Conti\n2019"
  }, async (url) => {
    requestedUrl = url;
    return reply(200, catalogPayload);
  });
  assert.match(requestedUrl, /\/data\/wines\.json$/);
  assert.equal(result.catalogMatch.id, "drc-romanee-conti");
  assert.equal(result.fields.vintage, 2019);
  assert.deepEqual(result.fields.grapes, ["Pinot Noir"]);
  assert.equal(result.fields.hillside, "Côte de Nuits, versant est");
});

test("refuse un catalogue avec des identifiants dupliqués ou une source non HTTPS", async () => {
  const duplicated = { formatVersion: 1, wines: [catalogPayload.wines[0], catalogPayload.wines[0]] };
  await assert.rejects(loadWineCatalog(async () => reply(200, duplicated)), /plusieurs fois/);
  const invalidSource = { formatVersion: 1, wines: [{ ...catalogPayload.wines[0], source: "http://example.com" }] };
  await assert.rejects(loadWineCatalog(async () => reply(200, invalidSource)), /URL HTTPS/);
  const invalidGrapes = { formatVersion: 1, wines: [{ ...catalogPayload.wines[0], grapes: "Pinot Noir" }] };
  await assert.rejects(loadWineCatalog(async () => reply(200, invalidGrapes)), /tableau/);
});
