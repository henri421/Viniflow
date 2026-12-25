export const SHARE_CACHE = "viniflow-shares";
const SHARE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function shareStorageKey(id, baseUrl) {
  if (!SHARE_ID_PATTERN.test(String(id ?? ""))) throw new Error("Identifiant de partage invalide.");
  return new URL(`./share/${id}`, baseUrl).href;
}

export async function readSharedText(id, baseUrl, cacheStorage = caches) {
  const cache = await cacheStorage.open(SHARE_CACHE);
  const key = shareStorageKey(id, baseUrl);
  const response = await cache.match(key);
  if (!response) return null;
  try {
    const text = await response.text();
    return text.replace(/\r\n?/g, "\n").trim().slice(0, 4000);
  } finally {
    await cache.delete(key);
  }
}
