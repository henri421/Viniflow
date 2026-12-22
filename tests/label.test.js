import test from "node:test";
import assert from "node:assert/strict";
import { parseLabelText } from "../public/js/label.js";

test("répartit une étiquette avec cuvée et domaine", () => {
  assert.deepEqual(parseLabelText("LADOIX\nVieille Vigne\n2020\nDomaine Petitot"), {
    name: "Ladoix Vieille Vigne", vintage: 2020, grapes: "", winemaker: "Domaine Petitot",
    region: "Bourgogne", country: "France", wineType: ""
  });
});

test("ignore les mentions générales et lit le 1er cru", () => {
  const fields = parseLabelText("2024\nGRANDS VINS DE BOURGOGNE\nRULLY 1er CRU\nMarissou\nDOMAINE JACQUES DURY");
  assert.equal(fields.name, "Rully 1er Cru Marissou");
  assert.equal(fields.vintage, 2024);
  assert.equal(fields.winemaker, "Domaine Jacques Dury");
  assert.equal(fields.region, "Bourgogne");
});

test("un cépage contenant « blanc » ne fixe pas la couleur", () => {
  const fields = parseLabelText("Moselle Luxembourgeoise\nPinot Blanc\nDepuis 1921");
  assert.equal(fields.grapes, "Pinot Blanc");
  assert.equal(fields.wineType, "");
  assert.equal(fields.vintage, null);
  assert.equal(fields.country, "Luxembourg");
});

test("un texte vide ou inconnu ne produit aucune valeur inventée", () => {
  for (const text of ["", "lorem ipsum"]) {
    assert.ok(Object.values(parseLabelText(text)).every((value) => !value));
  }
});
