import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";
export type SourceFile = { path: string; data: string };
export type Verification = {
  expected: string;
  actual: string;
  checksum: boolean;
  structure: boolean;
  restored: number;
  identical: number;
  modified: number;
  missing: number;
  extra: number;
  exit: 0 | 1 | 3;
  entries: string[];
  error: string;
};
export type Backup = {
  id: string;
  name: string;
  source: string;
  destination: string;
  created: string;
  size: number;
  hash: string;
  archive: string;
  files: SourceFile[];
  status: "pending" | "verified" | "failed";
  result?: Verification;
  ephemeral?: boolean;
};
export type Log = {
  id: string;
  time: string;
  level: "INFO" | "PASS" | "FAIL" | "WARN" | "ERROR";
  text: string;
};
export type Settings = {
  source: string;
  destination: string;
  keep: number;
  naming: string;
  autoVerify: boolean;
  compare: boolean;
};
export type Workspace = {
  backups: Backup[];
  logs: Log[];
  settings: Settings;
  cron: string[];
  schedule: boolean;
  executions: string[];
  totalCreated: number;
};
export const emptyWorkspace = (): Workspace => ({
  backups: [],
  logs: [],
  settings: {
    source: "project",
    destination: "/home/user/backups",
    keep: 5,
    naming: "backup_{directory}_{timestamp}.tar.gz",
    autoVerify: true,
    compare: true,
  },
  cron: ["0", "2", "*", "*", "*"],
  schedule: false,
  executions: [],
  totalCreated: 0,
});
export const toBase64 = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
export const fromBase64 = (s: string): Uint8Array =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function sampleFiles(source = "project"): SourceFile[] {
  return [
    [
      "documents/requirements.txt",
      "UnixGuard — BCS515C\nAutomated backup and integrity verification.\n",
    ],
    ["documents/notes.md", "# Project notes\nBackup, verify, restore, retain.\n"],
    ["source/backup.sh", '#!/bin/bash\nset -e\ntar -czf "$2/backup.tar.gz" "$1"\n'],
    ["source/verify.sh", '#!/bin/bash\nsha256sum -c "$1.sha256"\ntar -tzf "$1"\n'],
    ["reports/status.txt", "All project modules ready for demonstration.\n"],
    ["data.csv", "id,module,status\n1,backup,ready\n2,verification,ready\n3,restore,ready\n"],
    ["README.txt", "UnixGuard sample project\nThese files are safe demonstration data.\n"],
  ].map(([path, text]) => ({ path: `${source}/${path}`, data: toBase64(strToU8(text ?? "")) }));
}
const safePath = (p: string) =>
  !p.startsWith("/") && !p.split("/").includes("..") && !p.includes("\\") && p.length <= 100;
