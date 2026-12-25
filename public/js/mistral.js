import { ScanError } from "./scanner.js";
import { fieldsFromOcrText } from "./label.js";

const API = "https://api.mistral.ai/v1";

async function post(path, body, key, fetchImplementation) {
  let response;
  try {
    response = await fetchImplementation(`${API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    });
  } catch {
    throw new ScanError("Mistral est injoignable. Vérifiez votre connexion.", "OCR_UNAVAILABLE");
  }
  if (response.status === 401 || response.status === 403) throw new ScanError("Mistral a refusé la clé. Vérifiez-la.", "OCR_AUTH");
  if (response.status === 429) throw new ScanError("La limite de votre compte Mistral est atteinte. Réessayez plus tard.", "OCR_RATE_LIMIT");
  const payload = response.ok ? await response.json().catch(() => null) : null;
  if (!payload) throw new ScanError(`Le service OCR a répondu avec une erreur ${response.status}.`, "OCR_UPSTREAM");
  return payload;
}

export async function analyzeWithKey(imageDataUrl, key, fetchImplementation = fetch) {
  const ocr = await post("/ocr", {
    model: "mistral-ocr-latest",
    document: { type: "image_url", image_url: imageDataUrl }
  }, key, fetchImplementation);
  const ocrText = (ocr.pages ?? []).map((page) => page?.markdown ?? "").join("\n").trim().slice(0, 12000);
  if (!ocrText) throw new ScanError("Aucun texte lisible n’a été détecté. Essayez une photo plus nette.", "OCR_EMPTY");
  return { fields: fieldsFromOcrText(ocrText), ocrText };
}
