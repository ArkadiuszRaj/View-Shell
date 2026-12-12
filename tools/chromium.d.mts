// the types of tools/chromium.mjs, for its test and a program's e2e/harness.ts
export interface ChromiumOptions {
  env?: Record<string, string | undefined>;
  platform?: string;
  arch?: string;
  home?: string;
  /** the executables playwright-core wants; null: no playwright-core to ask */
  expected?: string[] | null;
}
export const FAMILY_VARS: string[];
export function browsersDir(o?: ChromiumOptions): string;
export function newestInstalled(dir: string, o?: ChromiumOptions): string | undefined;
export function playwrightExpected(o?: { from?: string }): string[] | null;
export function chromiumPath(appVars?: string[], o?: ChromiumOptions): string | undefined;
