import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  ShieldCheck,
  LayoutDashboard,
  FolderPlus,
  Archive,
  ScanLine,
  FolderSync,
  Trash2,
  Clock3,
  TerminalSquare,
  Settings2,
  BookOpen,
  ChevronRight,
  Command,
  CircleHelp,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "./workspace-provider";
export const sections = [
  { slug: "", name: "Overview", icon: LayoutDashboard },
  { slug: "create-backup", name: "Create Backup", icon: FolderPlus },
  { slug: "backup-history", name: "Backup History", icon: Archive },
  { slug: "verification-center", name: "Verification Center", icon: ScanLine },
  { slug: "restore-testing", name: "Restore Testing", icon: FolderSync },
  { slug: "retention-manager", name: "Retention Manager", icon: Trash2 },
  { slug: "cron-scheduler", name: "Cron Scheduler", icon: Clock3 },
  { slug: "activity-logs", name: "Activity Logs", icon: TerminalSquare },
  { slug: "settings", name: "Settings", icon: Settings2 },
  { slug: "project-information", name: "Project Information", icon: BookOpen },
];
export function AppShell() {
  const location = useLocation();
  const { state, busy, progress, notice, setNotice } = useWorkspace();
  const [open, setOpen] = useState(false);
  const active =
    sections.find((s) => location.pathname === (s.slug ? "/" + s.slug : "/")) ?? sections[0];
  return (
    <div className="app-shell">
      <aside className={open ? "sidebar open" : "sidebar"}>
        <Link to="/" className="brand">
          <span className="brand-mark">
            <ShieldCheck size={23} />
          </span>
          <span>
            Unix<span className="text-primary">Guard</span>
            <small>BACKUP & VERIFICATION</small>
          </span>
        </Link>
        <div className="workspace-label">
          <span className="workspace-avatar">
            <Command size={17} />
          </span>
          <div>
            Project workspace<small>Local demonstration</small>
          </div>
          <span className="workspace-dot" />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav>
          {sections.slice(0, 8).map((s) => (
            <NavItem
              key={s.slug}
              item={s}
              active={active?.slug === s.slug}
              close={() => setOpen(false)}
            />
          ))}
        </nav>
        <div className="nav-caption system-caption">SYSTEM</div>
        <nav>
          {sections.slice(8).map((s) => (
            <NavItem
              key={s.slug}
              item={s}
              active={active?.slug === s.slug}
              close={() => setOpen(false)}
            />
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-box">
            <span className="status-dot" />
            <b>Demo environment</b>
            <p>
              Real files. Safe simulation.
              <br />
              No Linux installation needed.
            </p>
            <Link to="/$section" params={{ section: "project-information" }}>
              About this project <ArrowUpRight size={13} />
            </Link>
          </div>
          <div className="user-row">
            <div className="user-avatar">UG</div>
            <div>
              UnixGuard Project<small>BCS515C · System Programming</small>
            </div>
          </div>
        </div>
      </aside>
      {open && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen(!open)}
            >
              {open ? <X size={19} /> : <Menu size={19} />}
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{active?.name}</strong>
          </div>
          <div className="topbar-right">
            <span className="browser-badge">
              <span className="status-dot" />
              Browser-based prototype
            </span>
            <Link
              to="/$section"
              params={{ section: "project-information" }}
              className="icon-button"
              aria-label="Project help"
            >
              <CircleHelp size={18} />
            </Link>
            <div className="top-avatar">UG</div>
          </div>
        </header>
        <main>
          <Outlet />
        </main>
        <footer>
          <span>
            <ShieldCheck size={13} /> UnixGuard · Automated Backup and Verification System
          </span>
          <span>
            BCS515C <span className="footer-dot">•</span> Browser-side Unix simulation{" "}
            <span className="version">v1.0.0</span>
          </span>
        </footer>
      </div>
      {busy && (
        <div className="operation-toast" role="status">
          <span className="spinner" />
          {progress || "Saving your workspace…"}
        </div>
      )}
      {notice && (
        <div className="notice-toast" role="status">
          <ShieldCheck size={17} />
          <span>{notice}</span>
          <button aria-label="Dismiss notification" onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
function NavItem({
  item,
  active,
  close,
}: {
  item: (typeof sections)[number];
  active: boolean;
  close: () => void;
}) {
  const Icon = item.icon;
  return item.slug ? (
    <Link
      to="/$section"
      params={{ section: item.slug }}
      className={active ? "nav-item active" : "nav-item"}
      onClick={close}
    >
      <Icon size={18} />
      <span>{item.name}</span>
      {active && <span className="nav-active-dot" />}
    </Link>
  ) : (
    <Link to="/" className={active ? "nav-item active" : "nav-item"} onClick={close}>
      <Icon size={18} />
      <span>{item.name}</span>
      {active && <span className="nav-active-dot" />}
    </Link>
  );
}
