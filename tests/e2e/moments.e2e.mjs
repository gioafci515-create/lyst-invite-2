// Moments (the night's tasks): the live card, the moment inside the camera, no "late" for guests but late data kept,
// the reminder question after the first moment, /tasks/<id> and the old /moments addresses. The clock and the event
// phase are the test browser's (lib helpers); submissions are answered inside the browser, nothing is written.
import fs from "node:fs";
import { AT, FAKE_MEDIA, ORIGIN, clickByName, open, reporter, seedStorage, sleep } from "./helpers.mjs";

const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const KV = ROOT + "data/kv.json";
const backup = fs.existsSync(KV) ? fs.readFileSync(KV) : null;
// the built-in timeline (first moment 19:33 on the night, one every 20 minutes), whatever an earlier run left in the
// LOCAL store; restored at the end
{
  const d = backup ? JSON.parse(backup.toString()) : {};
  d["tasks:start"] = "2026-11-14T18:33:00.000Z";
  delete d["tasks:sentat"];
  delete d["tasks:defs"];
  delete d["tasks:timing"];
  // the built-in event settings: the test browser's clock decides the phase (whatever the admin forced or moved in
  // this store is put back afterwards)
  delete d["event:config"];
  fs.writeFileSync(KV, JSON.stringify(d, null, 2));
}

const { ok, done } = reporter();
const card = (c) => c.page.ev(`(() => { const e = document.querySelector('[data-live-card]'); return e ? e.dataset.liveCard + '|' + e.textContent : ''; })()`);
const body = (c) => c.page.ev("document.body.innerText");
const until = async (fn, ms = 8000) => {
  for (let i = 0; i < ms / 100; i++) {
    if (await fn()) return true;
    await sleep(100);
  }
  return false;
};
const progress = (c, id) => c.page.ev(`JSON.parse(localStorage.getItem('lyst_task_progress') || '{}')[${JSON.stringify(id)}] ?? 0`);

