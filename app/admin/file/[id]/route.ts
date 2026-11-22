import { isAdmin } from "@/lib/auth";
import { getContribution, isSealed } from "@/lib/contrib";
import { serveMedia } from "@/lib/media";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const row = await getContribution(id);
  if (!row?.file) return new Response("Not found", { status: 404 });
  // sealed for later: not even the hosts can open it before its day
  if (isSealed(row)) return new Response(`Sealed until ${row.openAt}`, { status: 403 });
  return serveMedia(row.file, {
    "Content-Disposition": `inline; filename="${row.file.name.replace(/[^\w.\- ]/g, "_")}"`,
    // a stored file never changes under its id: the hosts' own browser may keep it for an hour, so the photo grid
    // doesn't fetch every thumbnail again after each approve (still private: never a shared cache)
    "Cache-Control": "private, max-age=3600",
  });
}
