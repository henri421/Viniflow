import test from "node:test";
import assert from "node:assert/strict";
import {
  BackupError,
  createBackup,
  mergeWines,
  parseBackup,
  serializeBackup
} from "../public/js/backup.js";

const NOW = "2026-03-01T12:00:00.000Z";
const wine = {
  schemaVersion: 1,
  id: "vin-1",
  name: "Château Example",
  vintage: 2020,
  grapes: ["Merlot"],
  winemaker: "Famille Example",
  region: "Bordeaux",
  country: "France",
  wineType: "red",
  tastedAt: "2026-01-02",
  rating: 4,
  aromas: ["Fruits rouges", "Vanille"],
  tasteNotes: "Attaque souple\nLongue finale",
  location: { latitude: 44.8378, longitude: -0.5792, label: "Domaine Example" },
  photo: "data:image/jpeg;base64,abc",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-02T10:00:00.000Z"
};

function backupWith(records) {
  return JSON.stringify(createBackup(records, NOW));
}

test("serializeBackup et parseBackup préservent une fiche complète et la migrent en version 3", () => {
  const serialized = serializeBackup([wine], NOW);
  const [restored] = parseBackup(serialized, NOW);
  assert.equal(restored.id, wine.id);
  assert.equal(restored.name, wine.name);
  assert.equal(restored.rating, 4);
  assert.deepEqual(restored.aromas, wine.aromas);
  assert.equal(restored.tasteNotes, wine.tasteNotes);
  assert.deepEqual(restored.location, wine.location);
  assert.equal(restored.photo, wine.photo);
  assert.equal(restored.createdAt, wine.createdAt);
  assert.equal(restored.updatedAt, wine.updatedAt);
  assert.equal(restored.schemaVersion, 3);
});

test("parseBackup préserve l’appellation, le vignoble et le versant", () => {
  const detailed = {
    ...wine,
    schemaVersion: 3,
    appellation: "Vouvray",
    vineyard: "Le Mont",
    hillside: "Première côte, exposition sud"
  };
  const [restored] = parseBackup(serializeBackup([detailed], NOW), NOW);
  assert.equal(restored.appellation, "Vouvray");
  assert.equal(restored.vineyard, "Le Mont");
  assert.equal(restored.hillside, "Première côte, exposition sud");
});

test("parseBackup refuse les fichiers vides, invalides ou étrangers", () => {
  assert.throws(() => parseBackup("", NOW), BackupError);
  assert.throws(() => parseBackup("{invalid", NOW), /JSON valide/);
  assert.throws(() => parseBackup(JSON.stringify({ application: "Autre", wines: [] }), NOW), /sauvegarde Viniflow/);
  assert.throws(() => parseBackup(JSON.stringify({ ...createBackup([], NOW), formatVersion: 99 }), NOW), /sauvegarde Viniflow/);
});

test("parseBackup refuse une fiche invalide sans importer les autres", () => {
  const invalid = { ...wine, id: "vin-2", name: "" };
  assert.throws(() => parseBackup(backupWith([wine, invalid]), NOW), /fiche 2 est invalide/);
  const invalidLocation = { ...wine, id: "vin-2", location: { latitude: 91, longitude: 0 } };
  assert.throws(() => parseBackup(backupWith([invalidLocation]), NOW), /latitude/);
});

test("parseBackup refuse les identifiants dupliqués et les photos non autorisées", () => {
  assert.throws(() => parseBackup(backupWith([{ ...wine, id: { value: "vin-1" } }]), NOW), /identifiant valide/);
  assert.throws(() => parseBackup(backupWith([wine, { ...wine }]), NOW), /plusieurs fiches/);
  const invalidPhoto = { ...wine, photo: "data:text/html;base64,PHNjcmlwdD4=" };
  assert.throws(() => parseBackup(backupWith([invalidPhoto]), NOW), /format d’image autorisé/);
});

test("mergeWines ajoute seulement les identifiants absents sans modifier l’existant", () => {
  const existing = [{ ...wine, name: "Version locale" }];
  const imported = [{ ...wine, name: "Version importée" }, { ...wine, id: "vin-2", name: "Nouveau vin" }];
  const result = mergeWines(existing, imported);
  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].id, "vin-2");
  assert.equal(result.skipped, 1);
  assert.equal(result.wines.length, 2);
  assert.equal(result.wines[0].name, "Version locale");
  assert.equal(existing.length, 1);
});
