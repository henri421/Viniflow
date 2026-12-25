import test from "node:test";
import assert from "node:assert/strict";
import { analyzeWithKey } from "../public/js/mistral.js";

const reply = (status, payload) => ({ ok: status < 300, status, json: async () => payload });

test("utilise un seul appel OCR Mistral puis structure le texte localement", async () => {
  const calls = [];
  const fetchStub = async (url, options) => {
    calls.push({ url, authorization: options.headers.Authorization, body: JSON.parse(options.body) });
    if (!url.endsWith("/ocr")) throw new Error("Appel Mistral supplémentaire interdit");
    return reply(200, { pages: [{ markdown: "RULLY 1er CRU\nMarissou\n2024\nDOMAINE JACQUES DURY\nPinot Noir" }] });
  };
  const result = await analyzeWithKey("data:image/jpeg;base64,AA==", "cle", fetchStub);
  assert.equal(result.fields.name, "Rully 1er Cru Marissou");
  assert.equal(result.fields.vintage, 2024);
  assert.equal(result.fields.winemaker, "Domaine Jacques Dury");
  assert.equal(result.fields.region, "Bourgogne");
  assert.equal(result.fields.country, "France");
  assert.deepEqual(result.fields.grapes, ["Pinot Noir"]);
  assert.equal(result.fields.wineType, null);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.mistral.ai/v1/ocr");
  assert.equal(calls[0].authorization, "Bearer cle");
  assert.equal(calls[0].body.model, "mistral-ocr-latest");
});

test("signale une clé refusée", async () => {
  await assert.rejects(analyzeWithKey("data:,", "x", async () => reply(401, {})), { code: "OCR_AUTH" });
});
