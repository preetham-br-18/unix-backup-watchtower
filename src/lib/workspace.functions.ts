import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { emptyWorkspace, type Workspace } from "./backup-engine";
function workspaceId() {
  let id = getCookie("unixguard-workspace");
  if (!id || !z.string().uuid().safeParse(id).success) {
    id = crypto.randomUUID();
    setCookie("unixguard-workspace", id, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return id;
}
export const getWorkspace = createServerFn({ method: "GET" }).handler(
  async (): Promise<Workspace> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const id = workspaceId();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("backup_workspaces")
      .select("state")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error("Could not load your private workspace.");
    return data ? (data.state as unknown as Workspace) : emptyWorkspace();
  },
);
const file = z.object({ path: z.string().max(100), data: z.string().max(6000000) });
const result = z.object({
  expected: z.string(),
  actual: z.string(),
  checksum: z.boolean(),
  structure: z.boolean(),
  restored: z.number(),
  identical: z.number(),
  modified: z.number(),
  missing: z.number(),
  extra: z.number(),
  exit: z.union([z.literal(0), z.literal(1), z.literal(3)]),
  entries: z.array(z.string()),
  error: z.string(),
});
const schema = z.object({
  backups: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().max(200),
        source: z.string().max(100),
        destination: z.string().max(200),
        created: z.string(),
        size: z.number(),
        hash: z.string().regex(/^[a-f0-9]{64}$/),
        archive: z.string().max(6000000),
        files: z.array(file).max(100),
        status: z.enum(["pending", "verified", "failed"]),
        result: result.optional(),
      }),
    )
    .max(50),
  logs: z
    .array(
      z.object({
        id: z.string(),
        time: z.string(),
        level: z.enum(["INFO", "PASS", "FAIL", "WARN", "ERROR"]),
        text: z.string().max(1000),
      }),
    )
    .max(300),
  settings: z.object({
    source: z.string().min(1).max(40),
    destination: z.string().max(200),
    keep: z.number().int().min(1).max(50),
    naming: z.string().max(150),
    autoVerify: z.boolean(),
    compare: z.boolean(),
  }),
  cron: z.array(z.string().max(30)).length(5),
  schedule: z.boolean(),
  executions: z.array(z.string()).max(100),
  totalCreated: z.number().int().nonnegative(),
});
export const saveWorkspace = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => {
    const parsed = schema.parse(value);
    if (JSON.stringify(parsed).length > 12000000)
      throw new Error("Workspace exceeds the 12 MB demo limit. Delete old backups.");
    return parsed;
  })
  .handler(async ({ data }) => {
    const id = getCookie("unixguard-workspace");
    if (!id || !z.string().uuid().safeParse(id).success)
      throw new Error("Open your workspace before saving.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("backup_workspaces").upsert({
      id,
      state: JSON.parse(JSON.stringify(data)),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Could not save the workspace. Please try again.");
    return { saved: true };
  });
