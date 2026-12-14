import { describe, it, expect, vi } from "vitest";
import { webcrypto } from "node:crypto";
import {
  createArchive,
  extractArchive,
  sha256,
  sampleFiles,
  toBase64,
  verifyArchive,
  compareFiles,
  retainBackups,
  archiveName,
  nextCron,
  validateCron,
  cloudSafeState,
  emptyWorkspace,
  type Backup,
} from "@/lib/backup-engine";
vi.stubGlobal("crypto", webcrypto);
async function backup(): Promise<Backup> {
  const files = sampleFiles();
  const bytes = createArchive(files);
  return {
    id: "test",
    name: "backup_project.tar.gz",
    source: "project",
    destination: "/home/user/backups",
    created: "2026-12-14T02:00:00.000Z",
    size: bytes.length,
    hash: await sha256(bytes),
    archive: toBase64(bytes),
    files,
    status: "pending",
  };
}
describe("UnixGuard real byte operations", () => {
  it("restores every sample file byte-for-byte from a real TAR.GZ archive", () => {
    const files = sampleFiles();
    expect(extractArchive(createArchive(files))).toEqual(files);
  });
  it("computes a real known SHA-256 checksum", async () => {
    expect(await sha256(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("verifies checksum, structure and the seven sample files with exit 0", async () => {
    const r = await verifyArchive(await backup());
    expect(r).toMatchObject({
      checksum: true,
      structure: true,
      restored: 7,
      identical: 7,
      modified: 0,
      missing: 0,
      exit: 0,
    });
  });
  it("detects modified archive bytes and exits with 3", async () => {
    const b = await backup();
    const changed = createArchive(b.files);
    changed[0] = 0;
    b.archive = toBase64(changed);
    const r = await verifyArchive(b);
    expect(r).toMatchObject({ checksum: false, structure: false, exit: 3 });
    expect(r.actual).not.toBe(b.hash);
  });
  it("warns about a current source change without claiming checksum failure", async () => {
    const b = await backup();
    const current = b.files.map((f, i) =>
      i === 0 ? { ...f, data: toBase64(new TextEncoder().encode("changed")) } : f,
    );
    expect(await verifyArchive(b, current)).toMatchObject({
      checksum: true,
      structure: true,
      identical: 6,
      modified: 1,
      exit: 0,
    });
  });
  it("counts missing and extra files independently", () => {
    expect(
      compareFiles(
        [
          { path: "a", data: "AA==" },
          { path: "extra", data: "AA==" },
        ],
        [
          { path: "a", data: "AQ==" },
          { path: "missing", data: "AA==" },
        ],
      ),
    ).toEqual({ identical: 0, modified: 1, missing: 1, extra: 1 });
  });
  it("keeps newest three and deletes older records", async () => {
    const b = await backup();
    const all = Array.from({ length: 5 }, (_, i) => ({
      ...b,
      id: String(i),
      created: `2026-12-${10 + i}T02:00:00.000Z`,
    }));
    const result = retainBackups(all, 3);
    expect(result.retained.map((b) => b.id)).toEqual(["4", "3", "2"]);
    expect(result.deleted.map((b) => b.id)).toEqual(["1", "0"]);
  });
  it("never sends uploaded archives, original bytes, or private logs to Cloud", async () => {
    const b = await backup();
    const uploaded = {
      ...b,
      id: "private",
      name: "backup_uploaded",
      ephemeral: true,
      files: [{ path: "secret.txt", data: "c2VjcmV0" }],
    };
    const state = {
      ...emptyWorkspace(),
      backups: [b, uploaded],
      logs: [
        { id: "1", time: "now", level: "INFO" as const, text: "[private] sensitive operation" },
        { id: "2", time: "now", level: "INFO" as const, text: "backup_uploaded was removed" },
        { id: "3", time: "now", level: "PASS" as const, text: "Sample backup verified" },
      ],
    };
    const safe = cloudSafeState(state);
    expect(safe.backups).toEqual([b]);
    expect(safe.logs.map((l) => l.id)).toEqual(["3"]);
    expect(JSON.stringify(safe)).not.toContain("secret.txt");
    expect(state.backups).toHaveLength(2);
  });
  it("uses the requested timestamp naming convention", () => {
    expect(archiveName("project", new Date("2026-12-14T02:00:00Z"))).toBe(
      "backup_project_20261214_020000.tar.gz",
    );
  });
  it("rejects unsafe archive paths", () => {
    expect(() => createArchive([{ path: "../private", data: "AA==" }])).toThrow();
  });
  it("generates the next daily 2 AM execution", () => {
    const now = new Date(2026, 11, 14, 1, 30);
    const next = nextCron(["0", "2", "*", "*", "*"], now);
    expect(next?.getHours()).toBe(2);
    expect(next?.getDate()).toBe(14);
  });
  it("validates cron ranges and supports step values", () => {
    expect(validateCron(["60", "2", "*", "*", "*"])).toBe(false);
    expect(validateCron(["*/15", "2-5", "*", "*", "1,3"])).toBe(true);
    expect(validateCron(["*", "*", "*", "*", "7"])).toBe(false);
  });
});
