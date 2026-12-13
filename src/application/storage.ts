import type { Repository } from "../data/repository";

export function storageHelp(error: unknown) {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  switch (name) {
    case "QuotaExceededError":
      return "Storage is full. Free space on this device and retry. Keep RepWise site data.";
    case "SecurityError":
    case "MissingAPIError":
    case "InvalidStateError":
      return "Allow site storage in this browser and try again.";
    case "VersionError":
      return "Open a compatible version of RepWise to access this data.";
    default:
      return "Check browser storage and try again. Your local records haven’t been reset.";
  }
}

export async function createBackup(store: Repository) {
  const { schemaVersion, records } = await store.snapshot();
  return {
    format: "repwise-backup",
    formatVersion: 1,
    schemaVersion,
    exportId: crypto.randomUUID(),
    exportedAt: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(records).map(([key, rows]) => [key, rows.length])),
    records,
  };
}

export async function downloadBackup(store: Repository) {
  const backup = await createBackup(store);
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `RepWise-${backup.exportedAt.replaceAll(":", "-")}.json`;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
