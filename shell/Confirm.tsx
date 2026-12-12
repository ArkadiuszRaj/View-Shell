// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// A question in the family's window (the style of Help › About, docs/manifest-interfejsu.md,
// chapter 16): a title, a sentence, the answers left to right, the primary one in the accent
// colour with the focus (Enter). Escape and a click beside it are the question's `cancel`; the
// buttons are --hit high (44 px for a finger). Over everything, also over the program's own
// windows (the file window asking Replace / Cancel).
//
//   const { ask, dialog } = useConfirm();
//   …
//   const c = await ask(unsavedQuestion({ name: "Song", lang }));   // "save" | "discard" | "cancel"
//   if ((await ask(overwriteQuestion({ name: "a.syx", lang }))) === "replace") …
//   …
//   return <>{…}{dialog}</>;
//
// The texts: the caller's own question, or the built-in ones in Polish and English
// (CONFIRM_TEXTS; `lang` "pl" / "en", default <html lang>). The flow around it, without React:
// shell/unsaved.ts (guardUnsaved, writeAsking, guardUnload).

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { UnsavedChoice } from "./unsaved";

export interface ConfirmButton<C extends string = string> {
  id: C;
  label: string;
  /** the default answer: the accent colour, the focus */
  primary?: boolean;
  /** an answer that loses something (Don't save): the --danger colour */
  danger?: boolean;
}

export interface ConfirmQuestion<C extends string = string> {
  title: string;
  text?: ReactNode;
  /** the answers, left to right */
  buttons: ConfirmButton<C>[];
  /** the answer of Escape and of a click beside the window */
  cancel: C;
}

export type ConfirmLang = "pl" | "en";

export const CONFIRM_TEXTS = {
  pl: {
    save: "Zapisz",
    discard: "Nie zapisuj",
    cancel: "Anuluj",
    replace: "Zastąp",
    unsavedTitle: (name?: string) => (name ? `Zapisać zmiany w „${name}”?` : "Zapisać zmiany?"),
    unsavedText: "Zmiany, których nie zapiszesz, przepadną.",
    unsavedReadOnly: (why: string) => `Zmiany, których nie zapiszesz, przepadną. Zapis jest niemożliwy: ${why}`,
    overwriteTitle: (name: string) => `„${name}” już jest. Zastąpić?`,
    overwriteText: "Plik zostanie zastąpiony; jego dotychczasowa zawartość przepadnie.",
  },
  en: {
    save: "Save",
    discard: "Don't save",
    cancel: "Cancel",
    replace: "Replace",
    unsavedTitle: (name?: string) => (name ? `Save the changes to “${name}”?` : "Save the changes?"),
    unsavedText: "Changes you do not save will be lost.",
    unsavedReadOnly: (why: string) => `Changes you do not save will be lost. They cannot be saved: ${why}`,
    overwriteTitle: (name: string) => `“${name}” already exists. Replace it?`,
    overwriteText: "The file will be replaced; what it holds now will be lost.",
  },
};

/** the language of the texts: the one given, else the page's */
export function confirmLang(lang?: string): ConfirmLang {
  const l = lang ?? (typeof document !== "undefined" ? document.documentElement.lang : "") ?? "";
  return /^pl\b/i.test(l) ? "pl" : "en";
}

/**
 * Save / Don't save / Cancel (Save the primary one). `name`: the document's; `text`: a sentence
 * of the program's own; `readOnly`: why it cannot be saved now, Save left out.
 */
export function unsavedQuestion(o: { name?: string; lang?: string; text?: ReactNode; readOnly?: string } = {}): ConfirmQuestion<UnsavedChoice> {
  const t = CONFIRM_TEXTS[confirmLang(o.lang)];
  const buttons: ConfirmButton<UnsavedChoice>[] = [
    { id: "cancel", label: t.cancel },
    { id: "discard", label: t.discard, danger: true, primary: !!o.readOnly },
  ];
  if (!o.readOnly) buttons.push({ id: "save", label: t.save, primary: true });
  return { title: t.unsavedTitle(o.name), text: o.text ?? (o.readOnly ? t.unsavedReadOnly(o.readOnly) : t.unsavedText), buttons, cancel: "cancel" };
}

/** Replace / Cancel: a file there already (`name`: its name, without the folder) */
export function overwriteQuestion(o: { name: string; lang?: string; text?: ReactNode }): ConfirmQuestion<"replace" | "cancel"> {
  const t = CONFIRM_TEXTS[confirmLang(o.lang)];
  return {
    title: t.overwriteTitle(o.name),
    text: o.text ?? t.overwriteText,
    buttons: [
      { id: "cancel", label: t.cancel },
      { id: "replace", label: t.replace, primary: true },
    ],
    cancel: "cancel",
  };
}

/** the question's window; `onAnswer` gets the id of the button (or `cancel`) */
export function Confirm<C extends string>({ q, onAnswer }: { q: ConfirmQuestion<C>; onAnswer: (c: C) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Escape is Cancel, before any other listener of the page (the program's file window under it)
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onAnswer(q.cancel);
    };
    window.addEventListener("keydown", key, true);
    // the focus on the primary answer (Enter), else on the window
    const primary = box.current?.querySelector<HTMLButtonElement>("button.confirm-primary");
    (primary ?? box.current)?.focus();
    return () => window.removeEventListener("keydown", key, true);
  }, [q, onAnswer]);
  return (
    <div className="confirm-back" data-keep-panel="" onMouseDown={(e) => e.target === e.currentTarget && onAnswer(q.cancel)}>
      <div className="confirm-window" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={q.text ? "confirm-text" : undefined} tabIndex={-1} ref={box}>
        <h2 id="confirm-title">{q.title}</h2>
        {q.text && (
          <div id="confirm-text" className="confirm-text">
            {q.text}
          </div>
        )}
        <div className="confirm-buttons">
          {q.buttons.map((b) => (
            <button key={b.id} type="button" data-answer={b.id} className={[b.primary && "confirm-primary", b.danger && "confirm-danger"].filter(Boolean).join(" ") || undefined} onClick={() => onAnswer(b.id)}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * one question at a time, answered through a promise: `ask(q)` shows it and resolves with the
 * answer; `dialog` is what to render (null when nothing is asked). A question asked while another
 * is open answers the open one with its `cancel` first.
 */
export function useConfirm(): { ask: <C extends string>(q: ConfirmQuestion<C>) => Promise<C>; dialog: ReactNode; open: boolean } {
  const [open, setOpen] = useState<{ q: ConfirmQuestion; answer: (c: string) => void } | null>(null);
  const current = useRef<typeof open>(null);
  const ask = useCallback(<C extends string>(q: ConfirmQuestion<C>) => {
    current.current?.answer(current.current.q.cancel);
    return new Promise<C>((resolve) => {
      const entry = {
        q: q as ConfirmQuestion,
        answer: (c: string) => {
          if (current.current === entry) {
            current.current = null;
            setOpen(null);
          }
          resolve(c as C);
        },
      };
      current.current = entry;
      setOpen(entry);
    });
  }, []);
  const dialog = open ? <Confirm q={open.q} onAnswer={open.answer} /> : null;
  return { ask, dialog, open: !!open };
}
