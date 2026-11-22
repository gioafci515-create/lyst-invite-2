import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/auth";
import { isGalleryMedia, isSealed, listContributions, type Contribution, type ContribType } from "@/lib/contrib";
import { getEventConfig } from "@/lib/eventConfig";
import { getTaskDefs } from "@/lib/tasks";
import { removeContribution, setMediaApproval } from "../actions";
import AdminHeader, { ContribTabs } from "../AdminNav";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "Contributions — LYST admin", robots: { index: false } };

/**
 * What a host filters by, in their words. Each filter is the stored types behind it: the letter covers both of its rules
 * ("letter", read at once; "forlater", sealed until its day) and what came before them (old messages for later and the
 * names guests gave the old capsule), so nothing stored is ever out of reach. Poll votes are not listed at all: the poll
 * shows its own tally on the Live room page, and a vote is only a voter's id and a choice.
 */
const FILTERS = {
  photos: { label: "Photos", types: ["photo", "challenge"] },
  clips: { label: "Clips", types: ["video"] },
  voice: { label: "Voice", types: ["voice"] },
  letters: { label: "Letters", types: ["letter", "forlater", "later", "capsule"] },
  questions: { label: "Questions", types: ["question"] },
} satisfies Record<string, { label: string; types: ContribType[] }>;
type Filter = keyof typeof FILTERS;
const LISTED = new Set<ContribType>(Object.values(FILTERS).flatMap((f) => f.types));

/** a stored type, as a host reads it in the list */
const KIND: Partial<Record<ContribType, string>> = {
  photo: "Photo",
  challenge: "Live-room photo",
  video: "Clip",
  voice: "Voice",
  letter: "Letter",
  forlater: "Letter",
  later: "Letter (old)",
  capsule: "Capsule name (old)",
  question: "Question",
};

/** old ?type= links (bookmarked before the filters were renamed) still land on the right filter */
const FROM_TYPE: Partial<Record<string, Filter>> = { photo: "photos", challenge: "photos", video: "clips", voice: "voice", letter: "letters", forlater: "letters", later: "letters", capsule: "letters", question: "questions" };

