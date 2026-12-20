import test from "node:test";
import assert from "node:assert/strict";

test("saveWines groupe les écritures dans une transaction et saveWine reste compatible", async () => {
  const transactions = [];
  const database = {
    objectStoreNames: { contains: () => true },
    transaction(name, mode) {
      const transaction = {
        name,
        mode,
        wines: [],
        objectStore() {
          return {
            put: (wine) => transaction.wines.push(wine)
          };
        }
      };
      transactions.push(transaction);
      queueMicrotask(() => transaction.oncomplete?.());
      return transaction;
    }
  };
  globalThis.indexedDB = {
    open() {
      const request = {};
      queueMicrotask(() => {
        request.result = database;
        request.onsuccess?.();
      });
      return request;
    }
  };
  const { saveWine, saveWines } = await import("../public/js/db.js");
  const wines = [{ id: "vin-1" }, { id: "vin-2" }];
  assert.deepEqual(await saveWines(wines), wines);
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].mode, "readwrite");
  assert.deepEqual(transactions[0].wines, wines);
  assert.deepEqual(await saveWine({ id: "vin-3" }), { id: "vin-3" });
  assert.equal(transactions.length, 2);
  assert.deepEqual(transactions[1].wines, [{ id: "vin-3" }]);
});
