// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The palette of tools: one run of them, or groups with a rule between them.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Tool, ToolPalette, paletteGroups } from "./Toolbar";

const tool = (id: string): Tool => ({ id, icon: "", label: id, run: () => {} });
const html = (props: Parameters<typeof ToolPalette>[0]) => renderToStaticMarkup(createElement(ToolPalette, props));
const order = (s: string) => [...s.matchAll(/data-(group|command)="([^"]+)"/g)].map((m) => (m[1] === "group" ? `|${m[2]}` : m[2]));

describe("the palette of tools", () => {
  it("one run of tools, as before", () => {
    const s = html({ label: "Tools", tools: [tool("tool.select"), tool("tool.hand")] });
    expect(order(s)).toEqual(["tool.select", "tool.hand"]);
    expect(s).not.toContain("palette-group");
  });
  it("groups: each together, the empty ones left out", () => {
    const groups = paletteGroups(
      [
        { tool: "select", group: "pick" },
        { tool: "hand", group: "pick" },
        { tool: "measure", group: "measure" },
        { tool: "area", group: "measure" },
        { tool: "pen", group: "markup" },
      ],
      (x) => x.group,
      (x) => tool(`tool.${x.tool}`),
    );
    const s = html({ label: "Tools", groups: [...groups, { key: "none", tools: [] }] });
    expect(order(s)).toEqual(["|pick", "tool.select", "tool.hand", "|measure", "tool.measure", "tool.area", "|markup", "tool.pen"]);
    expect(s.match(/class="palette-group" role="group"/g)).toHaveLength(3);
  });
});