function put(header: Uint8Array, offset: number, length: number, text: string) {
  header.set(strToU8(text).slice(0, length), offset);
}
export function createArchive(files: SourceFile[]): Uint8Array {
  if (!files.length) throw new Error("Source directory is empty or does not exist.");
  const chunks: Uint8Array[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    if (!safePath(file.path) || seen.has(file.path))
      throw new Error("File paths must be unique, relative, and no longer than 100 characters.");
    seen.add(file.path);
    const data = fromBase64(file.data);
    const header = new Uint8Array(512);
    put(header, 0, 100, file.path);
    put(header, 100, 8, "0000644\0");
    put(header, 108, 8, "0000000\0");
    put(header, 116, 8, "0000000\0");
    put(header, 124, 12, data.length.toString(8).padStart(11, "0") + "\0");
    put(header, 136, 12, "00000000000\0");
    header.fill(32, 148, 156);
    header[156] = 48;
    put(header, 257, 6, "ustar\0");
    put(header, 263, 2, "00");
    const sum = header.reduce((a, b) => a + b, 0);
    put(header, 148, 8, sum.toString(8).padStart(6, "0") + "\0 ");
    chunks.push(header, data, new Uint8Array((512 - (data.length % 512)) % 512));
  }
  chunks.push(new Uint8Array(1024));
  const tar = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    tar.set(c, offset);
    offset += c.length;
  }
  return gzipSync(tar, { mtime: 0 });
}
export function extractArchive(archive: Uint8Array): SourceFile[] {
  const tar = gunzipSync(archive);
  const files: SourceFile[] = [];
  let offset = 0;
  let ended = false;
  while (offset + 512 <= tar.length) {
    const header = tar.slice(offset, offset + 512);
    if (header.every((x) => x === 0)) {
      ended = true;
      break;
    }
    const read = (o: number, n: number) =>
      strFromU8(header.slice(o, o + n))
        .replace(/\0.*$/s, "")
        .trim();
    const path = read(0, 100);
    const size = parseInt(read(124, 12), 8);
    const stored = parseInt(read(148, 8), 8);
    const copy = header.slice();
    copy.fill(32, 148, 156);
    if (
      !safePath(path) ||
      copy.reduce((a, b) => a + b, 0) !== stored ||
      !Number.isFinite(size) ||
      size < 0 ||
      offset + 512 + size > tar.length
    )
      throw new Error("Invalid TAR header or truncated archive.");
    if (header[156] !== 48 && header[156] !== 0) throw new Error("Unsupported archive entry type.");
    if (files.some((f) => f.path === path)) throw new Error("Duplicate archive entry.");
    files.push({ path, data: toBase64(tar.slice(offset + 512, offset + 512 + size)) });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  if (!ended || !files.length) throw new Error("Archive has no readable entries or end marker.");
  return files;
}
export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function compareFiles(restored: SourceFile[], current: SourceFile[]) {
  const r = new Map(restored.map((f) => [f.path, f.data]));
  const c = new Map(current.map((f) => [f.path, f.data]));
  let identical = 0,
    modified = 0,
    missing = 0,
    extra = 0;
  for (const [path, data] of c) {
    if (!r.has(path)) missing++;
    else if (r.get(path) === data) identical++;
    else modified++;
  }
  for (const path of r.keys()) if (!c.has(path)) extra++;
  return { identical, modified, missing, extra };
}
export async function verifyArchive(backup: Backup, current = backup.files): Promise<Verification> {
  const bytes = fromBase64(backup.archive);
  const actual = await sha256(bytes);
  let restored: SourceFile[] = [];
  let structure = true;
  let error = "";
  try {
    restored = extractArchive(bytes);
  } catch (e) {
    structure = false;
    error = e instanceof Error ? e.message : "Unreadable archive";
  }
  const comparison = compareFiles(restored, current);
  const checksum = actual === backup.hash;
  return {
    expected: backup.hash,
    actual,
    checksum,
    structure,
    restored: restored.length,
    ...comparison,
    exit: checksum && structure ? 0 : 3,
    entries: restored.map((f) => f.path),
    error,
  };
}
export function retainBackups(backups: Backup[], keep: number) {
  if (!Number.isInteger(keep) || keep < 1 || keep > 50)
    throw new Error("Retention must be between 1 and 50.");
  const sorted = [...backups].sort((a, b) => b.created.localeCompare(a.created));
  return { retained: sorted.slice(0, keep), deleted: sorted.slice(keep) };
}
export function archiveName(
  source: string,
  date: Date,
  pattern = "backup_{directory}_{timestamp}.tar.gz",
) {
  const stamp = date.toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
  return pattern
    .replaceAll("{directory}", source.replace(/[^a-zA-Z0-9_-]/g, "_"))
    .replaceAll("{timestamp}", stamp);
}
function fieldMatches(field: string, value: number, min: number, max: number): boolean {
  return field.split(",").some((part) => {
    const [base, stepText] = part.split("/");
    const step = stepText ? Number(stepText) : 1;
    if (!Number.isInteger(step) || step < 1) return false;
    let start = min,
      end = max;
    if (base !== "*") {
      const range = (base ?? "").split("-").map(Number);
      start = range[0] ?? NaN;
      end = range[1] ?? start;
    }
    return value >= start && value <= end && (value - start) % step === 0;
  });
}
export function validateCron(fields: string[]): boolean {
  const limits = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 6],
  ];
  return (
    fields.length === 5 &&
    fields.every((f, i) =>
      f.split(",").every((p) => {
        if (!/^(\*|\d+(-\d+)?)(\/\d+)?$/.test(p)) return false;
        const [base, step] = p.split("/");
        if (step && (+step < 1 || +step > 60)) return false;
        if (base === "*") return true;
        const nums = (base ?? "").split("-").map(Number);
        const [min, max] = limits[i] ?? [0, 0];
        return (
          nums.every((n) => n >= (min ?? 0) && n <= (max ?? 0)) &&
          (nums.length < 2 || (nums[0] ?? 0) <= (nums[1] ?? 0))
        );
      }),
    )
  );
}
export function nextCron(fields: string[], now = new Date()): Date | null {
  if (!validateCron(fields)) return null;
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  for (let i = 0; i < 527040; i++) {
    const dom = fieldMatches(fields[2] ?? "*", d.getDate(), 1, 31);
    const dow = fieldMatches(fields[4] ?? "*", d.getDay(), 0, 6);
    const day = fields[2] === "*" || fields[4] === "*" ? dom && dow : dom || dow;
    if (
      fieldMatches(fields[0] ?? "*", d.getMinutes(), 0, 59) &&
      fieldMatches(fields[1] ?? "*", d.getHours(), 0, 23) &&
      day &&
      fieldMatches(fields[3] ?? "*", d.getMonth() + 1, 1, 12)
    )
      return d;
    d.setMinutes(d.getMinutes() + 1);
  }
  return null;
}
export function formatSize(n: number) {
  return n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1048576).toFixed(2)} MB`;
}
export function download(bytes: Uint8Array, name: string, type = "application/gzip") {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function cloudSafeState(state: Workspace): Workspace {
  const names = state.backups.filter((b) => b.ephemeral).map((b) => b.name);
  return {
    ...state,
    backups: state.backups.filter((b) => !b.ephemeral),
    logs: state.logs.filter(
      (l) => !l.text.startsWith("[private]") && !names.some((name) => l.text.includes(name)),
    ),
  };
}
