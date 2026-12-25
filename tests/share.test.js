import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import vm from "node:vm";
import { readSharedText, SHARE_CACHE, shareStorageKey } from "../public/js/share.js";

const workerSource = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const currentCache = workerSource.match(/const CACHE = "([^"]+)"/)[1];

function createCacheStorage() {
  const stores = new Map();
  const keyOf = (key) => (typeof key === "string" ? key : key.url);
  return {
    stores,
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async put(key, response) { store.set(keyOf(key), response); },
        async match(key) { return store.get(keyOf(key)); },
        async delete(key) { return store.delete(keyOf(key)); }
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
}

function loadWorker(cacheStorage, scope = "https://viniflow.test/") {
  const listeners = {};
  const self = {
    location: { origin: new URL(scope).origin },
    registration: { scope },
    clients: { claim() {} },
    skipWaiting() {},
    addEventListener(type, listener) { listeners[type] = listener; }
  };
  vm.runInNewContext(workerSource, {
    self,
    caches: cacheStorage,
    URL,
    Response,
    FormData,
    Request,
    crypto: { randomUUID },
    fetch: async () => { throw new Error("Réseau inattendu"); }
  });
  return listeners;
}

async function postShare(listeners, path, values, scope = "https://viniflow.test/") {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  const request = new Request(new URL(path, scope), { method: "POST", body: form });
  let pending = null;
  listeners.fetch({ request, respondWith(value) { pending = value; } });
  return pending ? await pending : null;
}

test("reçoit un texte partagé puis le lit et le supprime sans l’exposer dans l’URL", async () => {
  const storage = createCacheStorage();
  const listeners = loadWorker(storage);
  const response = await postShare(listeners, "/share-target", { text: "Domaine Huet\r\nVouvray Le Mont Sec\r\n2022" });
  assert.equal(response.status, 303);
  const redirect = new URL(response.headers.get("location"));
  assert.equal(redirect.pathname, "/");
  assert.equal(redirect.hash, "#nouveau");
  assert.equal(redirect.searchParams.has("text"), false);
  assert.equal(response.headers.get("location").includes("Domaine"), false);
  const id = redirect.searchParams.get("share");
  assert.ok(id);
  assert.equal(await readSharedText(id, redirect.href, storage), "Domaine Huet\nVouvray Le Mont Sec\n2022");
  assert.equal(await readSharedText(id, redirect.href, storage), null);
});

test("respecte le sous-dossier de GitHub Pages", async () => {
  const scope = "https://viniflow.test/Viniflow/";
  const storage = createCacheStorage();
  const listeners = loadWorker(storage, scope);
  const response = await postShare(listeners, "./share-target", { text: "Chevalier-Montrachet 2021" }, scope);
  const redirect = new URL(response.headers.get("location"));
  assert.equal(redirect.pathname, "/Viniflow/");
  const id = redirect.searchParams.get("share");
  assert.equal(await readSharedText(id, redirect.href, storage), "Chevalier-Montrachet 2021");
});

test("utilise le titre si le texte est absent et ignore les partages vides", async () => {
  const storage = createCacheStorage();
  const listeners = loadWorker(storage);
  const response = await postShare(listeners, "/share-target", { title: "  Romanée-Conti  ", text: "" });
  const redirect = new URL(response.headers.get("location"));
  const id = redirect.searchParams.get("share");
  assert.equal(await readSharedText(id, redirect.href, storage), "Romanée-Conti");
  const empty = await postShare(listeners, "/share-target", { text: "   " });
  assert.equal(new URL(empty.headers.get("location")).hash, "#scanner");
});

test("ignore les routes étrangères et valide les identifiants de partage", async () => {
  const storage = createCacheStorage();
  const listeners = loadWorker(storage);
  let handled = false;
  listeners.fetch({
    request: new Request("https://viniflow.test/autre", { method: "POST" }),
    respondWith() { handled = true; }
  });
  assert.equal(handled, false);
  await assert.rejects(readSharedText("invalide", "https://viniflow.test/", storage), /invalide/);
  const id = "123e4567-e89b-42d3-a456-426614174000";
  assert.equal(
    shareStorageKey(id, "https://viniflow.test/Viniflow/?share=x#nouveau"),
    `https://viniflow.test/Viniflow/share/${id}`
  );
});

test("conserve les textes en attente lors du nettoyage des anciens caches", async () => {
  const storage = createCacheStorage();
  await storage.open(SHARE_CACHE);
  await storage.open(currentCache);
  await storage.open("viniflow-shell-ancien");
  const listeners = loadWorker(storage);
  let pending = null;
  listeners.activate({ waitUntil(value) { pending = value; } });
  await pending;
  assert.deepEqual([...storage.stores.keys()].sort(), [SHARE_CACHE, currentCache].sort());
});
