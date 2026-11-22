"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import PushAsk from "@/components/PushAsk";
import { Icon, type IconName } from "@/components/icons";
import { COPY } from "@/lib/copy";
import { timeLabel, whenLabel } from "@/lib/eventState";
import type { GalleryItem } from "@/components/HomeView";
import { readMine } from "@/lib/mine";
import { ROUTE } from "@/lib/sections";
import { useHydrated } from "@/lib/useClient";
import { useMoments } from "@/lib/useMoments";
import { useTaskResults } from "@/lib/useTaskResults";
import type { TaskView } from "@/lib/useTasks";
import m from "./moments.module.css";

type Face = "down" | "open" | "done";
const ICON: Record<TaskView["type"], IconName> = { photo: "camera", voice: "mic", video: "video", text: "note" };

/** this phone's own photo for a moment, newest first (only photos it uploaded itself, with its private key) */
function useThumbs(): Record<string, string> {
  const hydrated = useHydrated();
  const [thumbs, setThumbs] = useState<Record<string, string> | null>(null);
  if (hydrated && thumbs === null) {
    const out: Record<string, string> = {};
    for (const e of readMine()) if (e.task && e.kind === "photo" && !out[e.task]) out[e.task] = `/api/media/${e.id}?k=${e.key}`;
    setThumbs(out);
  }
  return thumbs ?? {};
}

/** One card of the deck. Face down shows only its number and, during the event, when it opens: never what it asks. */
function Card({ t, face, total, tz, thumb, link, asLink = true, i = 0 }: { t: TaskView; face: Face; total: number; tz: string; thumb?: string; link?: boolean; asLink?: boolean; i?: number }) {
  const number = `${t.index + 1} / ${total}`;
  const body =
    face === "down" ? (
      <>
        <span className={m.cardNo}>{number}</span>
        <span className={m.back} aria-hidden>
          UN/
          <br />
          FOLD
        </span>
        <span className={m.cardFoot}>{t.at !== null && link !== false ? COPY.moments.opensAt(timeLabel(new Date(t.at).toISOString(), tz)) : ""}</span>
      </>
    ) : (
      <>
        <span className={m.cardNo}>{number}</span>
        <span className={m.face}>
          {face === "done" && thumb ? <Image src={thumb} alt="" fill unoptimized sizes="160px" style={{ objectFit: "cover" }} /> : <Icon name={ICON[t.type]} />}
        </span>
        <span className={m.cardTitle}>{t.title}</span>
        <span className={m.cardFoot}>{face === "done" ? COPY.moments.collectedLabel : COPY.moments.openNow}</span>
      </>
    );
  return (
    <li className={m.card} data-card={face} data-task={t.id} style={{ "--i": i } as CSSProperties}>
      {face === "open" && asLink ? (
        <Link href={`${ROUTE.tasks}/${encodeURIComponent(t.id)}`} className={m.cardLink} aria-label={`${t.title}, ${COPY.moments.openNow}`}>
          {body}
        </Link>
      ) : (
        <div className={m.cardLink} aria-label={face === "done" ? `${t.title}, ${COPY.moments.collectedLabel}` : number}>
          {body}
        </div>
      )}
    </li>
  );
}

/** how many of everyone's results sit under a task before "N more in the gallery" */
const SHOWN = 9;
/** what a task's results are when they can never be public: voices and notes go to the hosts only */
const KEPT: Partial<Record<TaskView["type"], string>> = { voice: COPY.moments.keptVoice, text: COPY.moments.keptText };

/**
 * One task after the event: its real title and what it asked, whether this phone did it, and what everyone did: the
 * photos and clips the hosts approved for it. Nothing else (no blank face-down card, no "not done").
 */
