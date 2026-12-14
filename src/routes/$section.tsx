import { createFileRoute, notFound } from "@tanstack/react-router";
import { sections } from "@/components/app-shell";
import {
  CreateBackup,
  History,
  VerificationCenter,
  RestoreTesting,
  RetentionManager,
  CronScheduler,
  ActivityLogs,
  SettingsPage,
  ProjectInformation,
} from "@/components/management";
export const Route = createFileRoute("/$section")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { filter?: string; q?: string; backup?: string; level?: string } => ({
    ...(typeof s["filter"] === "string" ? { filter: s["filter"] } : {}),
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["backup"] === "string" ? { backup: s["backup"] } : {}),
    ...(typeof s["level"] === "string" ? { level: s["level"] } : {}),
  }),
  beforeLoad: ({ params }) => {
    if (!sections.some((s) => s.slug === params.section && s.slug)) throw notFound();
  },
  head: ({ params }) => {
    const name = sections.find((s) => s.slug === params.section)?.name ?? "Workspace";
    return {
      meta: [
        { title: `${name} · UnixGuard` },
        {
          name: "description",
          content: `UnixGuard ${name}: automated backup and verification Unix programming demonstration.`,
        },
        { property: "og:title", content: `${name} · UnixGuard` },
        {
          property: "og:description",
          content: "Real archive operations in a safe browser-based Unix project.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: SectionRoute,
});
function SectionRoute() {
  const { section } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const update = (key: "filter" | "q" | "backup" | "level", value: string) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, [key]: value }) });
  switch (section) {
    case "create-backup":
      return <CreateBackup />;
    case "backup-history":
      return (
        <History
          filter={search.filter ?? "all"}
          search={search.q ?? ""}
          selected={search.backup ?? ""}
          onFilter={(s) => update("filter", s)}
          onSearch={(s) => update("q", s)}
          onSelect={(s) => update("backup", s)}
        />
      );
    case "verification-center":
      return <VerificationCenter />;
    case "restore-testing":
      return <RestoreTesting />;
    case "retention-manager":
      return <RetentionManager />;
    case "cron-scheduler":
      return <CronScheduler />;
    case "activity-logs":
      return <ActivityLogs level={search.level ?? "ALL"} onLevel={(s) => update("level", s)} />;
    case "settings":
      return <SettingsPage />;
    case "project-information":
      return <ProjectInformation />;
    default:
      return null;
  }
}
