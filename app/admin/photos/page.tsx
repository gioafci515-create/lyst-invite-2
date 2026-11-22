import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/auth";
import { isGalleryMedia, listContributions, type Contribution } from "@/lib/contrib";
import { getEventConfig } from "@/lib/eventConfig";
import { getTaskDefs } from "@/lib/tasks";
import { moderatePhotos } from "../actions";
import AdminHeader, { ContribTabs } from "../AdminNav";
import Selection from "./Selection";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "Photos — LYST admin", robots: { index: false } };

const STATUS = { waiting: "Waiting", public: "Public", hidden: "Hidden" } as const;
type Status = keyof typeof STATUS;
/** waiting: nobody has looked yet; public: approved, in the gallery; hidden: a host chose to keep it out */
const statusOf = (r: Contribution): Status => (r.approved === true ? "public" : r.approved === false ? "hidden" : "waiting");
/** tiles per page: enough to work through, few enough for a phone on the venue's network */
const PAGE = 60;

type Query = { status?: string; task?: string; n?: string; ok?: string };

/** the address of this view with some filters changed (anything left out keeps its current value) */
const href = (q: { status: string; task: string; n?: number }) => {
  const p = new URLSearchParams();
  if (q.status !== "waiting") p.set("status", q.status);
  if (q.task !== "any") p.set("task", q.task);
  if (q.n && q.n > PAGE) p.set("n", String(q.n));
  const s = p.toString();
  return `/admin/photos${s ? `?${s}` : ""}`;
};

/**
 * Moderating the gallery during the party, on a phone: every photo and clip as a thumbnail, newest first. Tap tiles to
 * select them, then approve or hide them all at once. Filters: status (waiting first, since that is the work) and task.
 * A plain form underneath, so it works even before the page's script has loaded.
 */
async function Grid({ query }: { query: Query }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const [rows, defs, { config }] = await Promise.all([listContributions(), getTaskDefs(), getEventConfig()]);
  const media = rows.filter(isGalleryMedia);
  const titles = Object.fromEntries(defs.map((d) => [d.id, d.title]));

  const status: Status | "all" = query.status === "all" ? "all" : query.status && query.status in STATUS ? (query.status as Status) : "waiting";
  const taskIds = [...new Set(media.map((r) => r.meta.task).filter((t): t is string => !!t))];
  const task = query.task === "none" || (query.task && taskIds.includes(query.task)) ? query.task : "any";
  const n = Math.max(PAGE, Math.min(2000, Number(query.n) || PAGE));

  const byTask = media.filter((r) => task === "any" || (task === "none" ? !r.meta.task : r.meta.task === task));
  const count = (s: Status | "all") => byTask.filter((r) => s === "all" || statusOf(r) === s).length;
  const matching = byTask.filter((r) => status === "all" || statusOf(r) === status);
  const shown = matching.slice(0, n);
  const back = href({ status, task, n });
  const when = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: config.timezone, hour: "2-digit", minute: "2-digit" });

  return (
    <main className={styles.page}>
      <AdminHeader current="contributions" title="Photos" />
      <ContribTabs current="photos" />

      {query.ok && (
        <p className={styles.note} role="status">
          {query.ok}
        </p>
      )}

      <nav className={styles.filters} aria-label="Status">
        {(["waiting", "public", "hidden", "all"] as const).map((s) => (
          <Link key={s} href={href({ status: s, task })} data-btn aria-current={status === s ? "page" : undefined}>
            {s === "all" ? "All" : STATUS[s]} ({count(s)})
          </Link>
        ))}
      </nav>
      <nav className={styles.filters} aria-label="Task">
        <Link href={href({ status, task: "any" })} data-btn aria-current={task === "any" ? "page" : undefined}>
          Any task
        </Link>
        {taskIds.map((id) => (
          <Link key={id} href={href({ status, task: id })} data-btn aria-current={task === id ? "page" : undefined}>
            {titles[id] ?? id}
          </Link>
        ))}
        <Link href={href({ status, task: "none" })} data-btn aria-current={task === "none" ? "page" : undefined}>
          No task
        </Link>
      </nav>

      {shown.length === 0 ? (
        <p className={styles.empty}>{status === "waiting" ? "Nothing waiting. Every photo and clip here has been looked at." : "Nothing here."}</p>
      ) : (
        <form action={moderatePhotos} id="moderate" className={styles.photoForm}>
          <input type="hidden" name="back" value={back} />
          <ul className={styles.photoGrid} aria-label="Photos and clips, newest first">
            {shown.map((r) => {
              const s = statusOf(r);
              const src = `/admin/file/${r.id}`;
              const label = `${r.file!.mime.startsWith("video/") ? "Clip" : "Photo"} from ${r.name}, ${when(r.createdAt)}, ${STATUS[s].toLowerCase()}`;
              return (
                <li key={r.id} className={styles.tileWrap} data-photo={r.id} data-status={s}>
                  <label className={styles.tile}>
                    <input type="checkbox" name="id" value={r.id} className={styles.tileCheck} aria-label={label} />
                    {r.file!.mime.startsWith("video/") ? (
                      <video src={`${src}#t=0.1`} muted playsInline preload="metadata" aria-hidden />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" loading="lazy" decoding="async" />
                    )}
                    <span className={styles.tileStatus} data-status={s}>
                      {STATUS[s]}
                    </span>
                  </label>
                  <p className={styles.tileMeta}>
                    {r.meta.task ? `${titles[r.meta.task] ?? r.meta.task} · ` : ""}
                    {r.name} · {when(r.createdAt)}{" "}
                    <a href={src} target="_blank" rel="noreferrer">
                      Open
                    </a>
                  </p>
                </li>
              );
            })}
          </ul>
          <div className={styles.moderateBar}>
            <Selection formId="moderate" />
            <button name="approve" value="1" className={styles.btn}>
              Approve selected
            </button>
            <button name="approve" value="0" className={styles.btnGhost}>
              Hide selected
            </button>
          </div>
        </form>
      )}
      {matching.length > shown.length && (
        <p style={{ marginTop: 20 }}>
          <Link className={styles.btnGhost} data-btn href={href({ status, task, n: n + PAGE })}>
            Show {Math.min(PAGE, matching.length - shown.length)} more ({matching.length - shown.length} left)
          </Link>
        </p>
      )}
    </main>
  );
}

async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <Grid query={await searchParams} />;
}

export default function PhotosPage(props: { searchParams: Promise<Query> }) {
  return (
    <Suspense fallback={<main className={styles.page}>Loading…</main>}>
      <Page {...props} />
    </Suspense>
  );
}
