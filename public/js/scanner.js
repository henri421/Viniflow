import { fieldsFromOcrText } from "./label.js";

const MAX_FILE_SIZE = 15 * 1024 * 1024;

export class ScanError extends Error {
  constructor(message, code = "SCAN_FAILED") {
    super(message);
    this.name = "ScanError";
    this.code = code;
  }
}

export function validateImageFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    throw new ScanError("Choisissez une photo ou une image d’étiquette.", "IMAGE_INVALID");
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ScanError("L’image dépasse 15 Mo. Choisissez une photo plus légère.", "IMAGE_TOO_LARGE");
  }
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new ScanError("Impossible de lire cette image.", "IMAGE_INVALID"));
    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new ScanError("Cette image ne peut pas être ouverte.", "IMAGE_INVALID"));
    image.src = source;
  });
}

function canvasToDataUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new ScanError("Impossible de préparer cette image.", "IMAGE_INVALID"));
        return;
      }
      try {
        resolve(await readFile(blob));
      } catch (error) {
        reject(error);
      }
    }, "image/jpeg", 0.84);
  });
}

export async function optimizeImage(file, maxDimension = 1600) {
  validateImageFile(file);
  const image = await loadImage(await readFile(file));
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToDataUrl(canvas);
}

export async function analyzeLabel(imageDataUrl, fetchImplementation = fetch) {
  let response;
  try {
    response = await fetchImplementation("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageDataUrl, extraction: "local" })
    });
  } catch {
    throw new ScanError("Le serveur OCR est injoignable. Vérifiez qu’il est démarré et que vous êtes connecté.", "OCR_UNAVAILABLE");
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ScanError(
      payload?.error?.message ?? "Le scan a échoué. Vous pouvez saisir la fiche manuellement.",
      payload?.error?.code ?? "SCAN_FAILED"
    );
  }
  if (payload?.fields && typeof payload.fields === "object") return payload;
  if (typeof payload?.ocrText === "string" && payload.ocrText.trim()) {
    return { ...payload, fields: fieldsFromOcrText(payload.ocrText) };
  }
  throw new ScanError("La réponse du scan est incomplète. Réessayez ou saisissez la fiche manuellement.", "SCAN_INVALID");
}
