"use client";

import { useEffect, useState } from "react";
import styles from "../admin.module.css";

const boxes = (form: HTMLElement | null) => [...(form?.querySelectorAll<HTMLInputElement>('input[name="id"]') ?? [])];

/**
 * How many tiles are selected, and "Select all" / "Clear" for the page. Only a helper: the tiles are real checkboxes in a
 * real form, so approving and hiding work the same before this script has loaded.
 */
export default function Selection({ formId }: { formId: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const form = document.getElementById(formId);
    const count = () => setN(boxes(form).filter((b) => b.checked).length);
    count();
    form?.addEventListener("change", count);
    return () => form?.removeEventListener("change", count);
  }, [formId]);
  const all = (on: boolean) => {
    const list = boxes(document.getElementById(formId));
    for (const b of list) b.checked = on;
    setN(on ? list.length : 0);
  };
  return (
    <span className={styles.selection}>
      <span aria-live="polite" data-selected={n}>
        {n} selected
      </span>
      <button type="button" className={styles.linkButton} onClick={() => all(n === 0)}>
        {n === 0 ? "Select all" : "Clear"}
      </button>
    </span>
  );
}
