// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// Unsaved changes, without React: before an action puts another document in place of the one
// with changes (Open, New, another photo, another folder) the program asks Save / Don't save /
// Cancel (shell/Confirm.tsx: unsavedQuestion), and closing the page with changes is asked by the
// browser (beforeunload). A write that would replace a file there already is asked first
// (Replace / Cancel): the server refuses it with 409 unless told `overwrite: true`.
//
//   const out = await guardUnsaved({
//     dirty,
//     ask: () => ask(unsavedQuestion({ name, lang })),
//     save: async () => saveToItsFile(),          // false: not saved, the action is not done
//     go: () => openOther(),
//   });
//   useEffect(() => guardUnload(() => dirtyRef.current), []);
//
// Taken from MORSE Editor (src/client/unsaved.ts, 12.2026).

/** the answers of the unsaved question */
export type UnsavedChoice = "save" | "discard" | "cancel";

/** how the guarded action went: done, left (Cancel or a failed save) or to be done once saved later */
export type UnsavedOutcome = "done" | "cancelled" | "after-save";

/** what `save` answers to say it saves later (a Save as window): it calls `then` once saved */
export const SAVE_LATER = "later";

export interface UnsavedGuard {
  /** the document has unsaved changes (read when the action starts) */
  dirty: boolean | (() => boolean);
  /** the question Save / Don't save / Cancel */
  ask: () => Promise<UnsavedChoice>;
  /**
   * saves the document: true (or nothing) saved, false not saved (the action is left); or, when
   * it can only be saved later (it has no file: a Save as window opens), it calls `then` once
   * saved and answers SAVE_LATER. A throw is passed on, the action left.
   */
  save: (then: () => Promise<void>) => boolean | void | typeof SAVE_LATER | Promise<boolean | void | typeof SAVE_LATER>;
  /** the action that drops the changes */
  go: () => void | Promise<void>;
}

/** the action, asked first when the document has unsaved changes */
export async function guardUnsaved(g: UnsavedGuard): Promise<UnsavedOutcome> {
  const dirty = typeof g.dirty === "function" ? g.dirty() : g.dirty;
  if (!dirty) {
    await g.go();
    return "done";
  }
  const choice = await g.ask();
  if (choice === "cancel") return "cancelled";
  if (choice === "save") {
    const r = await g.save(async () => {
      await g.go();
    });
    if (r === SAVE_LATER) return "after-save";
    if (r === false) return "cancelled";
  }
  await g.go();
  return "done";
}

/** the document differs from the one loaded, made new or saved (the same object: not changed;
 * JSON compared otherwise) */
export function isDirty<T>(base: T | null | undefined, now: T | null | undefined): boolean {
  if (now === null || now === undefined) return false;
  if (base === now) return false;
  return base === null || base === undefined || JSON.stringify(base) !== JSON.stringify(now);
}

/** the error of a write refused because the file is there already: HTTP 409 (an error with
 * `status`, as the programs' api.ts HttpError) */
export function isConflict(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { status?: unknown }).status === 409;
}

/**
 * a write that may replace a file (Save as): when the file is there already (the write refused,
 * `conflict`, by default 409) the overwrite is asked and, confirmed, the write done again with
 * overwrite; null when it was not confirmed. `overwrite` true writes over at once (Save to the
 * document's own file).
 */
export async function writeAsking<T>(
  write: (overwrite: boolean) => Promise<T>,
  confirmOverwrite: () => Promise<boolean>,
  overwrite = false,
  conflict: (e: unknown) => boolean = isConflict,
): Promise<T | null> {
  try {
    return await write(overwrite);
  } catch (e) {
    if (overwrite || !conflict(e)) throw e;
  }
  if (!(await confirmOverwrite())) return null;
  return write(true);
}

/** what guardUnload listens on: the window (a stand-in in the tests) */
export interface UnloadTarget {
  addEventListener(type: "beforeunload", f: (e: Event) => void): void;
  removeEventListener(type: "beforeunload", f: (e: Event) => void): void;
}

/**
 * closing the page (the tab, the window, a reload) with unsaved changes: the browser asks
 * (its own question; the text is the browser's). `dirty` is read at that moment. Answers the
 * function that removes it (an effect's cleanup).
 */
export function guardUnload(dirty: () => boolean, target: UnloadTarget | undefined = typeof window !== "undefined" ? window : undefined): () => void {
  if (!target) return () => {};
  const f = (e: Event) => {
    if (!dirty()) return;
    e.preventDefault();
    // older browsers (and WebView2) want returnValue set
    (e as unknown as { returnValue: string }).returnValue = "";
  };
  target.addEventListener("beforeunload", f);
  return () => target.removeEventListener("beforeunload", f);
}
