"use client";

import { useEffect, useRef, useState } from "react";
import { COPY } from "@/lib/copy";
import { EVENT } from "@/lib/identity";
import { readMine } from "@/lib/mine";
import { useHydrated } from "@/lib/useClient";
import type { GalleryItem } from "./HomeView";
import styles from "./nightindex.module.css";

const C = COPY.recap;

/**
 * The story card after the event: a preview of the 9:16 image the server draws (/api/recap), "Share" where the phone can
 * share a file (the Web Share API), and "Save image" everywhere. The photo on it is this phone's own approved photo when
 * it has one (only the server's approved list counts), else the night's newest approved one, else the event's cover.
 */
export default function RecapShare({ approved }: { approved: GalleryItem[] | null }) {
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // a card the server couldn't draw takes the whole block with it: never a broken image with buttons under it
  const [unavailable, setUnavailable] = useState(false);
  const preview = useRef<HTMLImageElement>(null);
  // this phone's uploads that the hosts approved, newest first (readMine keeps them newest first)
  const ownApproved = hydrated && approved ? readMine().find((m) => m.kind === "photo" && approved.some((a) => a.id === m.id)) : undefined;
  const src = `/api/recap${ownApproved ? `?photo=${encodeURIComponent(ownApproved.id)}` : ""}`;
  // sharing a file is a phone feature; asked once the page runs in the browser, never guessed on the server
  const canShare =
    hydrated &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([new Uint8Array(1)], C.filename, { type: "image/png" })] });

  // an error that fired before the page was interactive is missed by onError: check what the image ended up as
  useEffect(() => {
    const img = preview.current;
    if (img?.complete && img.naturalWidth === 0) setUnavailable(true);
  }, [src]);

  async function share() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error();
      const file = new File([await res.blob()], C.filename, { type: "image/png" });
      await navigator.share({ files: [file], title: EVENT.title });
    } catch (e) {
      // closing the share sheet is not a failure
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(C.failed);
    } finally {
      setBusy(false);
    }
  }

  if (unavailable) return null;
  return (
    <section className={styles.story} aria-labelledby="story-card-title" data-recap-card data-reveal>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={preview} className={styles.storyPreview} src={src} alt={C.alt} width={1080} height={1920} loading="lazy" onError={() => setUnavailable(true)} />
      <div className={styles.storyCopy}>
        <h3 id="story-card-title" className={styles.moreLabel}>
          {C.title}
        </h3>
        <p className={styles.leadLine}>{C.line}</p>
        <div className={styles.leadActions}>
          {canShare && (
            <button type="button" className={styles.leadCta} data-btn onClick={share} disabled={busy} aria-busy={busy || undefined}>
              {busy ? C.working : C.share}
            </button>
          )}
          <a href={src} download={C.filename} className={canShare ? styles.leadLink : styles.leadCta} data-btn={canShare ? undefined : true}>
            {C.save}
          </a>
        </div>
        {error && (
          <p className={styles.storyError} role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
