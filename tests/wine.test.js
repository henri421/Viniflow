import test from "node:test";
import assert from "node:assert/strict";
import {
  filterAndSortWines,
  formatRating,
  getWineStats,
  isValidDateString,
  normalizeAromas,
  normalizeGrapes,
  normalizeLocation,
  normalizeRating,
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
    appellation: "Saint-Émilion",
    region: "Bordeaux",
    country: "France",
    vineyard: "Clos Example",
    hillside: "Coteau sud",
    wineType: "red",
    tastedAt: "2026-01-02",
    rating: "4",
    aromas: "Fruits rouges, Vanille",
    tasteNotes: "  Attaque souple\nLongue finale  ",
    locationLabel: "Domaine Example",
    latitude: "44.8378",
    longitude: "-0.5792",
    photo: null
  }, existing);
  assert.equal(wine.id, "vin-1");
  assert.equal(wine.createdAt, existing.createdAt);
  assert.equal(wine.name, "Château Example");
  assert.equal(wine.vintage, 2018);
  assert.deepEqual(wine.grapes, ["Cabernet Franc", "Merlot"]);
  assert.equal(wine.appellation, "Saint-Émilion");
  assert.equal(wine.region, "Bordeaux");
  assert.equal(wine.vineyard, "Clos Example");
  assert.equal(wine.hillside, "Coteau sud");
  assert.equal(wine.rating, 4);
  assert.deepEqual(wine.aromas, ["Fruits rouges", "Vanille"]);
  assert.equal(wine.tasteNotes, "Attaque souple\nLongue finale");
  assert.deepEqual(wine.location, { latitude: 44.8378, longitude: -0.5792, label: "Domaine Example" });
  assert.equal(wine.schemaVersion, 3);
});

test("normalizeAromas et normalizeRating gardent des valeurs facultatives valides", () => {
  assert.deepEqual(normalizeAromas("Vanille, Fruits rouges; Vanille"), ["Vanille", "Fruits rouges"]);
  assert.deepEqual(normalizeAromas(null), []);
  assert.equal(normalizeRating("5"), 5);
  assert.equal(normalizeRating("0"), null);
  assert.equal(normalizeRating("6"), null);
  assert.equal(normalizeRating(""), null);
  assert.equal(formatRating(4), "4/5");
  assert.equal(formatRating(null), "Non noté");
  assert.ok(validateWine({ name: "Test", rating: "8" }).rating);
});

test("normalizeLocation et validateWine contrôlent les coordonnées facultatives", () => {
  assert.deepEqual(normalizeLocation({ latitude: "0", longitude: "0", label: "  Null Island  " }), { latitude: 0, longitude: 0, label: "Null Island" });
  assert.equal(normalizeLocation({ latitude: "91", longitude: "0" }), null);
  assert.equal(normalizeLocation({ latitude: "45", longitude: "181" }), null);
  assert.equal(normalizeLocation({ latitude: "45", longitude: "" }), null);
  assert.equal(normalizeLocation({ latitude: " ", longitude: " " }), null);
  assert.equal(normalizeLocation(null), null);
  assert.ok(validateWine({ name: "Test", latitude: "45", longitude: "" }).location);
  assert.ok(validateWine({ name: "Test", latitude: "-91", longitude: "0" }).location);
  assert.deepEqual(validateWine({ name: "Test", latitude: "45", longitude: "2" }), {});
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

test("filterAndSortWines recherche dans l’appellation, le vignoble et le versant", () => {
  const wines = [{
    id: "1",
    name: "Cuvée exemple",
    appellation: "Vouvray",
    vineyard: "Le Mont",
    hillside: "Exposition sud",
    createdAt: "2026-01-01"
  }];
  assert.deepEqual(filterAndSortWines(wines, "vouvray").map((wine) => wine.id), ["1"]);
  assert.deepEqual(filterAndSortWines(wines, "le mont").map((wine) => wine.id), ["1"]);
  assert.deepEqual(filterAndSortWines(wines, "exposition").map((wine) => wine.id), ["1"]);
});

test("filterAndSortWines retrouve les arômes et les commentaires de goût", () => {
  const wines = [
    { id: "1", name: "Vin A", aromas: ["Fruits rouges"], tasteNotes: "Longue finale", createdAt: "2026-01-01" },
    { id: "2", name: "Vin B", aromas: ["Agrumes"], tasteNotes: "Attaque vive", createdAt: "2026-01-01" }
  ];
  assert.deepEqual(filterAndSortWines(wines, "fruits rouges").map((wine) => wine.id), ["1"]);
  assert.deepEqual(filterAndSortWines(wines, "longue").map((wine) => wine.id), ["1"]);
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
