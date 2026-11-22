import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/auth";
import { isSealed, LEGACY_LATER, listContributions } from "@/lib/contrib";
import { getEventConfig } from "@/lib/eventConfig";
import AdminHeader, { ContribTabs } from "../AdminNav";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "Time capsule — LYST admin", robots: { index: false } };

/** the day a message opens, on the event's calendar (the hosts' timezone setting) */
const dayIn = (iso: string, timeZone: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" });

/**
 * The time capsule: the hosts' view of the archive (guests no longer have a capsule screen; they seal letters). What is
 * sealed, how many, and when each opens. Never the content: a sealed letter can't be read by anyone before its day. Once
 * its day has come it is listed with the letters in Contributions. Capsule names guests gave before the capsule became
 * the letter stay listed here in full: they were never sealed.
 */
async function Archive() {
  if (!(await isAdmin())) redirect("/admin/login");
  const now = new Date().getTime();
  const { timezone } = (await getEventConfig()).config;
  const day = (iso: string) => dayIn(iso, timezone);
  const all = await listContributions();
  const forLater = all.filter((r) => r.type === "forlater");
  const sealed = forLater.filter((r) => isSealed(r, now));
  const opened = forLater.length - sealed.length;
  const byDay = new Map<string, number>();
  for (const r of sealed) byDay.set(r.openAt!, (byDay.get(r.openAt!) ?? 0) + 1);
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
  const legacy = LEGACY_LATER.map((t) => [t, all.filter((r) => r.type === t).length] as const).filter(([, n]) => n > 0);
  const legacyName: Record<string, string> = { later: "messages for later" };
  const named = all.filter((r) => r.type === "capsule");

  return (
    <main className={styles.page}>
      <AdminHeader current="contributions" title="Time capsule" />
      <ContribTabs current="capsule" />

      <section className={styles.stats} aria-label="The archive">
        <div>
          <b>{sealed.length}</b>
          <span>Sealed: nobody can read these yet, the hosts included</span>
        </div>
        <div>
          <b>{days.length ? day(days[0][0]).replace(/^\w+, /, "") : "—"}</b>
          <span>{days.length ? "The next one opens" : "Nothing is waiting to open"}</span>
        </div>
        <div>
          <b>{opened}</b>
          <span>Opened: readable in Contributions</span>
        </div>
      </section>

      {days.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Opens</th>
                <th>Sealed letters</th>
              </tr>
            </thead>
            <tbody>
              {days.map(([d, n]) => (
                <tr key={d}>
                  <td data-label="Opens">{day(d)}</td>
                  <td data-label="Sealed letters">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.empty}>Nothing sealed yet. Guests seal letters from &ldquo;Write a letter&rdquo; by choosing a day.</p>
      )}

      {named.length > 0 && (
        <section style={{ marginTop: 28 }} aria-labelledby="named-title">
          <h2 id="named-title" className={styles.h2}>
            Names guests gave the capsule
          </h2>
          <p className={styles.note}>From before the capsule became the letter. Never sealed, so they are shown in full.</p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name for the capsule</th>
                  <th>Day they picked</th>
                  <th>From</th>
                </tr>
              </thead>
              <tbody>
                {named.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Name">{r.text}</td>
                    <td data-label="Day">{/^\d{4}-\d{2}-\d{2}$/.test(r.meta.unlock ?? "") ? day(`${r.meta.unlock}T12:00:00Z`) : "—"}</td>
                    <td data-label="From">{r.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {legacy.length > 0 && (
        <p className={styles.note} style={{ marginTop: 20 }}>
          From before &ldquo;for later&rdquo; existed:{" "}
          {legacy.map(([t, n], i) => (
            <span key={t}>
              {i > 0 && ", "}
              <Link href="/admin/contributions?show=letters">
                {n} {legacyName[t]}
              </Link>
            </span>
          ))}
          . They were never sealed and stay readable as they always were.
        </p>
      )}
    </main>
  );
}

export default function CapsuleArchivePage() {
  return (
    <Suspense fallback={<main className={styles.page}>Loading…</main>}>
      <Archive />
    </Suspense>
  );
}
