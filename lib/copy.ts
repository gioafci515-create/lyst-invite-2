import { EVENT } from "./identity";
/**
 * Guest-facing words for the night's tasks, the live card, the task pop-up, the phase change and the reminder question,
 * in one place so they can be translated later. Written for UN/FOLD: a live publishing experiment, not a party game.
 */
export const COPY = {
  moments: {
    title: "Tasks",
    intro: "Tasks open through the night. Each one asks for a photo, a voice, a clip or a line.",
    collected: (n: number, total: number) => `${n} of ${total} done`,
    opensOn: (when: string) => `Tasks open on ${when}.`,
    opensOnNote: "Each card stays face down until its time. What it asks for is a surprise.",
    /** after the event: every task by its real title, what this phone did, and what everyone did (approved only) */
    afterTitle: "The night’s tasks",
    afterDone: (n: number, total: number) => `You did ${n} of ${total}.`,
    youDid: "You did this",
    everyone: (n: number) => `What everyone did: ${n} in the gallery`,
    moreInGallery: (n: number) => `${n} more in the gallery`,
    noneYet: "Nothing from this task is in the gallery yet.",
    keptVoice: "The voices stay with the hosts.",
    keptText: "The notes stay with the hosts.",
    openNow: "Open now",
    openListTitle: "Open now",
    nothingOpen: "Nothing is open right now.",
    allDone: "You did every task.",
    opensAt: (time: string) => `Opens ${time}`,
    collectedLabel: "Done",
    notCollected: "Not done",
    unknown: "That task doesn't exist. Here is the whole deck.",
    allMoments: (n: number) => `All tasks (${n})`,
    nextMoment: (label: string) => `Next task ${label}`,
    nextMomentIn: (label: string) => `Next task in ${label}`,
    open: "Open task",
  },
  live: {
    label: "Live now",
    pill: (n: number) => (n === 1 ? "1 task open" : `${n} tasks open`),
    next: (time: string) => `Next task at ${time}`,
    collapse: "Hide",
    expand: (n: number) => (n === 1 ? "Show the open task" : `Show the ${n} open tasks`),
  },
  prompt: {
    label: "Task",
    progress: (p: number, c: number) => `${p} / ${c}`,
  },
  /** the card that rises over the page when a task opens */
  popup: {
    position: (n: number, total: number) => `Task ${n} of ${total}`,
    later: "Later",
    more: (n: number) => (n === 1 ? "1 more task is open" : `${n} more tasks are open`),
    seeAll: "See all tasks",
  },
  /** the full-screen change when the hosts switch the evening on, or open the memories */
  shift: {
    // the note names only what the hosts switched on (tasks, the camera, the live room), and is left out when none is
    during: { kicker: EVENT.title, lines: ["The night", "is live"], note: "", announce: "The event is live. The page now shows tonight." },
    duringParts: { tasks: "tasks", camera: "the camera", live: "the live room" },
    opens: (parts: string[]) => {
      if (!parts.length) return "";
      const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
      return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${parts.length === 1 ? "opens" : "open"} now.`;
    },
    after: { kicker: EVENT.title, lines: ["Memories", "are open"], note: "Photos and clips appear once the hosts approve them.", announce: "The event is over. The page now shows the memories." },
    before: { kicker: EVENT.title, lines: ["Before", "the night"], note: "", announce: "The page shows the invitation again." },
  },
  /**
   * The letter: one door for writing to the hosts. Two rules behind it, each kept by the server: read tonight (the hosts
   * read it at once, only while the night is on) or sealed until a day the guest picks (nobody reads it before then).
   */
  letter: {
    title: "Write a letter",
    nav: "Letter",
    row: "For the hosts: read tonight, or sealed until a day you pick.",
    rowSealed: "Sealed until the day you pick, even for the hosts.",
    choose: "When can the hosts read it?",
    tonight: "Tonight",
    tonightNote: "They can read it right away.",
    sealed: "Sealed until a day",
    sealedNote: (day: string) => `Nobody can read it before ${day}, the hosts included.`,
    onlySealed: (day: string) => `Only the hosts get it, and not even they can read it before ${day}. It can’t be changed once sealed.`,
    placeholderTonight: "A note to the hosts, for them to read tonight or tomorrow.",
    placeholderSealed: "Something for a future day: what the night felt like, what you hope is still true.",
    send: "Send letter",
    seal: "Seal letter",
    retrySend: "Try sending again",
    retrySeal: "Try sealing again",
    sending: "Sending your letter",
    sealing: "Sealing your letter",
    sentTitle: "Sent to the hosts.",
    sealedTitle: "Sealed.",
    sealedBody: "Until that day nobody can read it, the hosts included. It can’t be changed now.",
    another: "Write another",
    empty: "Write your letter first. Nothing was sent.",
    liveTitle: "Write to the hosts",
    liveLine: "Read tonight, or sealed until a day you pick.",
    liveCta: "Write a letter",
  },
  /** the story card after the event: the night on one 9:16 image, to keep or post */
  recap: {
    title: "Your story card",
    line: "The night on one card: a photo, the numbers, the date. Keep it or post it.",
    alt: "Your story card: the event, the date, a photo from the night and what the night left",
    share: "Share",
    save: "Save image",
    working: "Making your card…",
    failed: "The card couldn’t be made just now. Try again.",
    filename: "unfold-2026-story.png",
  },
  push: {
    ask: "Want a buzz when the next one opens?",
    yes: "Yes",
    no: "Not now",
    on: "Done. Your phone will buzz when the next task opens.",
  },
} as const;