try {
  /* ------------------------------------------------------------------ 1. the live card */
  console.log("--- 1. the live card");
  for (const [label, now] of [["before the event", AT.rsvpOpen], ["after the event", AT.after]]) {
    const c = await open({ path: "/details", now, wait: 5000 });
    ok(`${label}: no live card`, (await card(c)) === "");
    await c.close();
  }
  {
    const c = await open({ path: "/details", now: AT.duringPhotoTask, wait: 6000 });
    const t = await card(c);
    ok("during, a moment open: the live card shows it with one action", /^open\|/.test(t) && /Live now/i.test(t) && /Three frames/.test(t), t.slice(0, 120));
    ok("its action opens the camera with the moment attached", (await c.page.ev(`document.querySelector('[data-live-card] a').getAttribute('href')`)) === "/camera?task=frames");
    await c.close();
  }
  for (const path of ["/", "/camera", "/voice", "/video", "/letter", "/tasks"]) {
    const c = await open({ path, now: AT.duringPhotoTask, wait: 5500 });
    ok(`during: no live card on ${path} (the moment lives in that screen, or home's lead card shows it)`, (await card(c)) === "");
    await c.close();
  }
  {
    const c = await open({ path: "/live", now: AT.duringPhotoTask, w: 375, h: 667, wait: 6000 });
    await c.page.ev(`scrollTo(0, document.documentElement.scrollHeight)`);
    await sleep(400);
    // the last thing a guest can press on the page itself (not the card) is fully above the card
    const clear = await c.page.ev(`(() => { const cardTop = document.querySelector('[data-live-card]').getBoundingClientRect().top; const b = [...document.querySelectorAll('main a[href], main button')].filter(e => !e.closest('[data-live-card]')).pop(); return !!b && b.getBoundingClientRect().bottom <= cardTop; })()`);
    ok("375x667: scrolled to the end, the page's main button sits above the card, never under it", clear);
    await c.page.ev(`[...document.querySelectorAll('[data-live-card] button')].find(b => /hide/i.test(b.textContent)).click()`);
    await sleep(300);
    ok("collapses to a pill: '1 task open'", /^pill\|.*1 task open/i.test(await card(c)), await card(c));
    await c.page.send("Page.reload", {});
    await sleep(5500);
    ok("the pill is remembered for the session", /^pill\|/.test(await card(c)), await card(c));
    await c.close();
  }
  {
    const c = await open({ path: "/details", now: AT.duringPhotoTask, init: seedStorage({ lyst_task_progress: JSON.stringify({ frames: 3 }) }), wait: 6000 });
    const t = await card(c);
    ok("nothing open: 'Next task at 19:53' from the server's schedule, in event time", /^next\|/.test(t) && /Next task at 19:53/i.test(t), t);
    await c.close();
  }

  /* ------------------------------------------------------------------ 2. the moment inside the camera */
  console.log("\n--- 2. the camera counts photos toward the open moment");
  for (const [answer, counts] of [["ok", true], ["error", false]]) {
    const c = await open({ path: "/camera?task=frames", now: AT.duringPhotoTask, flags: FAKE_MEDIA, contribute: [answer], wait: 5000 });
    await clickByName(c.page, /^open camera$/i);
    await until(() => c.page.ev("!!document.querySelector('[data-phase=live]') && document.querySelector('video').videoWidth > 0"));
    ok(`${answer}: the strip over the viewfinder shows the moment and 0 / 3`, await c.page.ev(`/Three frames/.test(document.body.innerText) && /0 \\/ 3/.test(document.body.innerText)`));
    await clickByName(c.page, /^take photo/i);
    await sleep(2500);
    const p = await progress(c, "frames");
    if (counts) ok("a photo the server saved counts toward the moment, with no extra step (1 / 3)", p === 1 && (await c.page.ev(`/1 \\/ 3/.test(document.body.innerText)`)), String(p));
    else ok("a failed upload does not count", p === 0 && (await c.page.ev(`/0 \\/ 3/.test(document.body.innerText)`)), String(p));
    await c.close();
  }
  {
    const c = await open({ path: "/", now: AT.duringPhotoTask, wait: 5500 });
    ok("the bar's camera button carries a dot while a photo moment is open", await c.page.ev(`!!document.querySelector('nav[aria-label="Quick navigation"] [data-moment]')`));
    await c.close();
  }

  /* ------------------------------------------------------------------ 3. no "late" for guests, late data kept */
  console.log("\n--- 3. no 'late' in the guest UI; the late data is still sent");
  for (const path of ["/", "/tasks", "/details", "/camera?task=hands", "/voice?task=voice"]) {
    const c = await open({ path, now: AT.duringNoTask, wait: 5500 });
    ok(`${path}: no 'late' or overdue wording, even long after the window`, !/\b(late|overdue)\b/i.test(await body(c)), ((await body(c)).match(/.{0,30}\blate\b.{0,20}/i) || [""])[0]);
    await c.close();
  }
  {
    const c = await open({ path: "/voice?task=voice", now: AT.duringNoTask, contribute: ["ok"], wait: 5500 });
    ok("the voice screen shows the open moment's prompt at the top", await c.page.ev(`document.querySelector('[data-task-prompt]')?.dataset.taskPrompt === 'voice'`));
    await clickByName(c.page, /^write it instead$/i);
    await sleep(300);
    await c.page.ev(`(() => { const t = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'It sounds like paper.'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await clickByName(c.page, /^send to the hosts$/i);
    await sleep(1500);
    const sent = c.mock.contributeBodies.join("\n");
    ok("a moment done after its window still records how late it was, for the hosts", /"task":"voice"/.test(sent) && /"late":"\d+ min late"/.test(sent), sent.slice(0, 160));
    await c.close();
  }

  /* ------------------------------------------------------------------ 4. reminders only after the first moment */
  console.log("\n--- 4. the reminder question");
  {
    const c = await open({ path: "/tasks", now: AT.duringPhotoTask, wait: 5500 });
    ok("no reminder question before a first moment is collected", !(await c.page.ev(`!!document.querySelector('[data-push-ask]')`)) && !/Notifications are blocked|Turn on phone reminders/i.test(await body(c)));
    await c.close();
    const d = await open({ path: "/tasks", now: AT.duringPhotoTask, init: seedStorage({ lyst_task_progress: JSON.stringify({ frames: 3 }) }), wait: 5500 });
    ok("after the first moment: one line, 'Want a buzz when the next one opens?' with Yes / Not now", /Want a buzz when the next one opens\?/.test(await body(d)) && /Not now/i.test(await body(d)));
    await d.page.ev(`[...document.querySelectorAll('[data-push-ask] button')].find(b => /not now/i.test(b.textContent)).click()`);
    await sleep(300);
    ok("'Not now' puts it away", !(await d.page.ev(`!!document.querySelector('[data-push-ask]')`)));
    await d.close();
  }

  /* ------------------------------------------------------------------ 5. the deck, /tasks/<id>, the old addresses */
  console.log("\n--- 5. the deck and one moment by its address");
  {
    const c = await open({ path: "/tasks", now: AT.duringPhotoTask, wait: 5500 });
    const faces = await c.page.ev(`[...document.querySelectorAll('[data-card]')].map(e => e.dataset.card).join(',')`);
    ok("one card per moment in the real list: the open one highlighted, the rest face down", faces === "open,down,down,down,down", faces);
    ok("face-down cards keep what they ask a surprise", !/Say it out loud|Hidden hands|Say hello on film/.test(await c.page.ev(`document.querySelector('ol').textContent`)));
    ok("progress reads '0 of 5 done'", /0 of 5 done/.test(await body(c)));
    await c.close();
    const b = await open({ path: "/tasks", now: AT.rsvpOpen, wait: 5500 });
    ok("before the event: the face-down deck and when moments open", /Tasks open on Saturday 14 November at 19:13/.test(await body(b)) && (await b.page.ev(`[...document.querySelectorAll('[data-card]')].every(e => e.dataset.card === 'down')`)));
    await b.close();
  }
  {
    const open1 = await open({ path: "/tasks/frames", now: AT.duringPhotoTask, wait: 5500 });
    ok("/tasks/<open id>: the prompt and its action", /Take 3 pictures of the typography/.test(await body(open1)) && (await open1.page.ev(`!!document.querySelector('a[href="/camera?task=frames"]')`)));
    await open1.close();
    const locked = await open({ path: "/tasks/hands", now: AT.duringPhotoTask, wait: 5500 });
    ok("/tasks/<locked id>: when it opens, never what it asks", /Opens 20:13/.test(await body(locked)) && !/Hidden hands|oldest friendship/.test(await body(locked)), (await body(locked)).slice(0, 160));
    await locked.close();
    const unknown = await open({ path: "/tasks/nope-123", now: AT.duringPhotoTask, wait: 6500 });
    ok("/tasks/<unknown id>: lands on the whole deck", (await unknown.page.ev("location.pathname")) === "/tasks");
    await unknown.close();
    const before = await open({ path: "/tasks/frames", now: AT.rsvpOpen, wait: 5500 });
    ok("/tasks/<id> before the event: face down, when moments open, no prompt", /Tasks open on Saturday 14 November/.test(await body(before)) && !/Take 3 pictures/.test(await body(before)));
    await before.close();
  }
  // the tasks were called "moments" for a while: printed table cards and old links still land on the task
  for (const [from, to] of [["/moments", "/tasks"], ["/moments/frames", "/tasks/frames"], ["/participate", "/tasks"], ["/?card=frames", "/tasks/frames"]]) {
    const r = await fetch(ORIGIN + from, { redirect: "manual" });
    ok(`${from} still works: it leads to ${to}`, r.status >= 300 && r.status < 400 && new URL(r.headers.get("location"), ORIGIN).pathname === to, `${r.status} ${r.headers.get("location")}`);
  }

  /* ------------------------------------------------------------------ 6. after the event: titles, your marks, what everyone did */
  console.log("\n--- 6. after the event: every task by its title, this phone's marks, what everyone did");
  {
    const cur = JSON.parse(fs.readFileSync(KV, "utf8"));
    const media = (id, task, approved = true) => ({ id, createdAt: "2026-11-14T21:0" + id.slice(-1) + ":00.000Z", type: "photo", name: "Guest", text: "", meta: task ? { task } : {}, approved, file: { name: "x.png", mime: "image/png", size: 1, local: "00000000-0000-0000-0000-00000000000" + id.slice(-1) } });
    // two approved photos for "Three frames", one waiting (never shown), one approved with no task
    cur.contribs = { m1: media("m1", "frames"), m2: media("m2", "frames"), m3: media("m3", "frames", undefined), m4: media("m4", "") };
    delete cur.contribs.m3.approved;
    fs.writeFileSync(KV, JSON.stringify(cur, null, 2));
    const c = await open({ path: "/tasks", now: AT.after, init: seedStorage({ lyst_task_progress: JSON.stringify({ frames: 3 }) }), wait: 6500 });
    const titles = await c.page.ev(`[...document.querySelectorAll('[data-result] h3')].map(h => h.textContent.trim()).join('|')`);
    ok("after: every task by its real title (no face-down 'UN/FOLD' cards)", titles === "Three frames|Say it out loud|Hidden hands|One line for later|Say hello on film" && !(await c.page.ev(`!!document.querySelector('[data-card]')`)), titles);
    ok("after: no '0 of 5 done' or 'Not done' anywhere", !/\b0 of 5 done|Not done/i.test(await body(c)));
    ok("after: the task this phone did is marked, and only that one", (await c.page.ev(`[...document.querySelectorAll('[data-result][data-did]')].map(e => e.dataset.result).join(',')`)) === "frames");
    ok("after: under the task, the approved photos tagged with it (the waiting one never)", (await c.page.ev(`document.querySelectorAll('[data-result=frames] li').length`)) === 2 && /What everyone did: 2 in the gallery/.test(await c.page.ev(`document.querySelector('[data-result=frames]').textContent`)));
    ok("after: a voice task says its results stay with the hosts", /The voices stay with the hosts/.test(await c.page.ev(`document.querySelector('[data-result=voice]').textContent`)));
    await c.close();
    const home = await open({ path: "/", now: AT.after, wait: 6500 });
    await home.page.ev(`[...document.querySelectorAll('nav[aria-label="Quick navigation"] button')].find(b => b.textContent.includes('Menu')).click()`);
    await sleep(500);
    const sheet = await home.page.ev(`[...document.querySelectorAll('[role=dialog] a')].map(a => a.textContent.trim()).join(',')`);
    ok("after, with results: Tasks is in the menu sheet", /\bTasks\b/.test(sheet), sheet);
    ok("after, with results: the bar's left tab is Tasks (no count badge once the night is over)", (await home.page.ev(`(() => { const a = document.querySelector('nav[aria-label="Quick navigation"] a[href="/tasks"]'); return !!a && !a.querySelector('i'); })()`)) === true);
    await home.close();
    const one = await open({ path: "/tasks/frames", now: AT.after, wait: 6500 });
    ok("after: /tasks/<id> shows that task's title, prompt and what everyone did", (await one.page.ev(`document.querySelectorAll('[data-result=frames] li').length`)) === 2 && /Take 3 pictures of the typography/.test(await body(one)));
    await one.close();
    // nothing approved for any task: Tasks leaves the after-event menu rather than offering an empty grid
    cur.contribs = { m4: media("m4", "") };
    fs.writeFileSync(KV, JSON.stringify(cur, null, 2));
    const e = await open({ path: "/", now: AT.after, wait: 6500 });
    await e.page.ev(`[...document.querySelectorAll('nav[aria-label="Quick navigation"] button')].find(b => b.textContent.includes('Menu')).click()`);
    await sleep(500);
    const sheet2 = await e.page.ev(`[...document.querySelectorAll('[role=dialog] a')].map(a => a.textContent.trim()).join(',')`);
    ok("after, no task results: Tasks is not in the menu sheet (and the sheet is open)", sheet2.length > 0 && !/\bTasks\b/.test(sheet2), sheet2);
    ok("after, no task results: the bar's left tab is the programme, not tasks", (await e.page.ev(`!document.querySelector('nav[aria-label="Quick navigation"] a[href="/tasks"]') && !!document.querySelector('nav[aria-label="Quick navigation"] a[href="/programme"]')`)) === true);
    await e.close();
  }
} finally {
  if (backup) fs.writeFileSync(KV, backup);
}
process.exit(done() ? 1 : 0);
