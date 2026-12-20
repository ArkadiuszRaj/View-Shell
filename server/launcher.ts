// The window of a program's macOS app (View-Shell tools/macapp/launcher.c) gone, even abruptly
// (killed, crashed): nothing shows the server any more, so it ends too. The launcher ends the
// server's process group when it quits; this covers the end it does not see. On Windows the job
// object of the program's <id>.exe ends it. Shared by every View program (View-Shell server/).

/** how often the launcher is looked for */
export const LAUNCHER_CHECK_MS = 3000;

/** the process is still there (signal 0: nothing is sent); false only when it is gone (ESRCH) */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/**
 * stop() once the macOS launcher that started this server (VIEW_LAUNCHER_PID) is gone; nothing
 * on another system or without the launcher. The timer, unref'd, or undefined.
 */
export function watchLauncher(
  stop: () => void,
  opts: { env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform; alive?: (pid: number) => boolean } = {},
): NodeJS.Timeout | undefined {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const isAlive = opts.alive ?? alive;
  const pid = Number(env.VIEW_LAUNCHER_PID);
  if (platform !== "darwin" || !Number.isInteger(pid) || pid <= 1) return undefined;
  const timer = setInterval(() => {
    if (isAlive(pid)) return;
    clearInterval(timer);
    stop();
  }, LAUNCHER_CHECK_MS);
  timer.unref();
  return timer;
}
