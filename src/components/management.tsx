import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Folder,
  UploadCloud,
  File,
  FileArchive,
  Plus,
  ArrowRight,
  ScanLine,
  ShieldCheck,
  ShieldX,
  Download,
  Trash2,
  Clock3,
  Terminal,
  Play,
  Info,
  FolderSync,
  Check,
  AlertTriangle,
  Save,
  X,
  Search,
  ChevronRight,
  Fingerprint,
} from "lucide-react";
import { Button } from "./ui/button";
import { useWorkspace, makeLog } from "./workspace-provider";
import { BackupTable, Badge } from "./dashboard";
import {
  sampleFiles,
  toBase64,
  fromBase64,
  formatSize,
  download,
  extractArchive,
  compareFiles,
  nextCron,
  validateCron,
  type Backup,
  type SourceFile,
  type Verification,
  type Settings,
} from "@/lib/backup-engine";
import { zipSync, strFromU8, strToU8 } from "fflate";
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">UNIXGUARD WORKSPACE</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export function CreateBackup() {
  const { state, create, busy } = useWorkspace();
  const [source, setSource] = useState(state.settings.source);
  const [destination, setDestination] = useState(state.settings.destination);
  const [keep, setKeep] = useState(state.settings.keep);
  const [mode, setMode] = useState("sample");
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Backup | null>(null);
  const selected = mode === "sample" ? sampleFiles(source) : files;
  const upload = async (list: FileList | null) => {
    setError("");
    if (!list) return;
    const all = Array.from(list);
    if (all.length > 100 || all.reduce((a, f) => a + f.size, 0) > 4 * 1024 * 1024) {
      setError("Choose up to 100 files totaling no more than 4 MB.");
      return;
    }
    try {
      const result = await Promise.all(
        all.map(async (f) => ({
          path: `uploaded/${f.name}`,
          data: toBase64(new Uint8Array(await f.arrayBuffer())),
        })),
      );
      setFiles(result);
      setSource("uploaded");
    } catch {
      setError("These files could not be read.");
    }
  };
  return (
    <div className="page">
      <PageHeader
        title="Create a backup"
        description="Compress your files, generate a real checksum, and keep a verified recovery point."
      />
      <div className="two-column">
        <section className="panel form-panel">
          <div className="section-label">
            <span>01</span>
            <div>
              <h2>Choose your source</h2>
              <p>Select sample project files or upload your own.</p>
            </div>
          </div>
          <div className="segmented">
            <button
              className={mode === "sample" ? "selected" : ""}
              onClick={() => {
                setMode("sample");
                setSource(state.settings.source);
              }}
            >
              <Folder size={16} />
              Sample directory
            </button>
            <button
              className={mode === "upload" ? "selected" : ""}
              onClick={() => {
                setMode("upload");
                setSource("uploaded");
              }}
            >
              <UploadCloud size={16} />
              Upload files
            </button>
          </div>
          {mode === "sample" ? (
            <label>
              Source directory
              <select value={source} onChange={(e) => setSource(e.target.value)}>
                {Array.from(
                  new Set([state.settings.source, "project", "documents", "source", "reports"]),
                ).map((x) => (
                  <option key={x} value={x}>
                    /home/user/{x}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="upload-zone">
                <UploadCloud size={29} />
                <strong>Choose files to back up</strong>
                <span>Up to 100 files · 4 MB total</span>
                <input
                  aria-label="Upload source files"
                  type="file"
                  multiple
                  onChange={(e) => void upload(e.target.files)}
                />
              </label>
              <div className="inline-note">
                <Info size={16} />
                Uploaded files stay in browser memory. They are never saved to Cloud and disappear
                when you refresh.
              </div>
            </>
          )}
          <div className="file-tree">
            <div className="file-tree-root">
              <Folder size={17} />
              {source}/<span>{selected.length} files</span>
            </div>
            {selected.map((f) => (
              <div key={f.path}>
                <File size={14} />
                <span>{f.path.replace(source + "/", "")}</span>
                <small>{formatSize(fromBase64(f.data).length)}</small>
              </div>
            ))}
          </div>
          <div className="section-label">
            <span>02</span>
            <div>
              <h2>Configure your backup</h2>
              <p>A destination path is a Unix demonstration, not a local disk write.</p>
            </div>
          </div>
          <label>
            Backup destination
            <select value={destination} onChange={(e) => setDestination(e.target.value)}>
              {Array.from(
                new Set([
                  state.settings.destination,
                  "/home/user/backups",
                  "/mnt/backup-drive",
                  "/var/backups/unixguard",
                ]),
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Retention count
            <input
              type="number"
              min="1"
              max="50"
              value={keep}
              onChange={(e) => setKeep(Number(e.target.value))}
            />
            <small>Keep the newest archives. Older records and checksums are removed.</small>
          </label>
          {error && <div className="inline-note error">{error}</div>}
          <Button
            className="button primary full-button"
            disabled={busy || !selected.length || keep < 1 || keep > 50}
            onClick={async () => {
              const b = await create(source, selected, keep, mode === "upload", destination);
              setCreated(b);
            }}
          >
            <Plus size={17} />
            Create Backup <ArrowRight size={16} />
          </Button>
        </section>
        <div>
          <section className="panel form-panel">
            <h2>What happens next</h2>
            <div className="vertical-steps">
              {[
                "Check source directory",
                "Create timestamped TAR.GZ archive",
                "Compute actual SHA-256 checksum",
                "Save metadata and verify archive",
                "Apply retention policy",
              ].map((s, i) => (
                <div key={s}>
                  <span>{i + 1}</span>
                  <div>
                    <strong>{s}</strong>
                    <small>
                      {i === 3 && mode === "upload"
                        ? "Private browser memory only"
                        : "Real browser-side operation"}
                    </small>
                  </div>
                </div>
              ))}
            </div>
            <code className="terminal-code">
              $ ./backup.sh {source} {destination} {keep}
              <br />
              <span># Simulated Unix command</span>
            </code>
          </section>
          {created && (
            <section className="panel form-panel result-panel">
              <div className="result-title">
                <ShieldCheck size={23} />
                <h2>Backup created</h2>
              </div>
              <BackupDetails backup={created} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
export function BackupDetails({ backup: b }: { backup: Backup }) {
  return (
    <>
      <dl className="details">
        <dt>Archive</dt>
        <dd>{b.name}</dd>
        <dt>Backup ID</dt>
        <dd className="mono">{b.id}</dd>
        <dt>Created</dt>
        <dd>{new Date(b.created).toLocaleString()}</dd>
        <dt>Source</dt>
        <dd>{b.source}</dd>
        <dt>Destination</dt>
        <dd>{b.destination}</dd>
        <dt>File count</dt>
        <dd>{b.files.length}</dd>
        <dt>Archive size</dt>
        <dd>{formatSize(b.size)}</dd>
        <dt>Storage</dt>
        <dd>
          {b.ephemeral ? "Browser memory · cleared on refresh" : "Private Lovable Cloud workspace"}
        </dd>
        <dt>Status</dt>
        <dd>
          <Badge status={b.status} />
        </dd>
      </dl>
      <label>
        Stored SHA-256 checksum<code className="hash-block">{b.hash}</code>
      </label>
      <div className="button-row">
        <button
          className="button secondary"
          onClick={() => download(fromBase64(b.archive), b.name)}
        >
          <Download size={15} />
          Download Archive
        </button>
        <button
          className="button secondary"
          onClick={() =>
            download(strToU8(`${b.hash}  ${b.name}\n`), b.name + ".sha256", "text/plain")
          }
        >
          <Fingerprint size={15} />
          Download Checksum
        </button>
      </div>
    </>
  );
}
export function History({
  filter,
  search,
  selected,
  onFilter,
  onSearch,
  onSelect,
}: {
  filter: string;
  search: string;
  selected: string;
  onFilter: (s: string) => void;
  onSearch: (s: string) => void;
  onSelect: (s: string) => void;
}) {
  const { state, busy, verify } = useWorkspace();
  const items = state.backups.filter(
    (b) =>
      (filter === "all" || b.status === filter) &&
      b.name.toLowerCase().includes(search.toLowerCase()),
  );
  const detail = state.backups.find((b) => b.id === selected);
  return (
    <div className="page">
      <PageHeader
        title="Backup history"
        description="Every archive, checksum, and recovery point in one place."
      >
        <Link to="/$section" params={{ section: "create-backup" }} className="button primary">
          <Plus size={16} />
          Create Backup
        </Link>
      </PageHeader>
      <section className="panel">
        <div className="table-toolbar">
          <div className="filter-tabs">
            {[
              ["all", "All backups"],
              ["verified", "Successful"],
              ["failed", "Failed"],
              ["pending", "Pending verification"],
            ].map(([id, name]) => (
              <button
                key={id}
                className={filter === id ? "selected" : ""}
                onClick={() => onFilter(id ?? "all")}
              >
                {name}
              </button>
            ))}
          </div>
          <label className="search-box">
            <Search size={16} />
            <input
              aria-label="Search archives"
              placeholder="Search archives…"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
          </label>
        </div>
        <BackupTable backups={items} />
        <div className="table-foot">
          Showing {items.length} of {state.backups.length} backups · Newest first
        </div>
      </section>
      <section className="panel form-panel detail-selector">
        <label>
          View backup details
          <select
            aria-label="View backup details"
            value={selected}
            onChange={(e) => onSelect(e.target.value)}
          >
            <option value="">Select an archive…</option>
            {state.backups.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        {detail && (
          <>
            <BackupDetails backup={detail} />
            <button className="button primary" disabled={busy} onClick={() => void verify(detail)}>
              <ScanLine size={16} />
              Verify Backup
            </button>
            {detail.result && <VerificationResults result={detail.result} />}
          </>
        )}
      </section>
    </div>
  );
}
export function BackupSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (s: string) => void;
}) {
  const { state } = useWorkspace();
  return (
    <label>
      Select backup
      <select aria-label="Select backup" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select an archive…</option>
        {state.backups.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} ({b.status})
          </option>
        ))}
      </select>
    </label>
  );
}
export function VerificationCenter() {
  const { state, verify, corrupt, busy, setNotice } = useWorkspace();
  const [id, setId] = useState(state.backups[0]?.id ?? "");
  const [changed, setChanged] = useState(false);
  const b = state.backups.find((x) => x.id === id);
  const latest = state.backups[0];
  return (
    <div className="page">
      <PageHeader
        title="Verification center"
        description="Trust, but verify. Three independent checks for every backup archive."
      />
      <section className="panel form-panel">
        <div className="verification-select">
          <BackupSelect
            value={id}
            onChange={(s) => {
              setId(s);
              setChanged(false);
            }}
          />
          <button
            className="button primary"
            disabled={busy}
            onClick={() => {
              if (!b) {
                setNotice("No backup found · Exit status 1");
                return;
              }
              const current = changed
                ? b.files.map((f, i) =>
                    i === 0 ? { ...f, data: toBase64(strToU8("Source changed after backup.")) } : f,
                  )
                : b.files;
              void verify(b, current);
            }}
          >
            <ScanLine size={17} />
            Verify Backup
          </button>
        </div>
        <label className="checkbox-label">
          <input type="checkbox" checked={changed} onChange={(e) => setChanged(e.target.checked)} />
          Simulate a current source file changing since the backup
        </label>
        <div className="inline-note">
          <Info size={16} />
          Hashes are calculated from actual archive bytes using Web Crypto, not simulated values.
        </div>
      </section>
      {b?.result ? (
        <VerificationResults result={b.result} />
      ) : (
        <div className="verification-cards">
          {[
            ["01", "Checksum verification", "sha256sum -c"],
            ["02", "Archive structure", "tar -tzf"],
            ["03", "Restore comparison", "tar -xzf + diff -r"],
          ].map(([n, title, cmd]) => (
            <section className="panel form-panel" key={n}>
              <span className="stage-number">CHECK {n}</span>
              <h2>{title}</h2>
              <code className="terminal-code">$ {cmd}</code>
              <Badge status="Awaiting verification" />
            </section>
          ))}
        </div>
      )}
      <section className="panel corruption-panel">
        <div>
          <span className="danger-icon">
            <AlertTriangle size={22} />
          </span>
          <h2>Corruption simulator</h2>
          <p>
            Intentionally modify the gzip header of the latest archive, keep its original checksum,
            and verify again.
          </p>
          <small>
            This is a destructive demo test. Download a copy first if you want to keep it.
          </small>
        </div>
        <button
          className="button danger"
          disabled={busy || !latest}
          onClick={() => {
            if (
              latest &&
              window.confirm(
                "Corrupt the latest backup? This changes its archive bytes permanently.",
              )
            ) {
              setId(latest.id);
              void corrupt(latest);
            }
          }}
        >
          <ShieldX size={16} />
          Simulate Backup Corruption
        </button>
      </section>
    </div>
  );
}
export function VerificationResults({ result: r }: { result: Verification }) {
  const warn = r.modified + r.missing + r.extra > 0;
  return (
    <div className="verification-results">
      <div className={`verification-summary ${r.exit === 0 ? "success" : "failure"}`}>
        <span>{r.exit === 0 ? <ShieldCheck size={25} /> : <ShieldX size={25} />}</span>
        <div>
          <h2>{r.exit === 0 ? "VERIFICATION SUCCESSFUL" : "VERIFICATION FAILED"}</h2>
          <p>
            {r.exit === 0
              ? "Checksum and archive structure passed."
              : "Archive integrity could not be confirmed."}
          </p>
        </div>
        <code>Exit status: {r.exit}</code>
      </div>
      <div className="verification-cards">
        <section className="panel form-panel">
          <span className="stage-number">CHECK 01</span>
          <h2>Checksum verification</h2>
          <code className="terminal-code">$ sha256sum -c</code>
          <Badge status={r.checksum ? "PASS" : "FAIL"} />
          <label>
            Expected checksum<code className="hash-block">{r.expected}</code>
          </label>
          <label>
            Actual checksum<code className="hash-block">{r.actual}</code>
          </label>
          {!r.checksum && <p className="text-destructive">CHECKSUM MISMATCH</p>}
        </section>
        <section className="panel form-panel">
          <span className="stage-number">CHECK 02</span>
          <h2>Archive structure</h2>
          <code className="terminal-code">$ tar -tzf</code>
          <Badge status={r.structure ? "PASS" : "FAIL"} />
          <dl className="details">
            <dt>Archive readability</dt>
            <dd>{r.structure ? "Readable" : "Unreadable"}</dd>
            <dt>Entries listed</dt>
            <dd>{r.entries.length}</dd>
          </dl>
          {r.error && <p className="text-destructive">{r.error}</p>}
        </section>
        <section className="panel form-panel">
          <span className="stage-number">CHECK 03</span>
          <h2>Restore comparison</h2>
          <code className="terminal-code">$ tar -xzf + diff -r</code>
          <Badge status={!r.structure ? "Not completed" : warn ? "WARN" : "PASS"} />
          <dl className="details">
            <dt>Restored files</dt>
            <dd>{r.restored}</dd>
            <dt>Files compared</dt>
            <dd>{r.identical + r.modified}</dd>
            <dt>Identical</dt>
            <dd>{r.identical}</dd>
            <dt>Modified</dt>
            <dd>{r.modified}</dd>
            <dt>Missing from archive</dt>
            <dd>{r.missing}</dd>
            <dt>Only in archive</dt>
            <dd>{r.extra}</dd>
          </dl>
          {warn && r.structure && (
            <p className="text-warning">Restored files differ from the current source.</p>
          )}
        </section>
      </div>
    </div>
  );
}
export function RestoreTesting() {
  const { state, busy, setNotice } = useWorkspace();
  const [id, setId] = useState(state.backups[0]?.id ?? "");
  const [restored, setRestored] = useState<SourceFile[]>([]);
  const [preview, setPreview] = useState<SourceFile[]>([]);
  const [comparison, setComparison] = useState<ReturnType<typeof compareFiles> | null>(null);
  const [modified, setModified] = useState(false);
  const b = state.backups.find((x) => x.id === id);
  function extract() {
    if (!b) {
      setNotice("No backup found · Exit status 1");
      return null;
    }
    try {
      return extractArchive(fromBase64(b.archive));
    } catch {
      setNotice("Archive is unreadable. Restore could not be completed.");
      return null;
    }
  }
  function start() {
    const files = extract();
    if (!files || !b) return;
    setRestored(files);
    setPreview(files);
    const current = modified
      ? b.files.map((f, i) =>
          i === 0 ? { ...f, data: toBase64(strToU8("Current source modified.")) } : f,
        )
      : b.files;
    setComparison(compareFiles(files, current));
    setNotice("Restore extraction and byte comparison completed.");
  }
  return (
    <div className="page">
      <PageHeader
        title="Restore testing"
        description="Extract into a temporary browser workspace and compare the actual file contents."
      />
      <div className="two-column">
        <section className="panel form-panel">
          <BackupSelect
            value={id}
            onChange={(s) => {
              setId(s);
              setRestored([]);
              setPreview([]);
              setComparison(null);
            }}
          />
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={modified}
              onChange={(e) => {
                setModified(e.target.checked);
                setComparison(null);
              }}
            />
            Compare against a modified current source
          </label>
          <div className="button-grid">
            <button className="button primary" disabled={busy || !b} onClick={start}>
              <Play size={15} />
              Start Restore Test
            </button>
            <button
              className="button secondary"
              disabled={!b}
              onClick={() => {
                const f = extract();
                if (f) setPreview(f);
              }}
            >
              <Folder size={15} />
              Preview Archived Files
            </button>
            <button
              className="button secondary"
              disabled={!b}
              onClick={() => {
                const f = extract();
                if (f) {
                  setRestored(f);
                  setPreview(f);
                  setComparison(null);
                  setNotice(`${f.length} files extracted into browser workspace.`);
                }
              }}
            >
              <FolderSync size={15} />
              Restore Files
            </button>
            <button className="button secondary" disabled={!restored.length} onClick={start}>
              <ScanLine size={15} />
              Compare Restored Files
            </button>
          </div>
          <div className="inline-note">
            <Info size={16} />
            Restoring never overwrites files on your computer. Download the extracted workspace as
            ZIP if needed.
          </div>
          {restored.length > 0 && (
            <button
              className="button secondary"
              onClick={() =>
                download(
                  zipSync(Object.fromEntries(restored.map((f) => [f.path, fromBase64(f.data)]))),
                  "restored-files.zip",
                  "application/zip",
                )
              }
            >
              <Download size={15} />
              Download Restored Files
            </button>
          )}
          {comparison && (
            <div className="restore-comparison">
              <Badge
                status={
                  comparison.modified + comparison.missing + comparison.extra === 0
                    ? "PASS"
                    : "WARN"
                }
              />
              <h3>
                {comparison.modified + comparison.missing + comparison.extra === 0
                  ? "Restored content matches the source"
                  : "Restored content differs from current source"}
              </h3>
              <dl className="details">
                {Object.entries(comparison).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v} files</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
        <section className="panel form-panel">
          <h2>Temporary workspace</h2>
          <p className="muted-text">{preview.length} archived files</p>
          <div className="file-tree">
            {preview.length ? (
              preview.map((f) => (
                <details key={f.path}>
                  <summary>
                    <File size={14} />
                    {f.path}
                    <small>{formatSize(fromBase64(f.data).length)}</small>
                  </summary>
                  <pre>{strFromU8(fromBase64(f.data)).slice(0, 2000)}</pre>
                </details>
              ))
            ) : (
              <div className="tree-empty">
                <FolderSync size={32} />
                <p>Preview an archive to explore its contents.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
export function RetentionManager() {
  const { state, cleanup, busy } = useWorkspace();
  const [keep, setKeep] = useState(3);
  const [deleted, setDeleted] = useState<string[] | null>(null);
  const [before, setBefore] = useState(0);
  return (
    <div className="page">
      <PageHeader
        title="Retention manager"
        description="Keep the latest recovery points. Safely remove expired archives and their checksum records."
      />
      <div className="three-stats">
        <MiniStat label="Archives stored" value={state.backups.length} />
        <MiniStat label="Retention target" value={keep} />
        <MiniStat label="Ready for cleanup" value={Math.max(0, state.backups.length - keep)} />
      </div>
      <section className="panel form-panel">
        <h2>Retention policy</h2>
        <p className="muted-text">
          Archives are sorted newest first. Cleanup keeps exactly the newest KEEP archives when
          enough exist.
        </p>
        <label>
          KEEP — Number of backups to retain
          <input
            type="number"
            min="1"
            max="50"
            value={keep}
            onChange={(e) => setKeep(Number(e.target.value))}
          />
        </label>
        <div className="inline-note">
          <AlertTriangle size={16} />
          Deleted archives and their associated .sha256 records cannot be recovered from this
          workspace.
        </div>
        <button
          className="button primary"
          disabled={busy || keep < 1 || keep > 50}
          onClick={async () => {
            if (window.confirm(`Keep the newest ${keep} backups and remove older archives?`)) {
              setBefore(state.backups.length);
              setDeleted(await cleanup(keep));
            }
          }}
        >
          <Trash2 size={16} />
          Run Retention Cleanup
        </button>
        <code className="terminal-code">
          $ ls -t backups/backup_*.tar.gz | tail -n +{keep + 1}
          <br />
          <span># Simulated Unix retention command</span>
        </code>
      </section>
      {deleted && (
        <section className="panel form-panel">
          <h2>Cleanup results</h2>
          <div className="three-stats">
            <MiniStat label="Before cleanup" value={before} />
            <MiniStat label="Retained" value={state.backups.length} />
            <MiniStat label="Deleted" value={deleted.length} />
          </div>
          {deleted.length ? (
            deleted.map((n) => (
              <p key={n} className="deleted-row">
                <Trash2 size={15} />
                {n} <span>+ .sha256</span>
              </p>
            ))
          ) : (
            <p>No expired archives needed deletion.</p>
          )}
        </section>
      )}
      <section className="panel">
        <div className="panel-title">
          <h2>Retained backups</h2>
          <Badge status={`${state.backups.length} retained`} />
        </div>
        <BackupTable backups={state.backups} compact />
      </section>
    </div>
  );
}
function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
export function CronScheduler() {
  const { state, commit, runJob, busy, setNotice } = useWorkspace();
  const [fields, setFields] = useState(state.cron);
  const valid = validateCron(fields);
  const next = valid ? nextCron(fields) : null;
  const save = async (enabled: boolean) => {
    try {
      if (!valid || !next) {
        setNotice("Enter a valid cron expression with an execution in the next year.");
        return;
      }
      await commit({
        ...state,
        cron: fields,
        schedule: enabled,
        logs: [
          makeLog(
            "INFO",
            `Browser schedule ${enabled ? "enabled" : "disabled"}: ${fields.join(" ")}`,
          ),
          ...state.logs,
        ].slice(0, 300),
      });
      setNotice(
        enabled ? "Browser schedule enabled. No system cron was installed." : "Schedule disabled.",
      );
    } catch (e) {
      setNotice(String(e));
    }
  };
  return (
    <div className="page">
      <PageHeader
        title="Cron scheduler"
        description="Plan your backup routine with a standard five-field Unix cron expression."
      />
      <div className="inline-note prominent">
        <Info size={19} />
        <div>
          <strong>Browser scheduling is a simulation</strong>
          <p>
            No actual cron is installed. Jobs only run while this app is open, and missed jobs are
            not executed automatically.
          </p>
        </div>
      </div>
      <div className="two-column">
        <section className="panel form-panel">
          <h2>Configure schedule</h2>
          <div className="cron-fields">
            {["Minute", "Hour", "Day of month", "Month", "Day of week"].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  aria-label={label}
                  value={fields[i] ?? "*"}
                  onChange={(e) => setFields(fields.map((f, j) => (i === j ? e.target.value : f)))}
                />
                <small>{["0–59", "0–23", "1–31", "1–12", "0–6 (Sun–Sat)"][i]}</small>
              </label>
            ))}
          </div>
          <label>
            Generated cron expression<code className="cron-expression">{fields.join(" ")}</code>
          </label>
          <p>
            {fields.join(" ") === "0 2 * * *"
              ? "Daily at 2:00 AM (your browser’s local timezone)."
              : valid
                ? "Supports wildcards, ranges, comma lists, and step values."
                : "Invalid cron expression. Check the field ranges."}
          </p>
          <label>
            Example Unix command
            <code className="terminal-code">
              {fields.join(" ")} /home/user/unix/run_backup.sh /home/user/project /home/user/backups
              7 &gt;&gt; /home/user/backups/cron.log 2&gt;&amp;1
            </code>
          </label>
          <div className="button-row">
            <button
              className="button primary"
              disabled={busy || !valid}
              onClick={() => void save(!state.schedule)}
            >
              <Clock3 size={16} />
              {state.schedule ? "Disable Schedule" : "Enable Schedule"}
            </button>
            <button
              className="button secondary"
              disabled={busy || !valid}
              onClick={() => void save(state.schedule)}
            >
              <Save size={16} />
              Save Schedule
            </button>
          </div>
        </section>
        <section className="panel form-panel">
          <h2>Schedule status</h2>
          <Badge status={state.schedule ? "Enabled" : "Disabled"} />
          <dl className="details">
            <dt>Saved expression</dt>
            <dd className="mono">{state.cron.join(" ")}</dd>
            <dt>Next execution (preview)</dt>
            <dd>{next?.toLocaleString() ?? "No matching execution"}</dd>
            <dt>Last execution</dt>
            <dd>
              {state.executions[0]
                ? new Date(state.executions[0]).toLocaleString()
                : "Not executed yet"}
            </dd>
            <dt>Scheduler</dt>
            <dd>Browser-only simulation</dd>
          </dl>
          <button
            className="button secondary full-button"
            disabled={busy}
            onClick={() => void runJob()}
          >
            <Play size={16} />
            Run Simulated Job Now
          </button>
          <h3 className="subheading">Execution history</h3>
          {state.executions.length ? (
            state.executions.map((t) => (
              <div className="execution-row" key={t}>
                <Check size={15} />
                {new Date(t).toLocaleString()}
                <Badge status="PASS" />
              </div>
            ))
          ) : (
            <p className="muted-text">No scheduled jobs have run in this workspace.</p>
          )}
        </section>
      </div>
    </div>
  );
}
export function ActivityLogs({ level, onLevel }: { level: string; onLevel: (s: string) => void }) {
  const { state, commit, setNotice } = useWorkspace();
  const logs = state.logs.filter((l) => level === "ALL" || l.level === level);
  const [commands, setCommands] = useState(false);
  return (
    <div className="page">
      <PageHeader
        title="Activity logs"
        description="Timestamped records of archive operations, integrity checks, and retention cleanup."
      >
        <button
          className="button secondary"
          onClick={() =>
            download(
              strToU8(state.logs.map((l) => `[${l.time}] [${l.level}] ${l.text}`).join("\n")),
              "unixguard-activity.log",
              "text/plain",
            )
          }
        >
          <Download size={16} />
          Download Log
        </button>
        <button
          className="button secondary"
          onClick={() => {
            if (window.confirm("Clear all activity logs?"))
              void commit({ ...state, logs: [] })
                .then(() => setNotice("Activity logs cleared."))
                .catch((e) => setNotice(String(e)));
          }}
        >
          <Trash2 size={16} />
          Clear Logs
        </button>
      </PageHeader>
      <section className="panel terminal-panel">
        <div className="terminal-toolbar">
          <div className="terminal-dots">
            <i />
            <i />
            <i />
          </div>
          <span>
            <Terminal size={15} />
            unixguard — activity.log
          </span>
          <label>
            Log level
            <select aria-label="Log level" value={level} onChange={(e) => onLevel(e.target.value)}>
              {["ALL", "INFO", "PASS", "FAIL", "WARN", "ERROR"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="terminal-body">
          <p className="terminal-comment">
            # Actual browser operations are identified in each entry.
          </p>
          <p className="terminal-comment">
            # Unix shell commands are demonstrations, not commands executed on a Linux server.
          </p>
          {logs.length ? (
            logs.map((l) => (
              <div className="terminal-line" key={l.id}>
                <time>{new Date(l.time).toLocaleTimeString("en-GB")}</time>
                <span className={`log-level ${l.level.toLowerCase()}`}>[{l.level}]</span>
                <span>{l.text}</span>
              </div>
            ))
          ) : (
            <div className="terminal-empty">
              <span className="terminal-prompt">$</span> Waiting for workspace activity
              <span className="terminal-cursor">▍</span>
            </div>
          )}
        </div>
        <div className="terminal-footer">
          <span className="status-dot" />
          {logs.length} entries displayed <span>Private workspace log</span>
        </div>
      </section>
      <section className="panel form-panel">
        <div className="panel-title flush">
          <div>
            <h2>Unix command demonstrations</h2>
            <p>Learn the commands behind this browser-side workflow.</p>
          </div>
          <button className="button secondary" onClick={() => setCommands(!commands)}>
            <Terminal size={15} />
            {commands ? "Hide commands" : "Show commands"}
          </button>
        </div>
        {commands && (
          <code className="terminal-code">
            $ ./backup.sh project backups 3<br />$ ./verify.sh project backups
            <br />$ ./run_backup.sh project backups 3<br />$ sha256sum -c
            backup_project_20261214_020000.tar.gz.sha256
            <br />$ tar -tzf backup_project_20261214_020000.tar.gz
            <br />$ diff -r project restored/project
            <br />
            <span># Simulated Unix examples — no shell commands executed.</span>
          </code>
        )}
      </section>
    </div>
  );
}
export function SettingsPage() {
  const { state, commit, setNotice, busy } = useWorkspace();
  const [settings, setSettings] = useState<Settings>(state.settings);
  const edit = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setSettings({ ...settings, [key]: value });
  return (
    <div className="page">
      <PageHeader
        title="Workspace settings"
        description="Set your defaults for archive creation and verification."
      />
      <section className="panel form-panel settings-panel">
        <h2>Backup defaults</h2>
        <div className="two-column">
          <label>
            Default source directory
            <input value={settings.source} onChange={(e) => edit("source", e.target.value)} />
          </label>
          <label>
            Default backup destination
            <input
              value={settings.destination}
              onChange={(e) => edit("destination", e.target.value)}
            />
          </label>
        </div>
        <label>
          Default retention count
          <input
            type="number"
            min="1"
            max="50"
            value={settings.keep}
            onChange={(e) => edit("keep", Number(e.target.value))}
          />
        </label>
        <label>
          Backup naming convention
          <input value={settings.naming} onChange={(e) => edit("naming", e.target.value)} />
          <small>
            Use {"{directory}"} and {"{timestamp}"}. The filename must end in .tar.gz.
          </small>
        </label>
        <h3 className="subheading">Verification options</h3>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={settings.autoVerify}
            onChange={(e) => edit("autoVerify", e.target.checked)}
          />
          Automatically verify newly created backups
        </label>
        <div className="inline-note">
          <Info size={16} />
          Verification always checks real SHA-256, archive structure, and restored file bytes.
          Source comparison uses the snapshot saved with the archive unless a changed source is
          simulated.
        </div>
        <div className="button-row">
          <button
            className="button primary"
            disabled={busy}
            onClick={async () => {
              if (
                !/^[a-zA-Z0-9_-]{1,40}$/.test(settings.source) ||
                settings.keep < 1 ||
                settings.keep > 50 ||
                !settings.naming.includes("{directory}") ||
                !settings.naming.includes("{timestamp}") ||
                !settings.naming.endsWith(".tar.gz") ||
                /[\\/]/.test(settings.naming)
              ) {
                setNotice(
                  "Use a simple source name, retention 1–50, and a .tar.gz pattern with both placeholders.",
                );
                return;
              }
              try {
                await commit({ ...state, settings });
                setNotice("Workspace settings saved.");
              } catch (e) {
                setNotice(String(e));
              }
            }}
          >
            <Save size={16} />
            Save Settings
          </button>
          <button
            className="button secondary"
            onClick={() => {
              setSettings(state.settings);
              setNotice("Unsaved changes discarded.");
            }}
          >
            Discard Changes
          </button>
        </div>
      </section>
      <section className="panel form-panel settings-panel">
        <h2>Privacy and environment</h2>
        <dl className="details">
          <dt>Sample archives</dt>
          <dd>Saved in your private Lovable Cloud workspace</dd>
          <dt>Uploaded files</dt>
          <dd>Browser memory only · never uploaded to Cloud</dd>
          <dt>Data access</dt>
          <dd>Private workspace cookie; not shared with other visitors</dd>
          <dt>Compute</dt>
          <dd>Archive operations run in your browser</dd>
          <dt>Demo limits</dt>
          <dd>100 files · 4 MB upload · 12 MB saved workspace</dd>
        </dl>
      </section>
    </div>
  );
}
export function ProjectInformation() {
  const commands = [
    ["tar -czf", "Create a compressed backup archive."],
    ["tar -xzf", "Extract a compressed archive into a restore directory."],
    ["tar -tzf", "List archive contents and check readability."],
    ["sha256sum", "Generate a SHA-256 checksum from file bytes."],
    ["sha256sum -c", "Compare an archive against its saved checksum."],
    ["diff -r", "Recursively compare original and restored directories."],
    ["date", "Generate the timestamp used in archive names."],
    ["tee", "Display output and append it to the activity log."],
    ["ls -t", "Sort backups by modification time, newest first."],
    ["tail", "Identify older archives beyond the retention count."],
    ["rm", "Remove expired archives and checksum files."],
    ["mktemp -d", "Create a temporary directory for a safe restore test."],
    ["cron", "Schedule automatic execution on a Unix system."],
  ];
  return (
    <div className="page">
      <PageHeader
        title="Project information"
        description="UnixGuard — Automated Backup and Verification System · BCS515C"
      />
      <section className="panel project-intro">
        <span className="project-shield">
          <ShieldCheck size={40} />
        </span>
        <div>
          <span className="eyebrow">UNIX SYSTEM PROGRAMMING</span>
          <h2>Reliable backups. Verifiable recovery.</h2>
          <p>
            A college-level interactive prototype demonstrating the complete Unix backup lifecycle:
            compression, SHA-256 integrity checks, archive inspection, restore comparison,
            retention, logging, and scheduling.
          </p>
          <div className="button-row">
            <Badge status="React + TypeScript" />
            <Badge status="Real browser operations" />
            <Badge status="No Linux required" />
          </div>
        </div>
      </section>
      <section className="panel form-panel">
        <h2>How the scripts work together</h2>
        <div className="verification-cards">
          {[
            [
              "backup.sh",
              "Checks the source, creates a timestamped TAR.GZ archive, generates its checksum, logs the result, and applies retention.",
            ],
            [
              "verify.sh",
              "Checks SHA-256, inspects archive readability, and extracts files into a temporary workspace for a real comparison. Exit 0: verified; exit 1: no backup found; exit 3: verification failed.",
            ],
            [
              "run_backup.sh",
              "Coordinates backup creation and verification as a single job. On Unix, cron can invoke this script unattended; here it is an open-browser simulation.",
            ],
          ].map(([name, text]) => (
            <div className="script-card" key={name}>
              <Terminal size={21} />
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="panel-title">
          <div>
            <h2>Unix command reference</h2>
            <p>The commands behind a dependable backup workflow</p>
          </div>
          <Terminal size={20} />
        </div>
        <table className="command-table">
          <thead>
            <tr>
              <th>COMMAND</th>
              <th>PURPOSE</th>
            </tr>
          </thead>
          <tbody>
            {commands.map(([c, d]) => (
              <tr key={c}>
                <td>
                  <code>{c}</code>
                </td>
                <td>{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel form-panel">
        <h2>What is real, and what is simulated?</h2>
        <div className="two-column">
          <div>
            <h3 className="text-primary">Real browser operations</h3>
            <p className="muted-text">
              Valid USTAR archives compressed with gzip; SHA-256 from Web Crypto; TAR header checks;
              extracted byte-for-byte file comparisons; modified bytes for corruption; downloadable
              archives and restored ZIP files; actual saved-record retention.
            </p>
          </div>
          <div>
            <h3 className="text-warning">Unix demonstrations</h3>
            <p className="muted-text">
              Displayed shell commands, filesystem destination paths, and cron configuration are
              simulated. This application does not access a Linux shell, install cron, write to a
              Unix directory, or run jobs after the browser closes.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