async function List({ filter }: { filter?: Filter }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const [all, defs, { config }] = await Promise.all([listContributions(), getTaskDefs(), getEventConfig()]);
  const titles = Object.fromEntries(defs.map((d) => [d.id, d.title]));
  const now = new Date().getTime();
  const tz = config.timezone;
  const day = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "long", year: "numeric" });
  const received = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const listed = all.filter((r) => LISTED.has(r.type));
  const count = (f: Filter) => listed.filter((r) => (FILTERS[f].types as ContribType[]).includes(r.type)).length;
  const rows = filter ? listed.filter((r) => (FILTERS[filter].types as ContribType[]).includes(r.type)) : listed;
  const sealedCount = listed.filter((r) => isSealed(r, now)).length;
  const lettersView = filter === "letters";

  /** for letters: whether the hosts can read it now, and why */
  const reading = (r: Contribution): string => {
    if (r.type === "forlater") return isSealed(r, now) ? `Sealed until ${day(new Date(r.openAt!))}` : `Opened ${day(new Date(r.openAt!))} (was sealed)`;
    if (r.type === "letter") return "Read now";
    if (r.type === "later") return "Read now (never sealed)";
    if (r.type === "capsule") return /^\d{4}-\d{2}-\d{2}$/.test(r.meta.unlock ?? "") ? `Day picked: ${day(new Date(`${r.meta.unlock}T12:00:00Z`))}` : "—";
    return "";
  };

  /** the details worth a host's eye, in words; device settings (zoom, flash, size) and anything about voters never */
  const details = (r: Contribution): string => {
    const m = r.meta ?? {};
    const out: string[] = [];
    if (m.task) out.push(`Task: ${titles[m.task] ?? m.task}`);
    if (m.late) out.push(m.late);
    if (m.challenge) out.push(`Challenge: ${m.challenge}`);
    if (m.duration) out.push(m.duration);
    if (m.format === "written") out.push("Written instead of recorded");
    if (m.source === "library") out.push("From the photo library");
    if (r.type === "question") out.push(m.reveal === "now" ? "May be read out tonight" : "Not for reading out");
    if (!lettersView && (r.type === "letter" || r.type === "forlater" || r.type === "later" || r.type === "capsule")) out.push(reading(r));
    return out.join(" · ");
  };

  return (
    <main className={styles.page}>
      <AdminHeader current="contributions" title="Contributions" />
      <ContribTabs current="list" />

      {sealedCount > 0 && (
        <p className={styles.note} data-sealed={sealedCount} style={{ marginTop: 16 }}>
          {sealedCount} {sealedCount === 1 ? "letter is" : "letters are"} sealed: listed with the day each opens, but nobody can read them before then, you
          included. <Link href="/admin/capsule">The time capsule</Link> shows them by day.
        </p>
      )}

      <nav className={styles.filters} aria-label="Filter">
        <Link href="/admin/contributions" data-btn aria-current={!filter ? "page" : undefined}>
          All ({listed.length})
        </Link>
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link key={f} href={`/admin/contributions?show=${f}`} data-btn aria-current={filter === f ? "page" : undefined}>
            {FILTERS[f].label} ({count(f)})
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className={styles.empty}>Nothing here yet.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Received</th>
                <th>Kind</th>
                <th>From</th>
                <th>Content</th>
                {lettersView && <th>Can you read it?</th>}
                <th>Details</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const sealed = isSealed(r, now);
                return (
                  <tr key={r.id} data-row={r.type} data-sealed={sealed || undefined}>
                    <td data-label="Received">{received(r.createdAt)}</td>
                    <td data-label="Kind">{KIND[r.type] ?? r.type}</td>
                    {/* a sealed letter keeps everything to itself until its day, its sender included */}
                    <td data-label="From">{sealed ? "—" : r.name}</td>
                    <td data-label="Content">
                      {sealed ? (
                        <p className={styles.note}>Sealed until {day(new Date(r.openAt!))}.</p>
                      ) : (
                        <>
                          {r.text && <p style={{ whiteSpace: "pre-wrap", maxWidth: 420 }}>{r.text}</p>}
                          {r.file?.mime.startsWith("audio/") && <audio controls preload="none" src={`/admin/file/${r.id}`} />}
                          {r.file?.mime.startsWith("video/") && <video controls preload="none" width={260} src={`/admin/file/${r.id}`} />}
                          {r.file?.mime.startsWith("image/") && (
                            <a href={`/admin/file/${r.id}`} target="_blank" rel="noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={`/admin/file/${r.id}`} alt="" width={120} loading="lazy" />
                            </a>
                          )}
                          {!r.text && !r.file && "—"}
                        </>
                      )}
                    </td>
                    {lettersView && <td data-label="Can you read it?">{reading(r)}</td>}
                    <td data-label="Details">{(sealed ? "" : details(r)) || "—"}</td>
                    <td>
                      {isGalleryMedia(r) && (
                        <form action={setMediaApproval} style={{ marginBottom: 4 }}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="approve" value={r.approved ? "0" : "1"} />
                          <span className={`${styles.status} ${r.approved ? styles.yes : styles.pending}`}>{r.approved ? "public" : r.approved === false ? "hidden" : "waiting"}</span>{" "}
                          <button className={styles.del}>{r.approved ? "Hide" : "Approve"}</button>
                        </form>
                      )}
                      {!sealed && (
                        <form action={removeContribution}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className={styles.del} aria-label={`Delete this ${(KIND[r.type] ?? "item").toLowerCase()}`}>
                            Delete
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

async function Page({ searchParams }: { searchParams: Promise<{ show?: string; type?: string }> }) {
  const { show, type } = await searchParams;
  const filter = show && show in FILTERS ? (show as Filter) : type ? FROM_TYPE[type] : undefined;
  return <List filter={filter} />;
}

export default function ContributionsPage(props: { searchParams: Promise<{ show?: string; type?: string }> }) {
  return (
    <Suspense fallback={<main className={styles.page}>Loading…</main>}>
      <Page {...props} />
    </Suspense>
  );
}
