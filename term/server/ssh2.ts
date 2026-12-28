// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The library ssh2, with packets as long as OpenSSH sends them. ssh2 (2.0.0 too) ends a connection
// at a packet over 35000 bytes; OpenSSH takes up to 256 KB, and its sshd sends such: to a terminal
// with its echo off it answers what was typed with a packet to be ignored, just as long (against
// guessing passwords by their traffic). A long text pasted there ended the connection.

import { createRequire } from "node:module";

const LIMIT = "const MAX_PACKET_SIZE = 35000;";
type Loaded = { _compile(source: string, file: string): unknown };

function load(): typeof import("ssh2") {
  const require = createRequire(import.meta.url);
  const js = require.extensions[".js"]!;
  require.extensions[".js"] = (m, file) => {
    if (/[\\/]ssh2[\\/]lib[\\/]protocol[\\/]crypto\.js$/.test(file)) {
      const x = m as unknown as Loaded;
      const compile = x._compile;
      x._compile = (source, f) => compile.call(m, source.replace(LIMIT, "const MAX_PACKET_SIZE = 256 * 1024 + 24;"), f);
    }
    js(m, file);
  };
  try {
    return require("ssh2") as typeof import("ssh2");
  } finally {
    require.extensions[".js"] = js;
  }
}

export default load();
