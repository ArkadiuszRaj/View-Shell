// the types of tools/about.mjs, for its test and a program's TypeScript
export const MAX: number;
export const MAX_ITEMS: number;
export function trivial(subject: string): boolean;
export function noEmail(s: string): string;
export function shorten(subject: string, max?: number): string;
export function changeList(subjects: string[], max?: number): string[];
export function gitChanges(root: string, tag?: string): { since: string | null; to: string | null; items: string[] };
export function gitVersion(root: string): string | undefined;
export function ownLicense(about: { license?: unknown } | null | undefined): string | undefined;
export function licenseSource(root: string, about: { license?: unknown } | null | undefined): string | undefined;
export function onlySubmodule(files: string[]): boolean;
export function readChangeWords(root: string): Record<string, string>;
export function wordsFor(item: string, words: Record<string, string>): string | undefined;
export function withWords(items: string[], words: Record<string, string>): { items: string[]; pl?: string[] };
