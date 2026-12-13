/// <reference lib="webworker" />

import { PrecacheController, type PrecacheEntry } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { databaseName, type WorkerReply, type WorkerRequest } from "./protocol";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: PrecacheEntry[] };

const entries = self.__WB_MANIFEST;
const prefix = "repwise-shell-";
const pointer = "/.repwise-current";
const metadata = "repwise-versions";
const origin = self.location.origin;
// Isolate each install, including changes to non-hashed icons and the manifest.
const version = crypto.subtle
  .digest("SHA-256", new TextEncoder().encode(JSON.stringify(entries)))
  .then(
    (bytes) =>
      prefix + Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join(""),
  );

interface Shell {
  name: string;
  files: { path: string; key: string; integrity: string }[];
}
async function build() {
  const name = await version;
  const precache = new PrecacheController({ cacheName: name });
  precache.addToCacheList(entries);
  const files = Array.from(precache.getURLsToCacheKeys(), ([url, key]) => ({
    path: new URL(url).pathname,
    key,
    integrity: precache.getIntegrityForCacheKey(key) ?? "",
  }));
  return { precache, shell: { name, files } };
}

async function current(): Promise<Shell | undefined> {
  const response = await (await caches.open(metadata)).match(pointer);
  return response?.json();
}

async function select(shell: Shell) {
  await (await caches.open(metadata)).put(pointer, Response.json(shell));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const { precache } = await build();
      await precache.install(event);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const { shell } = await build();
      // Browsers can activate a waiting worker when the last window closes.
      // Keep serving the previous shell until a user accepts the new build.
      const previous = await current();
      if (!previous) {
        await select(shell);
        await self.clients.claim();
      }
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith(prefix) && n !== shell.name && n !== previous?.name)
          .map((n) => caches.delete(n)),
      );
    })(),
  );
});

async function complete(shell: Shell, repair = false) {
  const cache = await caches.open(shell.name);
  for (const file of shell.files) {
    if (await cache.match(file.key)) continue;
    if (!repair || !file.integrity) return false;
    const response = await fetch(file.path, { cache: "reload", integrity: file.integrity });
    if (!response.ok) return false;
    await cache.put(file.key, response);
  }
  return true;
}

// Check the live pointer again even if the requesting tab's view is stale.
// Never create, upgrade or write the app database in a service worker.
function hasDraft(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction(["control", "sessions"]);
        const state = tx.objectStore("control").get("local");
        const count = tx.objectStore("sessions").index("status").count("draft");
        tx.oncomplete = () => resolve(state.result?.openSessionId !== null || count.result > 0);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

async function respond(command: WorkerRequest, source: string): Promise<WorkerReply> {
  const { shell } = await build();
  let active = await current();
  if (command === "APPLY") {
    if (!(await complete(shell))) return { status: "missing" };
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.some((c) => c.id !== source && c.url.startsWith(self.registration.scope)))
      return { status: "tabs" };
    if (await hasDraft()) return { status: "draft" };
    await select(shell);
    await self.skipWaiting();
    return { status: "applied" };
  }
  if (!active && command === "REPAIR" && !(await hasDraft()) && (await complete(shell, true))) {
    await select(shell);
    active = shell;
  }
  if (!active) return { status: "missing" };
  return {
    status: (await complete(active, command === "REPAIR")) ? "ready" : "missing",
    staged: active.name !== shell.name,
    entry: active.files.find((f) => f.path.endsWith(".js") && f.path.startsWith("/assets/index-"))
      ?.path,
  };
}

self.addEventListener("message", (event) => {
  const port = event.ports[0];
  const source = event.source;
  if (!port || !source || !("id" in source) || !["CHECK", "REPAIR", "APPLY"].includes(event.data))
    return;
  event.waitUntil(
    respond(event.data, source.id).then(
      (result) => port.postMessage(result),
      () => port.postMessage({ status: "error" }),
    ),
  );
});

registerRoute(
  ({ url, request }) =>
    url.origin === origin &&
    (request.mode === "navigate" ||
      url.pathname.startsWith("/assets/") ||
      url.pathname.endsWith(".png") ||
      url.pathname === "/manifest.webmanifest"),
  async ({ request, url }) => {
    const active = await current();
    const path = request.mode === "navigate" ? "/index.html" : url.pathname;
    const file = active?.files.find((f) => f.path === path);
    if (active && file) {
      const cached = await caches.match(file.key, { cacheName: active.name });
      if (cached) return cached;
    }
    return fetch(request);
  },
);
