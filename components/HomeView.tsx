"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, ViewTransition } from "react";
import { useEvent } from "@/lib/eventStore";
import { HASH_ROUTE, ROUTE } from "@/lib/sections";
import SiteHeader, { Wordmark } from "./SiteHeader";
import QuickBar from "./QuickBar";
import InviteScreen from "./screens/InviteScreen";
import NightIndex from "./NightIndex";
import NightLayer from "./NightLayer";
import styles from "./site.module.css";

export type GalleryItem = { id: string; kind: "photo" | "video"; w?: number; h?: number; /** the task it was taken for */ task?: string };
/** counts for the after-the-event recap (only numbers above zero are ever shown) */
export type Recap = { photos: number; clips: number; voices: number; letters: number };

/**
 * Old in-page links (/#voice, /#later, /#camera, …) now have routes. Forward them before anything else happens.
 * Anchors that only exist on the invitation (programme, rsvp) are forwarded once the invitation is no longer shown.
 */
function useHashForward() {
  const router = useRouter();
  const ev = useEvent();
  useLayoutEffect(() => {
    const go = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id) return;
      let to: string | undefined = HASH_ROUTE[id];
      if (!to && !document.getElementById(id)) to = id === "programme" ? ROUTE.programme : id === "rsvp" ? ROUTE.details : undefined;
      if (to) router.replace(to);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [router, ev.phase]);
}

/**
 * The foot of the home page: the mark and how to reach the hosts. No index of links: the header menus (desktop) and the
 * menu sheet (phone) already list everything, so a third list only repeated them.
 */
function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div>
        <p className={styles.footerMark}>
          <Wordmark className={styles.footerWordmark} />
          <span>Invitations</span>
        </p>
        <p className={styles.footerNote}>
          Questions for the hosts: <a href="mailto:hello@lyst.events">hello@lyst.events</a>. This invitation is for named guests only.
        </p>
      </div>
    </footer>
  );
}

/** The home page: the invitation before the event, tonight's actions during it, memories after it. */
export default function HomeView({ gallery, recap = null }: { gallery: GalleryItem[] | null; recap?: Recap | null }) {
  const ev = useEvent();
  useHashForward();
  return (
    <>
      <SiteHeader />
      <ViewTransition enter="page-in" exit="page-out" default="none">
        <div className={styles.page}>
          <main id="main">{ev.phase === "before" ? <InviteScreen /> : <NightIndex gallery={gallery} recap={recap} />}</main>
          <SiteFooter />
        </div>
      </ViewTransition>
      <QuickBar />
      <NightLayer />
    </>
  );
}
