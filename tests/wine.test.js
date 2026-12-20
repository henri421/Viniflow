import test from "node:test";
import assert from "node:assert/strict";
import {
  filterAndSortWines,
  getWineStats,
  isValidDateString,
  normalizeGrapes,
  normalizeVintage,
  validateWine,
  wineFromForm,
  wineTypeLabel
} from "../public/js/wine.js";

test("normalizeGrapes nettoie, déduplique et limite les cépages", () => {
  assert.deepEqual(
    normalizeGrapes(" Merlot, Cabernet Sauvignon; Merlot\nSyrah "),
    ["Merlot", "Cabernet Sauvignon", "Syrah"]
  );
});

test("normalizeVintage accepte une année plausible et rejette les autres valeurs", () => {
  assert.equal(normalizeVintage("2020", 2026), 2020);
  assert.equal(normalizeVintage("", 2026), null);
  assert.equal(normalizeVintage("1799", 2026), null);
  assert.equal(normalizeVintage("2028", 2026), null);
  assert.equal(normalizeVintage("abc", 2026), null);
});

test("validateWine exige un nom et contrôle les dates", () => {
  assert.deepEqual(validateWine({ name: "", vintage: "", tastedAt: "" }, 2026), { name: "Indiquez le nom du vin." });
  assert.ok(validateWine({ name: "Test", vintage: "1700", tastedAt: "2026-02-30" }, 2026).vintage);
  assert.ok(validateWine({ name: "Test", vintage: "2020", tastedAt: "2026-02-30" }, 2026).tastedAt);
  assert.equal(isValidDateString("2024-02-29"), true);
  assert.equal(isValidDateString("2023-02-29"), false);
});

test("wineFromForm conserve l’identité et la date de création lors d’une modification", () => {
  const existing = { id: "vin-1", createdAt: "2026-01-01T10:00:00.000Z" };
  const wine = wineFromForm({
    name: "  Château   Example  ",
    vintage: "2018",
    grapes: "Cabernet Franc, Merlot",
    winemaker: "Famille Example",
    region: "Saint-Émilion",
    country: "France",
    wineType: "red",
    tastedAt: "2026-01-02",
    photo: null
  }, existing);
  assert.equal(wine.id, "vin-1");
  assert.equal(wine.createdAt, existing.createdAt);
  assert.equal(wine.name, "Château Example");
  assert.equal(wine.vintage, 2018);
  assert.deepEqual(wine.grapes, ["Cabernet Franc", "Merlot"]);
  assert.equal(wine.schemaVersion, 1);
});

test("filterAndSortWines recherche sans tenir compte des accents et trie par dégustation", () => {
  const wines = [
    { id: "1", name: "Château Margaux", region: "Bordeaux", grapes: ["Cabernet Sauvignon"], wineType: "red", tastedAt: "2025-01-01", createdAt: "2025-01-01" },
    { id: "2", name: "Domaine de la Côte", region: "Côte-Rôtie", grapes: ["Syrah"], wineType: "red", tastedAt: "2026-01-01", createdAt: "2026-01-01" },
    { id: "3", name: "Clos Blanc", region: "Loire", grapes: ["Chenin"], wineType: "white", tastedAt: "2024-01-01", createdAt: "2024-01-01" }
  ];
  assert.deepEqual(filterAndSortWines(wines, "cote").map((wine) => wine.id), ["2"]);
  assert.deepEqual(filterAndSortWines(wines, "", "red").map((wine) => wine.id), ["2", "1"]);
  assert.deepEqual(filterAndSortWines(wines, "chenin").map((wine) => wine.id), ["3"]);
});

test("getWineStats compte les régions et cépages distincts", () => {
  const stats = getWineStats([
    { region: "Bordeaux", grapes: ["Merlot", "Cabernet Franc"] },
    { region: "bordeaux", grapes: ["Merlot"] },
    { region: "Loire", grapes: ["Chenin"] }
  ]);
  assert.deepEqual(stats, { total: 3, regions: 2, grapes: 3 });
  assert.equal(wineTypeLabel("sparkling"), "Effervescent");
});
