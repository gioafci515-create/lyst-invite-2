"use client";

import { useEffect, useRef, useState } from "react";
import { captureState, forLaterBounds } from "@/lib/eventState";
import TaskPrompt from "@/components/TaskPrompt";
import { COPY } from "@/lib/copy";
import { useEvent } from "@/lib/eventStore";
import { useTaskFor } from "@/lib/useMoments";
import { getGuest, submitContribution } from "@/lib/submit";
import { useHydrated } from "@/lib/useClient";
import { Progress } from "./CaptureBits";
import { Facts, LockIcon, longDate, SealedCard, WritingSheet } from "./Sealed";
import r from "./room.module.css";

const MAX = 2000;
const C = COPY.letter;

type When = "tonight" | "sealed";

/**
 * The letter: one screen for everything a guest writes to the hosts. Write first, then choose when it can be read:
 *  - tonight: type "letter", the hosts can read it at once. Offered only while the night is on (the server's rule for
 *    letters, the live room's window), so the choice never promises what the server would refuse.
 *  - sealed: type "for later", nobody can read it before the day picked (a year after the event unless changed), the
 *    hosts included; the server keeps it sealed.
 * Both stay their own type, so the admin reads old and new letters the same way. Nothing can be changed once sent.
 */
export default function LetterScreen() {
  const task = useTaskFor("text");
  const ev = useEvent();
  const { first: FIRST_DAY, byDefault: DEFAULT_DAY, last: LAST_DAY } = forLaterBounds(ev);
  const tonightOpen = captureState("live", ev.phase) === "open";
  const photoInput = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  const [sign, setSign] = useState("");
  // a task's note is meant for later; otherwise, during the night, the hosts read it tonight
  const [picked, setPicked] = useState<When | null>(null);
  const when: When = !tonightOpen ? "sealed" : (picked ?? (task ? "sealed" : "tonight"));
  const [day, setDay] = useState(DEFAULT_DAY);
  const [file, setFile] = useState<File | null>(null);
  const [send, setSend] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ when: When; day: string; from: string }>({ when: "sealed", day: DEFAULT_DAY, from: "" });

  // the name typed earlier on this device (once, as soon as the page runs in the browser)
  const hydrated = useHydrated();
  const [restored, setRestored] = useState(false);
  if (hydrated && !restored) {
    setRestored(true);
    setSign(getGuest().name);
  }

  const [preview, setPreview] = useState<string | null>(null);
  const choose = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };
  useEffect(() => {
    if (send === "done") doneRef.current?.focus();
  }, [send]);

  async function go() {
    if (!message.trim()) return setError(C.empty);
    if (when === "sealed" && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < FIRST_DAY || day > LAST_DAY))
      return setError(`Pick a day from ${longDate(FIRST_DAY)} to ${longDate(LAST_DAY)}.`);
    setSend("sending");
    setError("");
    setProgress(null);
    const from = sign.trim() || "Anonymous";
    const common = { name: from, text: message, file, onProgress: file ? setProgress : undefined, task: task?.id };
    const res =
      when === "tonight" ? await submitContribution({ type: "letter", ...common }) : await submitContribution({ type: "forlater", meta: { openAt: day }, ...common });
    if (res.ok) {
      setSent({ when, day, from });
      setSend("done");
    } else {
      setSend("failed");
      setError(`${res.error} Your letter is still here.`);
    }
  }

  function again() {
    setMessage("");
    choose(null);
    setSend("idle");
  }

  if (send === "done") {
    const tonight = sent.when === "tonight";
    return (
      <div className={r.screen}>
        <SealedCard
          headingRef={doneRef}
          title={tonight ? C.sentTitle : C.sealedTitle}
          facts={[
            ["For", "The hosts, and no one else"],
            tonight ? ["They read it", "Whenever they like, from now"] : ["Opens", longDate(sent.day)],
            ["From", sent.from],
          ]}
        >
          {!tonight && <p className={r.body}>{C.sealedBody}</p>}
          <div className={r.actions}>
            <button type="button" className={r.secondary} onClick={again}>
              {C.another}
            </button>
          </div>
        </SealedCard>
      </div>
    );
  }

  const sending = send === "sending";
  const sealed = when === "sealed";
  return (
    <div className={r.screen}>
      <TaskPrompt task={task} />
      {tonightOpen ? (
        <fieldset className={`${r.options} ${r.two}`} data-letter-when={when}>
          <legend className={r.fieldLabel}>{C.choose}</legend>
          <label className={r.option}>
            <input type="radio" name="letter-when" checked={!sealed} onChange={() => setPicked("tonight")} disabled={sending} />
            {C.tonight}
          </label>
          <label className={r.option}>
            <input type="radio" name="letter-when" checked={sealed} onChange={() => setPicked("sealed")} disabled={sending} />
            {C.sealed}
          </label>
        </fieldset>
      ) : (
        <Facts>{C.onlySealed(longDate(day))}</Facts>
      )}
      {tonightOpen && (
        <p className={r.who}>
          <LockIcon />
          <span>
            <b>Only the hosts.</b> {sealed ? C.sealedNote(longDate(day)) : C.tonightNote} It can&rsquo;t be changed once sent.
          </span>
        </p>
      )}

      <WritingSheet
        id="letter-text"
        head={[
          ["To", "The hosts"],
          sealed
            ? [
                "Opens",
                <input
                  key="day"
                  type="date"
                  className={r.headDate}
                  aria-label="Opens on"
                  value={day}
                  min={FIRST_DAY}
                  max={LAST_DAY}
                  onChange={(e) => e.target.value && setDay(e.target.value)}
                  disabled={sending}
                />,
              ]
            : ["Read", "From tonight"],
        ]}
        label="Your letter"
        value={message}
        onChange={setMessage}
        placeholder={sealed ? C.placeholderSealed : C.placeholderTonight}
        maxLength={MAX}
        disabled={sending}
        sign={{ value: sign, onChange: setSign }}
      />

      <div className={r.attach}>
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            choose(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {file && preview && <img src={preview} alt="The photo you added" className={r.attachThumb} />}
        <button type="button" className={r.secondary} onClick={() => photoInput.current?.click()} disabled={sending}>
          {file ? "Change photo" : "Add a photo (optional)"}
        </button>
        {file && (
          <button type="button" className={r.textLink} onClick={() => choose(null)} disabled={sending}>
            Remove
          </button>
        )}
      </div>

      {error && (
        <p className={r.error} role="alert">
          {error}
        </p>
      )}
      {sending ? (
        <Progress fraction={file ? progress : null} label={sealed ? C.sealing : C.sending} />
      ) : (
        <div className={r.actions}>
          <button type="button" className={r.primary} onClick={go}>
            {send === "failed" ? (sealed ? C.retrySeal : C.retrySend) : sealed ? C.seal : C.send}
          </button>
        </div>
      )}
    </div>
  );
}
