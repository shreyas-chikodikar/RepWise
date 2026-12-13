import { storageHelp } from "../application/storage";
import { repository } from "../data/repository";
import type { WorkerReply, WorkerRequest } from "./protocol";

interface Status {
  state: "development" | "checking" | "ready" | "unavailable";
  update: boolean;
  busy: boolean;
  draft?: boolean;
  message: string;
  blocked?: string;
}
let status: Status = {
  state: import.meta.env.PROD ? "checking" : "development",
  update: false,
  busy: false,
  message: "",
};
const listeners = new Set<() => void>();
export const getStatus = () => status;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function publish(changes: Partial<Status>) {
  status = { ...status, ...changes };
  for (const listener of listeners) listener();
}

function message(worker: ServiceWorker, command: WorkerRequest): Promise<WorkerReply> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("No worker response"));
    }, 10000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data);
    };
    worker.postMessage(command, [channel.port2]);
  });
}

let registration: ServiceWorkerRegistration | undefined;
let checking = 0;
const reconnect = "Connect to the internet and check again to finish downloading the app.";
async function verify(repair = false) {
  const worker = navigator.serviceWorker.controller;
  if (!worker || status.busy) return;
  const id = ++checking;
  let result: WorkerReply;
  try {
    result = await message(worker, repair ? "REPAIR" : "CHECK");
  } catch {
    if (id === checking) publish({ state: "unavailable", message: reconnect });
    return;
  }
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  const update = !!registration?.waiting || !!result.staged;
  const matching = script && new URL(script.src).pathname === result.entry;
  if (result.status !== "ready" || !matching) {
    if (id === checking)
      publish({
        state: "unavailable",
        message:
          result.status !== "ready" ? reconnect : "Reload RepWise to check the installed version.",
        update,
      });
    return;
  }
  try {
    const { draft } = await repository.checkStorage();
    if (id === checking)
      publish({
        state: "ready",
        draft,
        message: "",
        update,
        blocked: draft ? "Finish or discard your saved workout before updating." : undefined,
      });
  } catch (error) {
    if (id === checking) publish({ state: "unavailable", message: storageHelp(error), update });
  }
}

function watch(worker: ServiceWorker) {
  function changed() {
    if (worker.state === "installed" && navigator.serviceWorker.controller)
      publish({ update: true });
    if (worker.state === "activated") void verify();
    if (worker.state === "redundant" && !navigator.serviceWorker.controller)
      publish({ state: "unavailable", message: reconnect });
  }
  worker.addEventListener("statechange", changed);
  changed();
}

async function register() {
  try {
    const sw = navigator.serviceWorker;
    const existing = await sw.getRegistration("/");
    if (!existing?.active)
      registration = await sw.register("/sw.js", { scope: "/", updateViaCache: "none" });
    else registration = existing;
    const reg = registration;
    reg.onupdatefound = () => {
      if (reg.installing) watch(reg.installing);
    };
    if (reg.installing) watch(reg.installing);
    if (reg.waiting) publish({ update: true });
    if (sw.controller) await verify();
    else if (reg.active?.state === "activated")
      publish({ state: "unavailable", message: "Reload RepWise to finish offline setup." });
    if (existing?.active && navigator.onLine) await reg.update().catch(() => undefined);
  } catch {
    publish({ state: "unavailable", message: reconnect });
  }
}

export function startOffline() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) {
    publish({
      state: "unavailable",
      message: "Offline access needs HTTPS or localhost and a browser with service workers.",
    });
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => void verify());
  window.addEventListener("focus", () => void verify());
  window.addEventListener("online", () => void verify(true));
  window.addEventListener("offline", () => void verify());
  void register();
}

export async function retryOffline() {
  if (status.busy || !("serviceWorker" in navigator)) return;
  publish({ state: "checking", message: "", blocked: undefined });
  if (!navigator.serviceWorker.controller) {
    await register();
    return;
  }
  await verify(true);
  if (navigator.onLine) await registration?.update().catch(() => undefined);
}

export async function applyUpdate() {
  const worker = registration?.waiting ?? navigator.serviceWorker.controller;
  if (!worker || status.busy) return;
  ++checking;
  publish({ busy: true, blocked: undefined });
  try {
    const { draft } = await repository.checkStorage();
    const result = draft ? { status: "draft" } : await message(worker, "APPLY");
    if (result.status === "applied") {
      if (worker.state !== "activated") {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("Update pending")), 10000);
          worker.addEventListener("statechange", () => {
            if (worker.state === "activated") {
              clearTimeout(timer);
              resolve();
            }
          });
        });
      }
      window.location.reload();
      return;
    }
    const blocked =
      result.status === "tabs"
        ? "Close other RepWise tabs, then try again."
        : result.status === "draft"
          ? "Finish or discard your saved workout before updating."
          : "Couldn’t apply this update. Check your connection and try again.";
    publish({ busy: false, blocked, draft: result.status === "draft" });
  } catch (error) {
    publish({ busy: false, blocked: storageHelp(error) });
  }
}
