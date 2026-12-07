import type { Draft } from "./model";

export type Backup = { draft: Draft; version?: number; postId?: string; clientId: string; publishedOn: string; changedAt: number };

let connection: Promise<IDBDatabase> | undefined;
function db() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("blog-riko-drafts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("drafts");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  }).catch((error) => { connection = undefined; throw error; });
  return connection;
}

export async function loadBackup(key: string) {
  const store = (await db()).transaction("drafts", "readonly").objectStore("drafts");
  return new Promise<Backup | undefined>((resolve, reject) => {
    const read = store.get(key);
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
}

export async function storeBackup(key: string, value?: Backup) {
  const tx = (await db()).transaction("drafts", "readwrite");
  const store = tx.objectStore("drafts");
  if (value) store.put(value, key);
  else store.delete(key);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
