import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLabel, ScanError, validateImageFile } from "../public/js/scanner.js";

test("validateImageFile refuse les fichiers qui ne sont pas des images", () => {
  assert.throws(() => validateImageFile({ type: "text/plain", size: 20 }), ScanError);
  assert.throws(() => validateImageFile({ type: "image/jpeg", size: 16 * 1024 * 1024 }), /15 Mo/);
  assert.doesNotThrow(() => validateImageFile({ type: "image/jpeg", size: 1024 }));
});

test("analyzeLabel transmet la photo et retourne les champs extraits", async () => {
  let request;
  const result = await analyzeLabel("data:image/jpeg;base64,abc", async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({ fields: { name: "Château Example" }, ocrText: "Château Example" })
    };
  });
  assert.equal(request.url, "/api/scan");
  assert.equal(request.options.method, "POST");
  assert.equal(JSON.parse(request.options.body).image, "data:image/jpeg;base64,abc");
  assert.equal(JSON.parse(request.options.body).extraction, "local");
  assert.equal(result.fields.name, "Château Example");
});

test("analyzeLabel structure localement une réponse OCR sans champs", async () => {
  const result = await analyzeLabel("data:image/jpeg;base64,abc", async () => ({
    ok: true,
    json: async () => ({ ocrText: "RULLY\n2024\nDOMAINE JACQUES DURY" })
  }));
  assert.equal(result.fields.name, "Rully");
  assert.equal(result.fields.vintage, 2024);
  assert.equal(result.fields.winemaker, "Domaine Jacques Dury");
  assert.deepEqual(result.fields.grapes, []);
});

test("analyzeLabel explique une panne réseau sans exposer d’erreur technique", async () => {
  await assert.rejects(
    analyzeLabel("data:image/jpeg;base64,abc", async () => { throw new TypeError("Failed to fetch"); }),
    (error) => error.code === "OCR_UNAVAILABLE" && error.message.includes("serveur OCR est injoignable")
  );
});

test("analyzeLabel conserve le code et le message d’une erreur API", async () => {
  await assert.rejects(
    analyzeLabel("data:image/jpeg;base64,abc", async () => ({
      ok: false,
      json: async () => ({ error: { code: "OCR_NOT_CONFIGURED", message: "OCR non configuré." } })
    })),
    (error) => error.code === "OCR_NOT_CONFIGURED" && error.message === "OCR non configuré."
  );
});
