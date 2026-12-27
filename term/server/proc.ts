// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// A shell in a pty of this computer (node-pty, a module of the program that uses it): SELforge's
// terminals and TERM View's. `Proc` is a shell wherever it runs; a program makes others of its own
// (a channel of SSH).

import * as pty from "node-pty";

/** a shell, wherever it runs */
export interface Proc {
  onData(f: (s: string) => void): void;
  /** `lost`: not its own end but its connection's (a shell of another computer) */
  onExit(f: (code: number | null, lost?: boolean) => void): void;
  write(s: string): void;
  resize(cols: number, rows: number): void;
  pause(): void;
  resume(): void;
  kill(): void;
  /** the shell's process, when it is of this computer */
  pid?: number;
}

/** the user's shell: $SHELL, else bash; Windows: %COMSPEC% */
export function defaultShell(): string {
  if (process.platform === "win32") return process.env.COMSPEC ?? "cmd.exe";
  return process.env.SHELL || "/bin/bash";
}

export interface ShellOptions {
  cwd: string;
  cols: number;
  rows: number;
  /** variables beside those of the program (its own mark: SELFORGE=1) */
  env?: Record<string, string>;
  /** a login shell (-l): the PATH of the user's profile, for a program started from the Dock */
  login?: boolean;
}

/** the user's shell in a pty; it ends with SIGHUP, as when a terminal's window is closed */
export function shellProc(o: ShellOptions): Proc {
  const term = pty.spawn(defaultShell(), o.login && process.platform !== "win32" ? ["-l"] : [], {
    name: "xterm-256color",
    cols: o.cols,
    rows: o.rows,
    cwd: o.cwd,
    env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", ...o.env } as Record<string, string>,
  });
  return {
    pid: term.pid,
    onData: (f) => void term.onData(f),
    onExit: (f) => void term.onExit(({ exitCode }) => f(exitCode)),
    write: (s) => term.write(s),
    resize: (c, r) => term.resize(c, r),
    pause: () => term.pause(),
    resume: () => term.resume(),
    kill: () => {
      try {
        term.kill(process.platform === "win32" ? undefined : "SIGHUP");
      } catch {
        /* already gone */
      }
    },
  };
}
