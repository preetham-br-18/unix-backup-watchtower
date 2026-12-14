import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/dashboard";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "System Overview · UnixGuard" },
      {
        name: "description",
        content:
          "Monitor your automated backups, archive integrity, storage, and recovery workflow.",
      },
      { property: "og:title", content: "UnixGuard — System Overview" },
      {
        property: "og:description",
        content:
          "Real backup archives and integrity checks in a safe browser-based Unix demonstration.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});
