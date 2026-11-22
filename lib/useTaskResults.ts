"use client";

import { useEffect, useState } from "react";
import type { GalleryItem } from "@/components/HomeView";
import { useEvent } from "./eventStore";

/** the approved gallery, asked for at most once a minute however many parts of the page want it (menu, bar, tasks) */
let cache: { at: number; rows: Promise<GalleryItem[]> } | null = null;
function approved(): Promise<GalleryItem[]> {
  if (!cache || Date.now() - cache.at > 60_000) {
    const rows = fetch("/api/gallery", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((v: unknown) => (Array.isArray(v) ? (v as GalleryItem[]) : []))
      .catch(() => [] as GalleryItem[]);
    cache = { at: Date.now(), rows };
  }
  return cache.rows;
}

/**
 * After the event: the approved gallery photos and clips, grouped by the task they were taken for ("what everyone did").
 * Only what the hosts approved, so with the gallery switched off there are no results at all. `loaded` stays false until
 * the server has answered: nothing is shown or hidden on a guess. `tasks` is the caller's own task list (it already
 * polls it), so this asks for nothing more than the gallery.
 */
export function useTaskResults(tasks: readonly { id: string }[]): { byTask: Record<string, GalleryItem[]>; any: boolean; loaded: boolean } {
  const ev = useEvent();
  const on = ev.phase === "after" && ev.enabled("gallery") && ev.enabled("tasks");
  const [rows, setRows] = useState<GalleryItem[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    approved().then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [on]);
  const byTask: Record<string, GalleryItem[]> = {};
  for (const r of on ? (rows ?? []) : []) if (r.task) (byTask[r.task] ??= []).push(r);
  // results only count for a task guests can still see (a task the hosts removed has no card to sit under)
  return { byTask, any: tasks.some((t) => (byTask[t.id]?.length ?? 0) > 0), loaded: !on || rows !== null };
}
