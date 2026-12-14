import { Link } from "@tanstack/react-router";
import {
  Archive,
  ShieldCheck,
  ShieldX,
  HardDrive,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Folder,
  FileArchive,
  Fingerprint,
  ScanLine,
  FolderSync,
  Check,
  Clock3,
  Terminal,
  Play,
  ArrowRight,
  Info,
  Download,
} from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { formatSize, nextCron, type Backup, download, fromBase64 } from "@/lib/backup-engine";
export function Badge({ status }: { status: string }) {
  return (
    <span
      className={`badge ${status === "verified" || status === "PASS" ? "success" : status === "failed" || status === "FAIL" ? "failure" : "pending"}`}
    >
      <span />
      {status === "verified"
        ? "Verified"
        : status === "failed"
          ? "Failed"
          : status === "pending"
            ? "Pending"
            : status}
    </span>
  );
}
export function BackupTable({
  backups,
  compact = false,
}: {
  backups: Backup[];
  compact?: boolean;
}) {
  const { verify, busy, commit, state, setNotice } = useWorkspace();
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>ARCHIVE NAME</th>
            {!compact && <th>SOURCE</th>}
            <th>CREATED</th>
            <th>SIZE</th>
            <th>STATUS</th>
            <th className="align-right">ACTIONS</th>
          </tr>
        </thead>
        <tbody>
          {backups.map((b) => (
            <tr key={b.id}>
              <td>
                <div className="archive-cell">
                  <span className="archive-icon">
                    <FileArchive size={18} />
                  </span>
                  <div>
                    <Link
                      to="/$section"
                      params={{ section: "backup-history" }}
                      search={{ backup: b.id }}
                    >
                      {b.name}
                    </Link>
                    <small>
                      {b.files.length} files <span>·</span> SHA-256 {b.hash.slice(0, 8)}…
                    </small>
                  </div>
                </div>
              </td>
              {!compact && <td>{b.source}</td>}
              <td className="date-cell">
                {new Date(b.created).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                <small>
                  {new Date(b.created).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </td>
              <td>{formatSize(b.size)}</td>
              <td>
                <Badge status={b.status} />
              </td>
              <td>
                <div className="row-actions">
                  <button
                    aria-label={`Verify ${b.name}`}
                    title="Verify backup"
                    disabled={busy}
                    onClick={() => void verify(b)}
                  >
                    <ScanLine size={16} />
                  </button>
                  <button
                    aria-label={`Download ${b.name}`}
                    title="Download archive"
                    onClick={() => download(fromBase64(b.archive), b.name)}
                  >
                    <Download size={16} />
                  </button>
                  {!compact && (
                    <button
                      aria-label={`Delete ${b.name}`}
                      title="Delete backup"
                      onClick={() => {
                        if (window.confirm(`Delete ${b.name} and its checksum?`))
                          void commit({
                            ...state,
                            backups: state.backups.filter((x) => x.id !== b.id),
                          })
                            .then(() => setNotice("Backup and checksum deleted."))
                            .catch((e) => setNotice(String(e)));
                      }}
                    >
                      <ShieldX size={16} />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!backups.length && (
        <div className="empty-table">
          <Archive size={29} />
          <strong>Your first backup starts here</strong>
          <p>Create an archive or load the sample demo to see your backup history.</p>
        </div>
      )}
    </div>
  );
}
export function Dashboard() {
  const { state, busy, demo } = useWorkspace();
  const backups = state.backups;
  const verified = backups.filter((b) => b.status === "verified").length;
  const failed = backups.filter((b) => b.status === "failed").length;
  const size = backups.reduce((a, b) => a + b.size, 0);
  const next = state.schedule ? nextCron(state.cron) : null;
  const last = backups[0];
  const rate = backups.length ? Math.round((verified / backups.length) * 100) : 0;
  return (
    <div className="page dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="status-dot" />
            YOUR BACKUPS, UNDER CONTROL
          </div>
          <h1>System overview</h1>
          <p>A clear view of your backups, integrity, and system activity.</p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" disabled={busy} onClick={() => void demo()}>
            <Play size={15} />
            Load sample demo
          </button>
          <Link to="/$section" params={{ section: "create-backup" }} className="button primary">
            <Plus size={17} />
            Create Backup
          </Link>
        </div>
      </div>
      <div className="health-banner">
        <div className="health-icon">
          <ShieldCheck size={25} />
        </div>
        <div>
          <strong>
            {failed
              ? "Attention needed"
              : backups.length
                ? "Your backups are safe and verified"
                : "Your backup environment is ready"}
          </strong>
          <p>
            {failed
              ? `${failed} archive${failed > 1 ? "s" : ""} failed verification. Visit the Verification Center.`
              : backups.length
                ? "Integrity checks are up to date. Your data is in good hands."
                : "Create your first backup to begin protecting and verifying your files."}
          </p>
        </div>
        <span className={failed ? "badge failure" : "badge success"}>
          <span />
          {failed ? "Action required" : "System healthy"}
        </span>
      </div>
      <div className="stats-grid">
        <Stat
          icon={Archive}
          label="Total backups"
          value={String(state.totalCreated)}
          note={`${backups.length} archives currently retained`}
          tone="blue"
        />
        <Stat
          icon={ShieldCheck}
          label="Successful verifications"
          value={String(verified)}
          note={verified ? "SHA-256 integrity confirmed" : "Ready for integrity checks"}
          tone="green"
        />
        <Stat
          icon={ShieldX}
          label="Failed verifications"
          value={String(failed)}
          note={failed ? "Review failed archives" : "No integrity issues detected"}
          tone="red"
        />
        <Stat
          icon={HardDrive}
          label="Storage used"
          value={formatSize(size)}
          note={`${backups.length} compressed TAR.GZ archives`}
          tone="purple"
        />
      </div>
      <div className="dashboard-middle">
        <section className="panel activity-chart">
          <div className="panel-title">
            <div>
              <h2>Backup activity</h2>
              <p>Archives created over the last 7 days</p>
            </div>
            <span className="mini-select">
              Last 7 days <ChevronRight size={12} />
            </span>
          </div>
          <div className="chart-legend">
            <span />
            <span>Backups created</span>
            <b>{backups.length} total</b>
          </div>
          <ActivityChart backups={backups} />
        </section>
        <section className="panel health-panel">
          <div className="panel-title">
            <div>
              <h2>Backup health</h2>
              <p>Integrity at a glance</p>
            </div>
            <ShieldCheck size={18} className="text-muted-foreground" />
          </div>
          <div
            className="health-ring"
            style={{ "--ring-value": `${rate}%` } as React.CSSProperties}
          >
            <div>
              <ShieldCheck size={22} />
              <strong>{backups.length ? rate + "%" : "—"}</strong>
              <span>{backups.length ? "verified backups" : "Awaiting first backup"}</span>
            </div>
          </div>
          <div className="health-key">
            <span>
              <i className="success-dot" />
              Verified<b>{verified}</b>
            </span>
            <span>
              <i className="failure-dot" />
              Failed<b>{failed}</b>
            </span>
            <span>
              <i className="pending-dot" />
              Pending<b>{backups.length - verified - failed}</b>
            </span>
          </div>
          <div className="health-foot">
            <ShieldCheck size={14} />
            {backups.length
              ? "Real SHA-256 checksums · Actual file comparison"
              : "Ready to verify your first archive"}
          </div>
        </section>
      </div>
      <section className="panel workflow-panel">
        <div className="panel-title">
          <div>
            <h2>The backup workflow</h2>
            <p>From source files to verified recovery, in one reliable pipeline.</p>
          </div>
          <Link to="/$section" params={{ section: "project-information" }} className="text-link">
            How it works <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="workflow">
          {[
            { icon: Folder, title: "Source directory", sub: "Your project files" },
            { icon: Terminal, title: "backup.sh", sub: "Create backup" },
            { icon: FileArchive, title: "TAR.GZ archive", sub: "Compressed & stored" },
            { icon: Fingerprint, title: "SHA-256", sub: "Generate checksum" },
            { icon: ScanLine, title: "verify.sh", sub: "Check integrity" },
            { icon: FolderSync, title: "Restore test", sub: "Compare file contents" },
            { icon: ShieldCheck, title: "Verified", sub: "Ready for recovery" },
          ].map((step, i) => (
            <div className="workflow-piece" key={step.title}>
              <div className={`workflow-step ${i === 6 ? "last" : ""}`}>
                <span>
                  <step.icon size={21} />
                </span>
                <strong>{step.title}</strong>
                <small>{step.sub}</small>
              </div>
              {i < 6 && <ChevronRight className="workflow-arrow" size={17} />}
            </div>
          ))}
        </div>
        <div className="workflow-note">
          <Info size={13} />
          Unix commands are simulated. Archive compression, checksums, and file comparisons are real
          browser operations.
        </div>
      </section>
      <section className="panel recent-panel">
        <div className="panel-title">
          <div>
            <h2>
              Recent backups <span className="count-chip">{backups.length}</span>
            </h2>
            <p>Your latest archives and their verification status</p>
          </div>
          <Link to="/$section" params={{ section: "backup-history" }} className="text-link">
            View all backups <ArrowRight size={14} />
          </Link>
        </div>
        <BackupTable backups={backups.slice(0, 4)} compact />
      </section>
      <div className="dashboard-bottom">
        <section className="panel recent-activity">
          <div className="panel-title">
            <div>
              <h2>Recent system activity</h2>
              <p>A live record of your workspace operations</p>
            </div>
            <Link to="/$section" params={{ section: "activity-logs" }} className="text-link">
              View logs <ArrowUpRight size={14} />
            </Link>
          </div>
          {state.logs.length ? (
            state.logs.slice(0, 4).map((l) => (
              <div className="activity-row" key={l.id}>
                <span className={`activity-symbol ${l.level === "FAIL" ? "failure" : "success"}`}>
                  {l.level === "FAIL" ? <ShieldX size={15} /> : <Check size={15} />}
                </span>
                <div>
                  <strong>{l.text}</strong>
                  <small>
                    {new Date(l.time).toLocaleTimeString()} <span>·</span> {l.level}
                  </small>
                </div>
              </div>
            ))
          ) : (
            <div className="activity-placeholder">
              <Terminal size={22} />
              <div>
                <strong>Listening for your first operation</strong>
                <p>Backup creation, verification, and cleanup will appear here.</p>
              </div>
            </div>
          )}
        </section>
        <section className="panel schedule-panel">
          <div className="panel-title">
            <div>
              <h2>Next scheduled backup</h2>
              <p>Keep your backup routine on track</p>
            </div>
            <Clock3 size={19} className="text-muted-foreground" />
          </div>
          <div className="schedule-time">
            <span className="clock-icon">
              <Clock3 size={24} />
            </span>
            <div>
              <strong>
                {next
                  ? next.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "02:00 AM"}
              </strong>
              <small>{next ? next.toLocaleDateString() : "Daily schedule · Not enabled"}</small>
            </div>
            <Badge status={state.schedule ? "Enabled" : "Disabled"} />
          </div>
          <code className="cron-code">
            <span>$</span> {state.cron.join(" ")} <span>./run_backup.sh</span>
          </code>
          <div className="schedule-meta">
            <span>Last backup</span>
            <strong>
              {last
                ? new Date(last.created).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "No backups yet"}
            </strong>
          </div>
          <Link
            to="/$section"
            params={{ section: "cron-scheduler" }}
            className="button secondary full-button"
          >
            Configure schedule <ArrowUpRight size={14} />
          </Link>
          <small className="schedule-warning">
            Browser simulation only. Runs while this app is open.
          </small>
        </section>
      </div>
      <div className="bottom-note">
        <span className="status-dot" />
        Private workspace · Real browser-side processing<span>Designed for reliable recovery.</span>
      </div>
    </div>
  );
}
function Stat({
  icon: Icon,
  label,
  value,
  note,
  tone,
}: {
  icon: typeof Archive;
  label: string;
  value: string;
  note: string;
  tone: string;
}) {
  return (
    <section className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className={`stat-icon ${tone}`}>
          <Icon size={19} />
        </div>
      </div>
      <strong>{value}</strong>
      <p>
        <span className={tone === "red" ? "subtle-dot" : "status-dot"} />
        {note}
      </p>
    </section>
  );
}
function ActivityChart({ backups }: { backups: Backup[] }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
  const counts = days.map(
    (d) => backups.filter((b) => new Date(b.created).toDateString() === d.toDateString()).length,
  );
  const max = Math.max(4, ...counts);
  const points = counts.map((n, i) => `${54 + i * 81},${172 - (n / max) * 120}`).join(" ");
  return (
    <div className="chart-wrap">
      <svg
        viewBox="0 0 590 220"
        role="img"
        aria-label={`Backup activity: ${counts.join(", ")} backups per day`}
      >
        <defs>
          <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity=".2" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="45"
              x2="556"
              y1={52 + i * 30}
              y2={52 + i * 30}
              stroke="var(--border)"
              strokeDasharray="3 5"
            />
            <text x="18" y={56 + i * 30} fill="var(--muted-foreground)" fontSize="10">
              {Math.round(max - (i * max) / 4)}
            </text>
          </g>
        ))}
        <polygon points={`54,172 ${points} 540,172`} fill="url(#activity-fill)" />
        <polyline points={points} fill="none" stroke="var(--primary)" strokeWidth="2.5" />
        {counts.map((n, i) => (
          <circle
            key={i}
            cx={54 + i * 81}
            cy={172 - (n / max) * 120}
            r="3.5"
            fill="var(--primary)"
            stroke="var(--card)"
            strokeWidth="2"
          />
        ))}
        {days.map((d, i) => (
          <text
            key={i}
            x={54 + i * 81}
            y="204"
            textAnchor="middle"
            fontSize="10"
            fill="var(--muted-foreground)"
          >
            {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </text>
        ))}
      </svg>
    </div>
  );
}
