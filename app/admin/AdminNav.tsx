import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "./actions";
import styles from "./admin.module.css";

export type AdminSection = "rsvps" | "event" | "tasks" | "live" | "contributions";

const LINKS: [AdminSection, string, string][] = [
  ["rsvps", "/admin", "RSVPs"],
  ["event", "/admin/event", "Event"],
  ["tasks", "/admin/tasks", "Tasks"],
  ["live", "/admin/live", "Live room"],
  ["contributions", "/admin/contributions", "Contributions"],
];

/**
 * The one header every admin page shares: where you are, and the same way to everywhere else, in the same order, with
 * the current page marked. On a phone the links scroll sideways in one row rather than wrapping into a wall of buttons.
 */
export default function AdminHeader({ current, title, children }: { current: AdminSection; title: string; children?: ReactNode }) {
  return (
    <header className={styles.top}>
      <div>
        <p className={styles.mark}>LYST / admin</p>
        <h1 className={styles.h1}>{title}</h1>
      </div>
      <nav className={styles.adminNav} aria-label="Admin">
        <ul>
          {LINKS.map(([key, href, label]) => (
            <li key={key}>
              <Link href={href} aria-current={key === current ? "page" : undefined}>
                {label}
              </Link>
            </li>
          ))}
          <li>
            {/* a file download, not a page: a plain link so the browser saves it */}
            <a href="/admin/export">Export</a>
          </li>
          <li>
            <form action={logout}>
              <button>Sign out</button>
            </form>
          </li>
        </ul>
      </nav>
      {children}
    </header>
  );
}

export type ContribView = "list" | "photos" | "capsule";

/** Inside Contributions: the full list, the photo grid for moderating, and the time capsule (the sealed archive). */
export function ContribTabs({ current }: { current: ContribView }) {
  const tabs: [ContribView, string, string][] = [
    ["list", "/admin/contributions", "List"],
    ["photos", "/admin/photos", "Photos"],
    ["capsule", "/admin/capsule", "Time capsule"],
  ];
  return (
    <nav className={styles.subNav} aria-label="Contributions">
      {tabs.map(([key, href, label]) => (
        <Link key={key} href={href} aria-current={key === current ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
