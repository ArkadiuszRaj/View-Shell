// One View program opens another ("Open in TERM View", "Open in SELforge"): where its packages and
// Start View put it, and its start, on its own. Shared by the View programs (View-Shell server/).

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** where the program may be: `id` its command, `name` its application on macOS ("TERM View") */
export function programCandidates(id: string, name: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string[] {
  const p = platform === "win32" ? path.win32 : path.posix;
  const exe = platform === "win32" ? `${id}.exe` : id;
  const onPath = (env.PATH ?? env.Path ?? "").split(p.delimiter).filter(Boolean).map((d) => p.join(d, exe));
  if (platform === "win32") return [...onPath, p.join(env.LOCALAPPDATA ?? p.join(home, "AppData", "Local"), "Programs", id, exe)];
  if (platform === "darwin") return [...["/Applications", p.join(home, "Applications")].map((d) => p.join(d, `${name}.app`, "Contents", "MacOS", exe)), ...onPath];
  return [...onPath, `/opt/${id}/bin/${exe}`, p.join(home, ".local", "opt", id, "bin", exe)];
}

/** the program started in a window of its own; an error says why not (statusCode: for the answer) */
export async function openProgram(id: string, name: string, args: string[]): Promise<void> {
  const no = (message: string, statusCode: number) => Object.assign(new Error(message), { statusCode });
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) throw no(`this program runs on a computer without a display: open ${name} on your own`, 409);
  const exe = programCandidates(id, name, process.platform, process.env, os.homedir()).find((f) => existsSync(f));
  if (!exe) throw no(`${name} is not installed on this computer (Start View installs it)`, 404);
  // not the window's launcher of this program: theirs, or none (watchLauncher)
  const { VIEW_LAUNCHER_PID: _own, ...env } = process.env;
  await new Promise<void>((resolve, reject) => {
    const c = spawn(exe, ["--app", ...args], { stdio: "ignore", detached: true, env });
    c.once("spawn", () => (c.unref(), resolve()));
    c.once("error", reject);
  });
}
