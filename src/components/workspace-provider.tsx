import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useSuspenseQuery, useMutation, useQueryClient, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWorkspace, saveWorkspace } from "@/lib/workspace.functions";
import {
  type Workspace,
  type Backup,
  type SourceFile,
  type Verification,
  type Log,
  sampleFiles,
  createArchive,
  toBase64,
  sha256,
  archiveName,
  verifyArchive,
  retainBackups,
  fromBase64,
  nextCron,
  cloudSafeState,
} from "@/lib/backup-engine";
export const workspaceOptions = () =>
  queryOptions({ queryKey: ["workspace"], queryFn: () => getWorkspace(), staleTime: Infinity });
type Context = {
  state: Workspace;
  busy: boolean;
  progress: string;
  notice: string;
  setNotice: (s: string) => void;
  commit: (s: Workspace) => Promise<void>;
  create: (
    source?: string,
    files?: SourceFile[],
    keep?: number,
    ephemeral?: boolean,
    destination?: string,
  ) => Promise<Backup | null>;
  verify: (b: Backup, current?: SourceFile[]) => Promise<Verification | null>;
  corrupt: (b: Backup) => Promise<void>;
  cleanup: (keep: number) => Promise<string[]>;
  demo: () => Promise<void>;
  runJob: () => Promise<void>;
};
const WorkspaceContext = createContext<Context | null>(null);
export function makeLog(level: Log["level"], text: string): Log {
  return { id: crypto.randomUUID(), time: new Date().toISOString(), level, text };
}
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { data: state } = useSuspenseQuery(workspaceOptions());
  const qc = useQueryClient();
  const save = useServerFn(saveWorkspace);
  const mutation = useMutation({ mutationFn: save });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const commit = async (next: Workspace) => {
    const safe = cloudSafeState(next);
    await mutation.mutateAsync({ data: safe });
    qc.setQueryData(["workspace"], next);
  };
  const guarded = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setNotice("");
    try {
      return await fn();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Operation failed.");
      return null;
    } finally {
      setBusy(false);
      setProgress("");
    }
  };
  const build = async (
    source: string,
    files: SourceFile[],
    keep: number,
    base: Workspace,
    ephemeral = false,
  ) => {
    setProgress("Checking source directory…");
    if (!files.length) throw new Error("Select a source with files.");
    setProgress("Creating compressed TAR.GZ archive…");
    const bytes = createArchive(files);
    setProgress("Computing SHA-256 checksum…");
    const hash = await sha256(bytes);
    const date = new Date();
    const b: Backup = {
      id: crypto.randomUUID(),
      name: archiveName(source, date, base.settings.naming),
      source,
      destination: base.settings.destination,
      created: date.toISOString(),
      size: bytes.length,
      hash,
      archive: toBase64(bytes),
      files,
      status: "pending",
      ephemeral,
    };
    const logs = [
      makeLog("INFO", `Browser operation: tar -czf ${b.name} ${source} (${files.length} files)`),
      makeLog("PASS", `SHA-256 generated from ${bytes.length} archive bytes`),
    ];
    if (base.settings.autoVerify) {
      setProgress("Verifying archive and restored files…");
      b.result = await verifyArchive(b);
      b.status = b.result.exit === 0 ? "verified" : "failed";
      logs.push(
        makeLog(
          b.status === "verified" ? "PASS" : "FAIL",
          `${b.name}: checksum + structure verified; ${b.result.identical} files compared`,
        ),
      );
    }
    const retention = retainBackups([b, ...base.backups], keep);
    logs.push(
      ...retention.deleted.map((old) =>
        makeLog(
          "INFO",
          `${old.ephemeral ? "[private] " : ""}Retention: removed ${old.name} and its .sha256 record`,
        ),
      ),
    );
    return {
      backup: b,
      next: {
        ...base,
        backups: retention.retained,
        logs: [
          ...logs.reverse().map((l) => (ephemeral ? { ...l, text: "[private] " + l.text } : l)),
          ...base.logs,
        ].slice(0, 300),
        totalCreated: base.totalCreated + 1,
      },
    };
  };
  const create = async (
    source = state.settings.source,
    files = sampleFiles(source),
    keep = state.settings.keep,
    ephemeral = false,
    destination = state.settings.destination,
  ) =>
    guarded(async () => {
      const { backup, next } = await build(
        source,
        files,
        keep,
        { ...state, settings: { ...state.settings, destination } },
        ephemeral,
      );
      setProgress("Saving backup and applying retention…");
      await commit({ ...next, settings: state.settings });
      setNotice(`Backup created: ${backup.name}`);
      return backup;
    });
  const verify = async (b: Backup, current?: SourceFile[]) =>
    guarded(async () => {
      setProgress("Hashing, reading TAR headers, and comparing restored bytes…");
      const result = await verifyArchive(b, current);
      const next = {
        ...b,
        result,
        status: result.exit === 0 ? ("verified" as const) : ("failed" as const),
      };
      await commit({
        ...state,
        backups: state.backups.map((x) => (x.id === b.id ? next : x)),
        logs: [
          makeLog(
            result.exit === 0 ? "PASS" : "FAIL",
            `${b.ephemeral ? "[private] " : ""}Browser verification: ${b.name}; exit ${result.exit}; ${result.identical} identical, ${result.modified} modified, ${result.missing} missing`,
          ),
          ...state.logs,
        ].slice(0, 300),
      });
      setNotice(
        result.exit === 0
          ? "VERIFICATION SUCCESSFUL · Exit status 0"
          : "VERIFICATION FAILED · Exit status 3",
      );
      return result;
    });
  const corrupt = async (b: Backup) => {
    await guarded(async () => {
      const bytes = fromBase64(b.archive);
      bytes[0] = 0;
      const changed = { ...b, archive: toBase64(bytes) };
      const result = await verifyArchive(changed);
      await commit({
        ...state,
        backups: state.backups.map((x) =>
          x.id === b.id ? { ...changed, result, status: "failed" as const } : x,
        ),
        logs: [
          makeLog(
            "WARN",
            `${b.ephemeral ? "[private] " : ""}Simulated corruption: modified gzip header of ${b.name}; original checksum unchanged`,
          ),
          makeLog(
            "FAIL",
            `CHECKSUM MISMATCH; archive readability ${result.structure ? "PASS" : "FAIL"}; exit 3`,
          ),
          ...state.logs,
        ].slice(0, 300),
      });
      setNotice("Corruption simulated · VERIFICATION FAILED · Exit status 3");
    });
  };
  const cleanup = async (keep: number) => {
    const result = await guarded(async () => {
      const { retained, deleted } = retainBackups(state.backups, keep);
      await commit({
        ...state,
        backups: retained,
        logs: [
          makeLog(
            "INFO",
            `Retention cleanup: retained ${retained.length}, deleted ${deleted.length}`,
          ),
          ...deleted.map((b) =>
            makeLog(
              "INFO",
              `${b.ephemeral ? "[private] " : ""}Removed ${b.name} and its .sha256 record`,
            ),
          ),
          ...state.logs,
        ].slice(0, 300),
      });
      setNotice(`Cleanup complete: ${retained.length} retained, ${deleted.length} deleted.`);
      return deleted.map((b) => b.name);
    });
    return result ?? [];
  };
  const demo = async () => {
    await guarded(async () => {
      let next = state;
      for (const source of ["project", "documents", "source", "reports"]) {
        const result = await build(source, sampleFiles(source), 5, next);
        next = result.next;
      }
      await commit(next);
      setNotice("Demo ready: 4 real archives created and verified.");
    });
  };
  const runJob = async () => {
    await guarded(async () => {
      const { next } = await build(
        state.settings.source,
        sampleFiles(state.settings.source),
        state.settings.keep,
        state,
      );
      const time = new Date().toISOString();
      await commit({
        ...next,
        executions: [time, ...next.executions].slice(0, 100),
        logs: [
          makeLog("PASS", "Simulated scheduled execution completed with real archive creation"),
          ...next.logs,
        ].slice(0, 300),
      });
      setNotice("Simulated scheduled execution completed.");
    });
  };
  useEffect(() => {
    if (!state.schedule) return;
    const next = nextCron(state.cron);
    if (!next) return;
    const delay = next.getTime() - Date.now();
    if (delay > 2147483647) return;
    const timer = setTimeout(() => void runJob(), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <WorkspaceContext.Provider
      value={{
        state,
        busy: busy || mutation.isPending,
        progress,
        notice,
        setNotice,
        commit,
        create,
        verify,
        corrupt,
        cleanup,
        demo,
        runJob,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("Workspace provider missing");
  return ctx;
}
