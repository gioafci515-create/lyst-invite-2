// The hosts' side: one admin header on every page, the photo grid for moderating during the party (select, approve or
// hide many at once, filters by status and task), the cleaned-up contributions list (no poll votes, no voter ids, filters
// in the hosts' words) and every admin page at phone width. Uses the LOCAL store only (data/kv.json), restored at the end.
import fs from "node:fs";
import { ORIGIN, open, reporter, sleep } from "./helpers.mjs";

const { ok, done } = reporter();
const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const KV = ROOT + "data/kv.json";
const backup = fs.existsSync(KV) ? fs.readFileSync(KV) : null;
const env = Object.fromEntries(
  fs.readFileSync(ROOT + ".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const db = () => (fs.existsSync(KV) ? JSON.parse(fs.readFileSync(KV, "utf8")) : {});
const saveDb = (d) => fs.writeFileSync(KV, JSON.stringify(d, null, 2));

async function admin({ w = 1280, h = 900, mobile = false } = {}) {
  const a = await open({ path: "/admin/login", w, h, mobile, wait: 2500 });
  await a.page.ev(`(() => { const i = document.querySelector('input[name=password]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(env.ADMIN_PASSWORD)}); i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('form').requestSubmit(); })()`);
  await sleep(2500);
  a.go = async (path) => {
    await a.page.send("Page.navigate", { url: ORIGIN + path });
    await sleep(2800);
    return a.page.ev("document.body.innerText");
  };
  return a;
}

const at = (min) => `2026-11-14T21:${String(min).padStart(2, "0")}:00.000Z`;
const media = (id, min, extra = {}) => ({ id, createdAt: at(min), type: "photo", name: "Guest " + id, text: "", meta: {}, file: { name: id + ".png", mime: "image/png", size: 1, local: "00000000-0000-0000-0000-0000000000" + String(min).padStart(2, "0") }, ...extra });

try {
  {
    const d = db();
    d.contribs = {
      w1: media("w1", 1, { meta: { task: "frames" } }),
      w2: media("w2", 2, { meta: { task: "frames" } }),
      w3: media("w3", 3, { meta: { task: "hands" } }),
      w4: media("w4", 4),
      p1: media("p1", 5, { approved: true, meta: { task: "frames" } }),
      h1: media("h1", 6, { approved: false }),
      vote: { id: "vote", createdAt: at(7), type: "poll", name: "Guest", text: "", meta: { question: "Which room?", choice: "A", voter: "voter-secret-123" } },
      q1: { id: "q1", createdAt: at(8), type: "question", name: "Bea", text: "When does the press start?", meta: { reveal: "now" } },
      l1: { id: "l1", createdAt: at(9), type: "letter", name: "Bea", text: "Read me tonight.", meta: {} },
      s1: { id: "s1", createdAt: at(10), type: "forlater", name: "Ada", text: "Sealed words.", meta: { openAt: "2027-11-14" }, openAt: "2027-11-13T23:00:00.000Z" },
    };
    delete d["event:config"];
    saveDb(d);
  }

  /* ------------------------------------------------------------------ 1. one admin header */
  console.log("--- 1. one admin header on every page");
  const a = await admin();
  const PAGES = [
    ["/admin", "RSVPs"],
    ["/admin/event", "Event"],
    ["/admin/tasks", "Tasks"],
    ["/admin/live", "Live room"],
    ["/admin/contributions", "Contributions"],
    ["/admin/photos", "Contributions"],
    ["/admin/capsule", "Contributions"],
  ];
  for (const [path, current] of PAGES) {
    await a.go(path);
    const nav = await a.page.ev(`(() => { const n = document.querySelector('nav[aria-label=Admin]'); return n ? [...n.querySelectorAll('a, button')].map(e => e.textContent.trim() + (e.getAttribute('aria-current') === 'page' ? '*' : '')).join('|') : ''; })()`);
    const want = ["RSVPs", "Event", "Tasks", "Live room", "Contributions", "Export", "Sign out"].map((l) => (l === current ? l + "*" : l)).join("|");
    ok(`${path}: the shared admin nav, ${current} marked`, nav === want, nav);
  }

  /* ------------------------------------------------------------------ 2. photos: a grid to moderate */
  console.log("\n--- 2. photos: select many, approve or hide at once");
  {
    let t = await a.go("/admin/photos");
    const tiles = () => a.page.ev(`[...document.querySelectorAll('[data-photo]')].map(e => e.dataset.photo).join(',')`);
    ok("opens on what is waiting, newest first (photos only, nothing else)", (await tiles()) === "w4,w3,w2,w1", await tiles());
    ok("status filters with counts: waiting / public / hidden / all", /Waiting \(4\)/.test(t) && /Public \(1\)/.test(t) && /Hidden \(1\)/.test(t) && /All \(6\)/.test(t));
    ok("each tile says its task and who sent it", /Three frames · Guest w1/.test(t) && /Hidden hands · Guest w3/.test(t));
    await a.go("/admin/photos?task=frames");
    ok("filter by task: only that task's photos", (await tiles()) === "w2,w1", await tiles());
    await a.go("/admin/photos");
    // tap two tiles (each tile is a checkbox), then "Approve selected"
    await a.page.ev(`for (const id of ['w1', 'w3']) document.querySelector('[data-photo=' + id + '] label').click()`);
    await sleep(200);
    ok("selecting shows how many are selected", (await a.page.ev(`document.querySelector('[data-selected]')?.dataset.selected`)) === "2");
    await a.page.ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Approve selected').click()`);
    await sleep(3500);
    const after1 = db().contribs;
    ok("approve selected: both are public, the rest untouched", after1.w1.approved === true && after1.w3.approved === true && after1.w2.approved === undefined && after1.w4.approved === undefined);
    ok("…and the grid is back on the same filter with a note", /2 items approved/.test(await a.page.ev("document.body.innerText")) && (await tiles()) === "w4,w2", await tiles());
    await a.page.ev(`document.querySelector('[data-photo=w2] label').click()`);
    await a.page.ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Hide selected').click()`);
    await sleep(3500);
    ok("hide selected: hidden, and no longer waiting", db().contribs.w2.approved === false && (await tiles()) === "w4", await tiles());
    await a.go("/admin/photos?status=public");
    ok("public filter: what the gallery shows", (await tiles()) === "p1,w3,w1", await tiles());
    const gallery = await (await fetch(ORIGIN + "/api/gallery")).json();
    ok("the approved ones are what guests' gallery lists", gallery.map((g) => g.id).sort().join(",") === "p1,w1,w3", JSON.stringify(gallery.map((g) => g.id)));
  }

  /* ------------------------------------------------------------------ 3. contributions: the hosts' words, no votes */
  console.log("\n--- 3. contributions, cleaned up");
  {
    const t = await a.go("/admin/contributions");
    const filters = await a.page.ev(`[...document.querySelectorAll('nav[aria-label=Filter] a')].map(e => e.textContent.trim().replace(/ \\(\\d+\\)$/, '')).join('|')`);
    ok("filters in the hosts' words", filters === "All|Photos|Clips|Voice|Letters|Questions", filters);
    ok("no poll votes in the list, and never a voter id", !(await a.page.ev(`!!document.querySelector('[data-row=poll]')`)) && !(await a.page.ev("document.body.innerHTML")).includes("voter-secret-123"));
    ok("no device details (zoom, flash, size); a question says whether it may be read out", !/zoom:|flash:|\bw: \d/.test(t) && /May be read out tonight/.test(t));
    ok("a sealed letter: listed with its day, never its words or its sender", /Sealed until 14 November 2027/.test(t) && !/Sealed words\./.test(t) && !/>Ada</.test(await a.page.ev("document.body.innerHTML")));
    const old = await a.go("/admin/contributions?type=forlater");
    ok("an old ?type= link lands on the matching filter", (await a.page.ev(`document.querySelector('nav[aria-label=Filter] a[aria-current=page]')?.textContent`))?.startsWith("Letters") && /Read me tonight\./.test(old));
  }
  await a.close();

  /* ------------------------------------------------------------------ 4. every admin page at 375px */
  console.log("\n--- 4. every admin page works at 375px wide");
  {
    const p = await admin({ w: 375, h: 812, mobile: true });
    for (const [path] of PAGES) {
      await p.go(path);
      const r = await p.page.ev(`(() => ({ over: document.documentElement.scrollWidth - innerWidth, rows: [...document.querySelectorAll('table tbody tr')].map(tr => getComputedStyle(tr).display) }))()`);
      ok(`${path} at 375px: no sideways scrolling${r.rows.length ? ", table rows are stacked cards" : ""}`, r.over <= 1 && r.rows.every((d) => d === "block"), JSON.stringify(r).slice(0, 120));
    }
    await p.go("/admin/contributions");
    ok("on a phone each card names its fields", await p.page.ev(`(() => { const td = document.querySelector('table tbody td[data-label]'); return !!td && getComputedStyle(td, '::before').content.includes(td.dataset.label); })()`));
    await p.go("/admin/photos?status=all");
    ok("the photo grid at 375px: three across, actions stay in reach", await p.page.ev(`(() => { const g = document.querySelector('[class*=photoGrid]'); const bar = document.querySelector('[class*=moderateBar]'); return getComputedStyle(g).gridTemplateColumns.split(' ').length === 3 && getComputedStyle(bar).position === 'sticky'; })()`));
    await p.close();
  }
} finally {
  if (backup) fs.writeFileSync(KV, backup);
  else if (fs.existsSync(KV)) fs.rmSync(KV);
}
process.exit(done() ? 1 : 0);
