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
  const payload = {
    format: "repwise-backup",
    formatVersion: 1,
    schemaVersion,
    exportId: crypto.randomUUID(),
    exportedAt: new Date().toISOString(),
    counts: {
      control: records.control.length,
      templates: records.templates.length,
      sessions: records.sessions.length,
      measurements: records.measurements.length,
    },
    records,
  };

  return { ...payload, checksum: await digest(payload) };
}

export async function digest(value: unknown) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function downloadBackup(store: Repository) {
  const file = await createBackup(store);
  download(
    JSON.stringify(file, null, 2),
    "application/json",
    `RepWise-${file.exportedAt.replaceAll(":", "-")}.json`,
  );
  return file;
}

export function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
