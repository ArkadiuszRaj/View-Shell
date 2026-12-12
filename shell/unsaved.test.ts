// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// shell/unsaved.ts: the action guarded by the unsaved question, the overwrite asked, beforeunload
import { describe, expect, it } from "vitest";
import { SAVE_LATER, type UnsavedChoice, type UnsavedGuard, guardUnload, guardUnsaved, isConflict, isDirty, writeAsking } from "./unsaved";

describe("a document changed", () => {
  it("is the one loaded, made new or saved, or a copy equal to it", () => {
    const base = { name: "INIT", ops: [1, 2] };
    expect(isDirty(base, base)).toBe(false);
    expect(isDirty(base, structuredClone(base))).toBe(false);
    expect(isDirty(base, { ...base, name: "X" })).toBe(true);
    expect(isDirty(null, base)).toBe(true);
    expect(isDirty(base, null)).toBe(false);
    expect(isDirty(undefined, undefined)).toBe(false);
  });
});

describe("an action that drops unsaved changes", () => {
  const run = (o: Partial<UnsavedGuard> & { choice?: UnsavedChoice; file?: string | null }) => {
    const log: string[] = [];
    const g: UnsavedGuard = {
      dirty: true,
      ask: async () => (log.push("ask"), o.choice ?? "cancel"),
      save: async (then) => {
        if (o.file) return void log.push(`save ${o.file}`);
        log.push("saveAs");
        void then();
        return SAVE_LATER;
      },
      go: () => void log.push("go"),
      ...o,
    };
    return { log, out: guardUnsaved(g) };
  };

  it("goes at once when nothing is changed", async () => {
    const { log, out } = run({ dirty: false });
    expect(await out).toBe("done");
    expect(log).toEqual(["go"]);
  });
  it("reads `dirty` when it starts, if it is a function", async () => {
    const { log, out } = run({ dirty: () => false });
    expect(await out).toBe("done");
    expect(log).toEqual(["go"]);
  });
  it("Cancel leaves the document", async () => {
    const { log, out } = run({ choice: "cancel" });
    expect(await out).toBe("cancelled");
    expect(log).toEqual(["ask"]);
  });
  it("Don't save goes without saving", async () => {
    const { log, out } = run({ choice: "discard", file: "/a.syx" });
    expect(await out).toBe("done");
    expect(log).toEqual(["ask", "go"]);
  });
  it("Save saves, then goes", async () => {
    const { log, out } = run({ choice: "save", file: "/a.syx" });
    expect(await out).toBe("done");
    expect(log).toEqual(["ask", "save /a.syx", "go"]);
  });
  it("Save that can only save later (Save as) goes once saved", async () => {
    const { log, out } = run({ choice: "save" });
    expect(await out).toBe("after-save");
    expect(log).toEqual(["ask", "saveAs", "go"]);
  });
  it("a save that answers false does not go", async () => {
    const { log, out } = run({ choice: "save", save: () => (log.push("save"), false) });
    expect(await out).toBe("cancelled");
    expect(log).toEqual(["ask", "save"]);
  });
  it("a failed save is passed on and does not go", async () => {
    const { log, out } = run({
      choice: "save",
      save: async () => {
        throw new Error("read-only");
      },
    });
    await expect(out).rejects.toThrow("read-only");
    expect(log).toEqual(["ask"]);
  });
});

describe("a write onto a file that is there", () => {
  const conflict = Object.assign(new Error("the file exists"), { status: 409 });
  const server = (exists: boolean) => {
    const calls: boolean[] = [];
    return {
      calls,
      write: async (overwrite: boolean) => {
        calls.push(overwrite);
        if (exists && !overwrite) throw conflict;
        return "/a.syx";
      },
    };
  };
  it("a new file is written without a question", async () => {
    const s = server(false);
    let asked = false;
    expect(await writeAsking(s.write, async () => (asked = true))).toBe("/a.syx");
    expect(asked).toBe(false);
    expect(s.calls).toEqual([false]);
  });
  it("a file there: asked, Replace writes again with overwrite", async () => {
    const s = server(true);
    expect(await writeAsking(s.write, async () => true)).toBe("/a.syx");
    expect(s.calls).toEqual([false, true]);
  });
  it("Cancel writes nothing", async () => {
    const s = server(true);
    expect(await writeAsking(s.write, async () => false)).toBeNull();
    expect(s.calls).toEqual([false]);
  });
  it("overwrite at once (the document's own file) asks nothing", async () => {
    const s = server(true);
    let asked = false;
    expect(await writeAsking(s.write, async () => (asked = true), true)).toBe("/a.syx");
    expect(asked).toBe(false);
    expect(s.calls).toEqual([true]);
  });
  it("another error is passed on, not asked", async () => {
    let asked = false;
    const write = async () => {
      throw Object.assign(new Error("denied"), { status: 403 });
    };
    await expect(writeAsking(write, async () => (asked = true))).rejects.toThrow("denied");
    expect(asked).toBe(false);
  });
  it("the conflict told by the program", async () => {
    const write = async (o: boolean) => {
      if (!o) throw new Error("EEXIST");
      return 1;
    };
    expect(await writeAsking(write, async () => true, false, (e) => (e as Error).message === "EEXIST")).toBe(1);
  });
  it("409 is a conflict, nothing else", () => {
    expect(isConflict(conflict)).toBe(true);
    expect(isConflict({ status: 404 })).toBe(false);
    expect(isConflict(new Error("x"))).toBe(false);
    expect(isConflict(null)).toBe(false);
  });
});

describe("closing the page with unsaved changes", () => {
  const target = () => {
    const ls = new Set<(e: Event) => void>();
    return {
      ls,
      addEventListener: (_: "beforeunload", f: (e: Event) => void) => void ls.add(f),
      removeEventListener: (_: "beforeunload", f: (e: Event) => void) => void ls.delete(f),
      fire: () => {
        const e = { defaultPrevented: false, returnValue: undefined as unknown, preventDefault() { this.defaultPrevented = true; } };
        for (const f of ls) f(e as unknown as Event);
        return e;
      },
    };
  };
  it("the browser asks only while there are changes", () => {
    const t = target();
    let dirty = false;
    const off = guardUnload(() => dirty, t);
    expect(t.fire().defaultPrevented).toBe(false);
    dirty = true;
    const e = t.fire();
    expect(e.defaultPrevented).toBe(true);
    expect(e.returnValue).toBe("");
    off();
    expect(t.ls.size).toBe(0);
    expect(t.fire().defaultPrevented).toBe(false);
  });
  it("without a window it does nothing", () => {
    expect(guardUnload(() => true, undefined)).toBeTypeOf("function");
  });
});
