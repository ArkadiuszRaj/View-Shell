// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
/** Bound the combined output even while a stopped process drains its pipes. */
export function captureOutput(limit: number, stop: () => void) {
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  let size = 0;
  const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
    if (size > limit) return;
    size += chunk.length;
    if (size > limit) stop();
    else chunks.push(chunk);
  };
  return {
    stdout: collect(stdout),
    stderr: collect(stderr),
    result(code: number) {
      const out = Buffer.concat(stdout);
      const err = Buffer.concat(stderr).toString("utf8");
      return size > limit ? { code: 125, out, err: err + "\nOutput limit exceeded", truncated: true } : { code, out, err };
    },
  };
}
