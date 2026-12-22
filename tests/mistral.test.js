import test from "node:test";
import assert from "node:assert/strict";
import { analyzeWithKey } from "../public/js/mistral.js";

const reply = (status, payload) => ({ ok: status < 300, status, json: async () => payload });

test("enchaîne OCR et extraction, et n’envoie la clé qu’à Mistral", async () => {
  const calls = [];
  const fetchStub = async (url, options) => {
    calls.push([url, options.headers.Authorization]);
    return url.endsWith("/ocr")
      ? reply(200, { pages: [{ markdown: "RULLY 2024" }] })
      : reply(200, { choices: [{ message: { content: '{"name":"Rully","vintage":2024,"wineType":"vert"}' } }] });
  };
  const result = await analyzeWithKey("data:image/jpeg;base64,AA==", "cle", fetchStub);
  assert.equal(result.fields.name, "Rully");
  assert.equal(result.fields.vintage, 2024);
  assert.equal(result.fields.wineType, null);
  assert.deepEqual(calls, [["https://api.mistral.ai/v1/ocr", "Bearer cle"], ["https://api.mistral.ai/v1/chat/completions", "Bearer cle"]]);
});

test("signale une clé refusée", async () => {
  await assert.rejects(analyzeWithKey("data:,", "x", async () => reply(401, {})), { code: "OCR_AUTH" });
});