function TaskResult({ t, total, results, loaded }: { t: TaskView; total: number; results: GalleryItem[]; loaded: boolean }) {
  const shown = results.slice(0, SHOWN);
  return (
    <article className={m.result} data-result={t.id} data-did={t.done || undefined} aria-labelledby={`result-${t.id}`}>
      <p className={m.resultHead}>
        <span className={m.cardNo}>{`${t.index + 1} / ${total}`}</span>
        {t.done && (
          <span className={m.did}>
            <Icon name="check" />
            {COPY.moments.youDid}
          </span>
        )}
      </p>
      <h3 id={`result-${t.id}`} className={m.itemTitle}>
        {t.title}
      </h3>
      <p className={m.itemText}>{t.text}</p>
      {shown.length > 0 ? (
        <>
          <p className={m.resultLabel}>{COPY.moments.everyone(results.length)}</p>
          <ul className={m.results}>
            {shown.map((r) => (
              <li key={r.id} data-kind={r.kind}>
                {r.kind === "video" ? (
                  <video src={`/api/media/${r.id}#t=0.1`} muted playsInline preload="metadata" aria-label="A clip from this task" />
                ) : (
                  <Image src={`/api/media/${r.id}`} alt="A photo from this task" fill unoptimized sizes="(max-width: 700px) 33vw, 160px" style={{ objectFit: "cover" }} />
                )}
              </li>
            ))}
          </ul>
          {results.length > shown.length && (
            <Link href={ROUTE.gallery} className={m.backLink}>
              {COPY.moments.moreInGallery(results.length - shown.length)}
            </Link>
          )}
        </>
      ) : loaded ? (
        <p className={m.note}>{KEPT[t.type] ?? COPY.moments.noneYet}</p>
      ) : null}
    </article>
  );
}

/** After the event: every task with what it asked, this phone's own marks, and what everyone did under each. */
function AfterTasks() {
  const { tasks, collected } = useMoments();
  const { byTask, loaded } = useTaskResults(tasks);
  return (
    <div className={m.screen}>
      <header className={m.head}>
        <h2 className={m.when}>{COPY.moments.afterTitle}</h2>
        {collected > 0 && <p className={m.note}>{COPY.moments.afterDone(collected, tasks.length)}</p>}
      </header>
      <div className={m.resultList}>
        {tasks.map((t) => (
          <TaskResult key={t.id} t={t} total={tasks.length} results={byTask[t.id] ?? []} loaded={loaded} />
        ))}
      </div>
    </div>
  );
}

/**
 * Moments (the night's tasks): the whole deck from the real list, open moments to act on, and what this phone
 * collected. Before the event the deck is face down; after it, the collected deck stays as a keepsake.
 */
