// tools/third_party.mjs: THIRD-PARTY-NOTICES of a package
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { importsOf, noEmail, notices } from "./third_party.mjs";

describe("THIRD-PARTY-NOTICES", () => {
  test("the packages a source imports, not its types nor its own files", () => {
    const src = `import { useState } from "react";\nimport type { Foo } from "typed-only";\nimport x from "./local";\nimport "@scope/pkg/style.css";\nimport { a } from "node:fs";\nconst m = await import("lazy-one");\nexport { b } from "re-exported";\nimport { createRoot } from "react-dom/client";`;
    expect([...importsOf(src)].sort()).toEqual(["@scope/pkg", "lazy-one", "re-exported", "react", "react-dom"]);
  });

  test("no e-mail address, the name kept", () => {
    expect(noEmail("Copyright (c) Jane Doe <jane@example.org>")).toBe("Copyright (c) Jane Doe");
  });

  test("production packages, what the page bundles and what they need; not the tools of the build", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "tpn-"));
    const pkg = (name: string, o: object, license = "MIT") => {
      mkdirSync(path.join(root, "node_modules", name), { recursive: true });
      writeFileSync(path.join(root, "node_modules", name, "package.json"), JSON.stringify({ name, version: "1.0.0", license, ...o }));
      writeFileSync(path.join(root, "node_modules", name, "LICENSE"), `${name} license text, by Someone <someone@example.org>`);
    };
    pkg("server-lib", {});
    pkg("ui-lib", { dependencies: { "ui-dep": "1" } });
    pkg("ui-dep", {}, "ISC");
    pkg("build-tool", {});
    writeFileSync(
      path.join(root, "package-lock.json"),
      JSON.stringify({
        packages: {
          "": {},
          "node_modules/server-lib": { version: "1.0.0" },
          "node_modules/ui-lib": { version: "1.0.0", dev: true, dependencies: { "ui-dep": "1" } },
          "node_modules/ui-dep": { version: "1.0.0", dev: true },
          "node_modules/build-tool": { version: "1.0.0", dev: true },
        },
      }),
    );
    mkdirSync(path.join(root, "src", "client"), { recursive: true });
    writeFileSync(path.join(root, "src", "client", "main.tsx"), `import { x } from "ui-lib";\n`);
    const nodeLicense = path.join(root, "NODE-LICENSE");
    writeFileSync(nodeLicense, "Node.js is licensed for use as follows: MIT");
    const t = notices(root, { name: "Demo View", version: "1.0", node: "22.0.0", nodeLicense });
    expect(t).toMatch(/^THIRD-PARTY-NOTICES — Demo View 1.0/);
    expect(t).toContain("Node.js 22.0.0 — MIT");
    expect(t).toContain("Node.js is licensed for use as follows");
    expect(t).toContain("server-lib 1.0.0 — MIT");
    expect(t).toContain("ui-lib 1.0.0 — MIT");
    expect(t).toContain("ui-dep 1.0.0 — ISC");
    expect(t).toContain("ui-dep license text, by Someone");
    expect(t).not.toContain("build-tool");
    expect(t).not.toMatch(/@example/);
  });
});
