// The before / after experience and "for later": the teaser, the ending, the sealed messages, the old routes and the
// copy. Uses the LOCAL store only (data/kv.json), restored at the end.
import fs from "node:fs";
import { AT, ORIGIN, open, reporter, seedStorage, sleep, text } from "./helpers.mjs";

const { ok, done } = reporter();
const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const KV = ROOT + "data/kv.json";
const backup = fs.existsSync(KV) ? fs.readFileSync(KV) : null;
const env = Object.fromEntries(
  fs.readFileSync(ROOT + ".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const db = () => (fs.existsSync(KV) ? JSON.parse(fs.readFileSync(KV, "utf8")) : {});
const saveDb = (d) => fs.writeFileSync(KV, JSON.stringify(d, null, 2));
// the built-in event settings for this run: the test browser's clock decides the phase, whatever the admin forced or
// moved in this LOCAL store (put back exactly as it was at the end)
{
  const d = db();
  delete d["event:config"];
  saveDb(d);
}
const setConfig = (patch) => {
  const d = db();
  d["event:config"] = { ...(d["event:config"] && typeof d["event:config"] === "object" ? d["event:config"] : {}), ...patch };
  saveDb(d);
};
const row = (id, type, extra = {}) => ({ id, createdAt: "2026-11-14T21:00:00.000Z", type, name: "Guest", text: "", meta: {}, ...extra });
const post = async (body) => {
  const res = await fetch(ORIGIN + "/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const body = (c) => c.page.ev("document.body.innerText");

async function admin() {
  const a = await open({ path: "/admin/login", w: 1280, h: 900, mobile: false, wait: 2500 });
  await a.page.ev(`(() => { const i = document.querySelector('input[name=password]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(env.ADMIN_PASSWORD)}); i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('form').requestSubmit(); })()`);
  await sleep(2500);
  a.go = async (path) => {
    await a.page.send("Page.navigate", { url: ORIGIN + path });
    await sleep(2800);
    return a.page.ev("document.body.innerText");
  };
  return a;
}

try {
  /* ------------------------------------------------------------------ 1. before: the teaser */
  console.log("--- 1. before the event: the teaser");
  {
    const c = await open({ path: "/", now: AT.rsvpOpen, wait: 5000 });
    const rows = await c.page.ev(`[...document.querySelectorAll('[data-teaser]')].map(e => e.dataset.teaser).join(',')`);
    ok("every enabled night feature has a row, in order", rows === "camera,tasks,voice,video,live", rows);
    ok("each row says when it opens, from the server's start time", await c.page.ev(`[...document.querySelectorAll('[data-teaser]')].every(e => /Opens Sat 14 Nov, 19:13/.test(e.textContent))`));
    ok("each row has a photo and a 3–5 word line", await c.page.ev(`[...document.querySelectorAll('[data-teaser]')].every(e => e.querySelector('img') && (() => { const l = e.querySelector('h3').textContent.trim().split(/\\s+/).length; return l >= 3 && l <= 5; })())`));
    ok("nothing in it is clickable before it opens", (await c.page.ev(`document.querySelectorAll('section[aria-labelledby=night-title] a, section[aria-labelledby=night-title] button').length`)) === 0);
    ok("it fits in one phone screen", (await c.page.ev(`document.querySelector('section[aria-labelledby=night-title]').getBoundingClientRect().height`)) <= 844);
    ok("the grey 'On the night you'll be able to…' paragraph is gone", !/you.ll be able to/i.test(await body(c)));
    await c.close();
    const off = await open({ path: "/", now: AT.rsvpOpen, modulesOff: ["voice", "live"], wait: 5000 });
    const rows2 = await off.page.ev(`[...document.querySelectorAll('[data-teaser]')].map(e => e.dataset.teaser).join(',')`);
    ok("switched-off features are not teased", rows2 === "camera,tasks,video", rows2);
    await off.close();
  }

  /* ------------------------------------------------------------------ 2. after: an ending */
  console.log("\n--- 2. after the event: thank-you, recap, gallery lead");
  {
    const d = db();
    d.contribs = {
      p1: row("p1", "photo", { approved: true, file: { name: "a.png", mime: "image/png", size: 10, local: "00000000-0000-0000-0000-000000000001" } }),
      v1: row("v1", "voice", { text: "hello" }),
      v2: row("v2", "voice", { text: "hi" }),
    };
    saveDb(d);
    setConfig({ override: "after", thankYou: "" });
    const c = await open({ path: "/", wait: 5000 });
    let t = await body(c);
    ok("an empty thank-you note shows nothing (no invented message)", !/From the hosts/i.test(t) && !(await c.page.ev(`!!document.querySelector('[aria-labelledby=thanks-title]')`)));
    const recap = await c.page.ev(`[...document.querySelectorAll('[aria-labelledby=recap-title] li')].map(l => l.textContent.trim()).join('|')`);
    ok("the recap shows only real counts above zero: 1 photo, 2 voices", recap === "1 photo|2 voices", recap);
    ok("the gallery lead opens a gallery that has something in it", await c.page.ev(`!!document.querySelector('main a[href="/gallery"]')`));
    ok("the story card: a preview of the card and 'Save image'", await c.page.ev(`(() => { const s = document.querySelector('[data-recap-card]'); const a = s && [...s.querySelectorAll('a')].find(x => /Save image/.test(x.textContent)); return !!s && s.querySelector('img').getAttribute('src').startsWith('/api/recap') && !!a && a.hasAttribute('download'); })()`));
    await c.close();
    // the card itself: a 9:16 PNG drawn on the server, after the event only
    const png = Buffer.from(await (await fetch(ORIGIN + "/api/recap")).arrayBuffer());
    ok("the story card is a 1080x1920 PNG", png.subarray(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1920, `${png.length} bytes`);
    const mine = await open({ path: "/", wait: 5000, init: seedStorage({ lyst_mine: JSON.stringify([{ id: "p1", key: "0".repeat(32), kind: "photo", at: "2026-11-14T21:00:00.000Z" }]) }) });
    ok("a phone whose own photo was approved puts that photo on its card", (await mine.page.ev(`document.querySelector('[data-recap-card] img')?.getAttribute('src')`)) === "/api/recap?photo=p1");
    await mine.close();

    setConfig({ thankYou: "Thank you for editing the ending with us." });
    const d2 = db();
    d2.contribs = { v1: row("v1", "voice", { text: "hello" }) };
    saveDb(d2);
    const e = await open({ path: "/", wait: 5000 });
    t = await body(e);
    ok("the hosts' thank-you note comes first", /From the hosts/i.test(t) && /Thank you for editing the ending with us\./.test(t) && t.indexOf("Thank you for editing") < t.search(/What the night left/i));
    ok("nothing approved yet: 'The hosts are choosing the photos. Check back soon.'", /The hosts are choosing the photos\./.test(t) && /Check back soon\./.test(t));
    ok("…and no button into an empty gallery", !(await e.page.ev(`[...document.querySelectorAll('main a')].some(a => a.getAttribute('href') === '/gallery' && /gallery/i.test(a.textContent))`)));
    ok("zero photos, clips and letters are not shown", (await e.page.ev(`[...document.querySelectorAll('[aria-labelledby=recap-title] li')].map(l => l.textContent.trim()).join('|')`)) === "1 voice");
    await e.close();
    setConfig({ override: null, thankYou: "" });
    const early = await fetch(ORIGIN + "/api/recap");
    ok("before the event there is no story card", early.status === 404, String(early.status));
  }

  /* ------------------------------------------------------------------ 3. the letter: read tonight, or sealed until its day */
  console.log("\n--- 3. the letter: read tonight, or sealed until its day (even for the hosts)");
  {
    const d = db();
    d.contribs = {
      old1: row("old1", "letter", { text: "An old live-room letter, readable as always." }),
      old2: row("old2", "later", { text: "An old message for later, readable as always.", meta: { reveal: "2027-11-14" } }),
      old3: row("old3", "capsule", { text: "Old capsule name", meta: { unlock: "2027-11-14" } }),
    };
    saveDb(d);
    // one letter, two rules (each still its own type): "letter" the hosts read at once, "forlater" sealed until its day.
    // The unsealed message for later and the guests' capsule are retired; what is stored stays readable.
    const oldLater = await post({ type: "later", name: "t", text: "new" });
    ok(`a new unsealed "later" is no longer accepted: it points to the letter`, oldLater.status === 410 && /letter/.test(oldLater.body.error ?? ""), `${oldLater.status}`);
    // the letter keeps the live room's hours (it lives there): refused before the night, accepted during it
    const earlyLetter = await post({ type: "letter", name: "Bea", text: "Too early." });
    ok("a letter before the night is refused (the live room isn't open yet)", earlyLetter.status === 403 || earlyLetter.status === 400, `${earlyLetter.status}`);
    setConfig({ override: "during" });
    const letter = await post({ type: "letter", name: "Bea", text: "A letter the hosts can read tonight." });
    ok("a letter to the hosts is accepted (its own rule: the hosts read it at once)", letter.status === 200, JSON.stringify(letter.body));
    ok("…and stored readable, with no sealing date", Object.values(db().contribs).some((r) => r.type === "letter" && r.text === "A letter the hosts can read tonight." && !r.openAt));
    ok("an empty letter is refused", (await post({ type: "letter", name: "Bea", text: "" })).status === 400);
    setConfig({ override: null });
    const capsule = await post({ type: "capsule", name: "", text: "UN/FOLD, opened", meta: { unlock: "2027-11-14" } });
    ok("a new guest capsule is no longer accepted: it points to the letter", capsule.status === 410 && /letter/.test(capsule.body.error ?? ""), `${capsule.status}`);
    const sealed = await post({ type: "forlater", name: "Ada", text: "Open me in 2027.", meta: { openAt: "2027-11-14" } });
    ok("something for later is accepted", sealed.status === 200, JSON.stringify(sealed.body));
    const stored = Object.values(db().contribs).find((r) => r.type === "forlater");
    ok("the server stores when it opens (midnight, Rotterdam)", stored?.openAt === "2027-11-13T23:00:00.000Z", stored?.openAt);
    const early = await post({ type: "forlater", name: "Ada", text: "Too soon.", meta: { openAt: "2026-11-14" } });
    ok("a day before the event is over is refused", early.status === 400, `${early.status}`);
    const byDefault = await post({ type: "forlater", name: "Ada", text: "No day picked." });
    ok("no day picked: it opens a year after the event", byDefault.status === 200 && Object.values(db().contribs).some((r) => r.text === "No day picked." && r.openAt === "2027-11-13T23:00:00.000Z"));

    const a = await admin();
    let t = await a.go("/admin/contributions");
    ok("admin: sealed content is not readable", !/Open me in 2027\.|No day picked\./.test(t) && !/>Ada</.test(await a.page.ev("document.body.innerHTML")));
    ok("admin: the new letter is readable at once, as its rule says", /A letter the hosts can read tonight\./.test(t));
    ok("admin: sealed letters show only that they are sealed and until when", /2 letters are sealed/.test(t) && /Sealed until 14 November 2027/.test(t), (t.match(/\d+ letters? (is|are) sealed[^.]*/) || [""])[0]);
    t = await a.go("/admin/contributions?show=letters");
    ok("admin Letters: one filter for every kind of letter, with whether it can be read now", /Can you read it\?/i.test(t) && /Read now/.test(t) && /Sealed until 14 November 2027/.test(t) && /An old live-room letter/.test(t) && /Old capsule name/.test(t));
    t = await a.go("/admin/contributions");
    ok("admin: old letters, messages for later and capsules are still listed as they are", /An old live-room letter, readable as always\./.test(t) && /An old message for later, readable as always\./.test(t) && /Old capsule name/.test(t));
    t = await a.go("/admin/capsule");
    ok("admin time capsule: what's sealed, how many, when it opens", /Time capsule/.test(t) && /14 November 2027/.test(t) && /\b2\b/.test(t));
    ok("admin time capsule: names guests gave the old capsule stay readable", /Old capsule name/.test(t));
    const id = Object.values(db().contribs).find((r) => r.text === "Open me in 2027.").id;
    const d2 = db();
    d2.contribs[id].file = { name: "x.png", mime: "image/png", size: 1, local: "00000000-0000-0000-0000-000000000002" };
    saveDb(d2);
    const fileStatus = await a.page.ev(`fetch('/admin/file/${id}').then(r => r.status)`);
    ok("admin: a sealed photo can't be opened by its address either", fileStatus === 403, String(fileStatus));
    const d3 = db();
    d3.contribs[id].openAt = "2026-01-01T00:00:00.000Z";
    saveDb(d3);
    t = await a.go("/admin/contributions");
    ok("after its day: it appears in contributions with its content", /Open me in 2027\./.test(t) && /1 letter is sealed/.test(t));
    await a.close();
  }

  /* ------------------------------------------------------------------ 4. routes and copy */
  console.log("\n--- 4. old routes, copy");
  {
    for (const [from, to] of [["/later", "/letter"], ["/for-later", "/letter"], ["/capsule", "/letter"], ["/interact", "/live"]]) {
      const r = await fetch(ORIGIN + from, { redirect: "manual" });
      ok(`${from} redirects to ${to}`, r.status >= 300 && r.status < 400 && new URL(r.headers.get("location"), ORIGIN).pathname === to, `${r.status} ${r.headers.get("location")}`);
    }
    const kept = await fetch(ORIGIN + "/for-later?task=note", { redirect: "manual" });
    ok("an old task link keeps its task on the way", new URL(kept.headers.get("location") ?? "/", ORIGIN).search === "?task=note", kept.headers.get("location"));
    const f = await open({ path: "/letter", now: AT.rsvpOpen, wait: 4500 });
    ok("/letter before the night: one screen with text, an optional photo and an open date (a year after the event by default)", /Write a letter/.test(await text(f.page, "h1")) && (await f.page.ev(`!!document.querySelector('#letter-text') && document.querySelector('input[type=date]').value === '2027-11-14' && [...document.querySelectorAll('button')].some(b => /Add a photo/.test(b.textContent))`)));
    ok("…only sealed until a day (the hosts read letters tonight only while the night is on), and it says so", !(await f.page.ev(`!!document.querySelector('[data-letter-when]')`)) && /not even they can read it before 14 November 2027/.test(await body(f)));
    await f.close();
    // the note task ("sealed and revealed a year from now") is done on this phone, so nothing points the letter at "sealed"
    const g = await open({ path: "/letter", now: AT.duringNoTask, init: seedStorage({ lyst_task_progress: JSON.stringify({ note: 1 }) }), wait: 4500 });
    ok("/letter during the night: write, then choose 'Tonight' or 'Sealed until a day' (tonight first)", (await g.page.ev(`document.querySelector('[data-letter-when]')?.dataset.letterWhen`)) === "tonight" && !(await g.page.ev(`!!document.querySelector('input[type=date]')`)));
    await g.page.ev(`[...document.querySelectorAll('[data-letter-when] label')].find(l => /Sealed/.test(l.textContent)).click()`);
    await sleep(300);
    ok("…choosing 'sealed' brings the day to pick and the sealed promise", (await g.page.ev(`!!document.querySelector('input[type=date]')`)) && /Nobody can read it before 14 November 2027, the hosts included/.test(await body(g)));
    await g.close();
    const n = await open({ path: "/letter?task=note", now: AT.duringNoTask, wait: 4500 });
    ok("/letter from the note task: its prompt on top, and the letter starts sealed (the task asks for a note for later)", (await n.page.ev(`!!document.querySelector('[data-task-prompt=note]') && document.querySelector('[data-letter-when]')?.dataset.letterWhen === 'sealed'`)));
    await n.close();
    const live = await open({ path: "/live", now: AT.duringNoTask, wait: 5000 });
    ok("the live room keeps no second letter: it points to the one letter", await live.page.ev(`(() => { const c = document.querySelector('[data-item=letter]'); return !!c && !c.querySelector('textarea') && !!c.querySelector('a[href="/letter"]'); })()`));
    await live.close();
    const h = await open({ path: "/", now: AT.rsvpOpen, wait: 5000 });
    const t = await h.page.ev("document.body.textContent"); // the words as written (labels are upper-cased by CSS)
    ok("plain RSVP words: 'Are you coming?', 'I'm coming', 'Can't make it'", /Are you coming\?/.test(t) && /I’m coming/.test(t) && /Can’t make it/.test(t) && !/claim a position|joyfully|decline\b/i.test(t));
    ok("the header shows the approved Lyst. wordmark (the supplied image, not typed text), without the unexplained '/ 10'", (await h.page.ev(`(() => { const a = document.querySelector('header a[aria-label="Lyst., home"]'); const i = a && a.querySelector('img[alt="Lyst."]'); return !!i && i.getAttribute('src').includes('/brand/lyst-wordmark.png') && i.naturalWidth > 0; })()`)) && !/LYST \/ 10/.test(t));
    ok("no dinner, supper, wedding, couple or song copy on the invitation", !/\b(dinner|supper|wedding|couple|song)\b/i.test(t));
    await h.close();
  }
} finally {
  if (backup) fs.writeFileSync(KV, backup);
  else if (fs.existsSync(KV)) fs.rmSync(KV);
}
process.exit(done() ? 1 : 0);