export default function MomentsScreen() {
  const { ev, tasks, open, next, collected, loaded } = useMoments();
  const thumbs = useThumbs();
  const total = tasks.length;
  const phase = ev.phase;
  const faceOf = (t: TaskView): Face => (phase === "before" ? "down" : t.done ? "done" : t.open ? "open" : "down");

  if (!loaded && !total) {
    return (
      <div className={m.screen}>
        <p className={m.note} role="status" aria-busy="true">
          …
        </p>
      </div>
    );
  }
  if (phase === "after") return <AfterTasks />;

  return (
    <div className={m.screen}>
      {phase === "before" ? (
        <header className={m.head}>
          <p className={m.when}>{COPY.moments.opensOn(whenLabel(ev.startsAt, ev.timezone))}</p>
          <p className={m.note}>{COPY.moments.opensOnNote}</p>
        </header>
      ) : (
        <header className={m.head}>
          <p className={m.progress}>{COPY.moments.collected(collected, total)}</p>
          <p className={m.note}>{COPY.moments.intro}</p>
        </header>
      )}

      <ol className={m.deck} aria-label={COPY.moments.title}>
        {tasks.map((t, i) => (
          <Card key={t.id} i={i} t={t} face={faceOf(t)} total={total} tz={ev.timezone} thumb={thumbs[t.id]} link={phase === "during"} />
        ))}
      </ol>

      {phase === "during" && (
        <>
          <PushAsk collected={collected} />
          <section aria-labelledby="open-title" className={m.openList}>
            <h2 id="open-title" className={m.sectionTitle}>
              {COPY.moments.openListTitle}
            </h2>
            {open.length ? (
              <ul>
                {open.map((t) => (
                  <li key={t.id} className={m.item} data-open-item={t.id} data-reveal>
                    <div>
                      <p className={m.itemTitle}>{t.title}</p>
                      <p className={m.itemText}>{t.text}</p>
                      {t.count > 1 && <p className={m.itemCount}>{COPY.prompt.progress(t.progress, t.count)}</p>}
                    </div>
                    <Link href={t.action.href} className={m.itemAction} data-btn>
                      {t.action.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={m.note}>
                {collected === total && total > 0 ? COPY.moments.allDone : next ? `${COPY.moments.nothingOpen} ${COPY.live.next(timeLabel(new Date(next.at!).toISOString(), ev.timezone))}.` : COPY.moments.nothingOpen}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/**
 * One moment, as a table card's QR code opens it: the prompt only when it is open, its unlock time when it isn't
 * (never the prompt), the keepsake after the event. An unknown id goes to the whole deck.
 */
export function MomentScreen({ id }: { id: string }) {
  const router = useRouter();
  const { ev, tasks, loaded, collected } = useMoments();
  const thumbs = useThumbs();
  const results = useTaskResults(tasks);
  const t = tasks.find((x) => x.id === id);
  const unknown = loaded && tasks.length > 0 && !t;
  useEffect(() => {
    if (unknown) router.replace(ROUTE.tasks);
  }, [unknown, router]);
  if (!t) {
    return (
      <div className={m.screen}>
        <p className={m.note} role="status" aria-busy={!unknown}>
          {unknown ? COPY.moments.unknown : "…"}
        </p>
      </div>
    );
  }
  const phase = ev.phase;
  const total = tasks.length;
  if (phase === "after") {
    return (
      <div className={m.screen}>
        <TaskResult t={t} total={total} results={results.byTask[t.id] ?? []} loaded={results.loaded} />
        <Link href={ROUTE.tasks} className={m.backLink}>
          {COPY.moments.allMoments(total)}
        </Link>
      </div>
    );
  }
  const face: Face = phase === "before" ? "down" : t.done ? "done" : t.open ? "open" : "down";
  return (
    <div className={m.screen}>
      <ol className={`${m.deck} ${m.single}`} aria-label={COPY.moments.title}>
        <Card t={t} face={face} asLink={false} total={total} tz={ev.timezone} thumb={thumbs[t.id]} link={phase === "during"} />
      </ol>
      {phase === "before" ? (
        <p className={m.when}>{COPY.moments.opensOn(whenLabel(ev.startsAt, ev.timezone))}</p>
      ) : face === "down" && t.at !== null ? (
        <p className={m.when} data-locked>
          {COPY.moments.opensAt(timeLabel(new Date(t.at).toISOString(), ev.timezone))}.
        </p>
      ) : face === "open" ? (
        <section className={m.item} data-open-item={t.id}>
          <div>
            <p className={m.itemTitle}>{t.title}</p>
            <p className={m.itemText}>{t.text}</p>
            {t.count > 1 && <p className={m.itemCount}>{COPY.prompt.progress(t.progress, t.count)}</p>}
          </div>
          <Link href={t.action.href} className={m.itemAction} data-btn>
            {t.action.label}
          </Link>
        </section>
      ) : (
        <p className={m.when}>{face === "done" ? COPY.moments.collectedLabel : COPY.moments.notCollected}.</p>
      )}
      {phase === "during" && <PushAsk collected={collected} />}
      <Link href={ROUTE.tasks} className={m.backLink}>
        {COPY.moments.allMoments(total)}
      </Link>
    </div>
  );
}
