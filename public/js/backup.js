import { cleanText, validateWine, wineFromForm } from "./wine.js";

export const BACKUP_FORMAT_VERSION = 1;
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;
const MAX_BACKUP_WINES = 10000;
const PHOTO_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export class BackupError extends Error {
  constructor(message) {
    super(message);
    this.name = "BackupError";
  }
}

function isTimestamp(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

export function createBackup(wines, exportedAt = new Date().toISOString()) {
  return {
    application: "Viniflow",
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt,
    wines
  };
}

export function serializeBackup(wines, exportedAt = new Date().toISOString()) {
  return JSON.stringify(createBackup(wines, exportedAt), null, 2);
}

function normalizeImportedWine(record, index, now) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new BackupError(`La fiche ${index + 1} n’est pas un objet valide.`);
  }
  if (typeof record.id !== "string") throw new BackupError(`La fiche ${index + 1} n’a pas d’identifiant valide.`);
  const id = cleanText(record.id, 100);
  if (!id) throw new BackupError(`La fiche ${index + 1} n’a pas d’identifiant valide.`);
  const errors = validateWine(record);
  if (Object.keys(errors).length) {
    throw new BackupError(`La fiche ${index + 1} est invalide : ${Object.values(errors)[0]}`);
  }
  if (record.photo !== null && record.photo !== undefined && (typeof record.photo !== "string" || !PHOTO_PATTERN.test(record.photo))) {
    throw new BackupError(`La photo de la fiche ${index + 1} n’est pas dans un format d’image autorisé.`);
  }
  const wine = wineFromForm(record, {
    id,
    createdAt: isTimestamp(record.createdAt) ? record.createdAt : now
  });
  wine.updatedAt = isTimestamp(record.updatedAt) ? record.updatedAt : now;
  return wine;
}

export function parseBackup(text, now = new Date().toISOString()) {
  if (typeof text !== "string" || !text.trim()) throw new BackupError("Le fichier de sauvegarde est vide.");
  if (text.length > MAX_BACKUP_BYTES) throw new BackupError("La sauvegarde dépasse la taille maximale de 100 Mo.");
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new BackupError("Ce fichier n’est pas un JSON valide.");
  }
  if (!backup || typeof backup !== "object" || backup.application !== "Viniflow" || backup.formatVersion !== BACKUP_FORMAT_VERSION || !isTimestamp(backup.exportedAt) || !Array.isArray(backup.wines)) {
    throw new BackupError("Ce fichier n’est pas une sauvegarde Viniflow reconnue.");
  }
  if (backup.wines.length > MAX_BACKUP_WINES) throw new BackupError("La sauvegarde contient plus de 10 000 fiches.");
  const ids = new Set();
  return backup.wines.map((record, index) => {
    const wine = normalizeImportedWine(record, index, now);
    if (ids.has(wine.id)) throw new BackupError(`La sauvegarde contient plusieurs fiches avec l’identifiant de la fiche ${index + 1}.`);
    ids.add(wine.id);
    return wine;
  });
}

export function mergeWines(existingWines, importedWines) {
  const ids = new Set(existingWines.map((wine) => wine.id));
  const added = [];
  let skipped = 0;
  importedWines.forEach((wine) => {
    if (ids.has(wine.id)) {
      skipped += 1;
      return;
    }
    ids.add(wine.id);
    added.push(wine);
  });
  return { added, skipped, wines: [...existingWines, ...added] };
}
