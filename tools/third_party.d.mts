// the types of tools/third_party.mjs, for its test
export function noEmail(s: string): string;
export function importsOf(src: string): Set<string>;
export function components(root: string): { name: string; version: string; license: string; url?: string; texts: string[] }[];
export function notices(root: string, o?: { name?: string; version?: string; node?: string; nodeLicense?: string }): string;
