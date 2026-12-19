// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// Help › About of every program of the family (docs/manifest-interfejsu.md, chapter 5): the
// program (logo, name, version), what it is in a sentence or two, the license in two sentences
// (the family's freeware license, View-Shell LICENSE.txt, the same for every program; a program
// whose docs/about.json names its own, "license": "GPL-3.0-only", has its two sentences) with its
// full text, the latest version on GitHub with the update action when it is newer (and
// what changed in it), and what changed in this version: one request, GET /api/about
// (about/server/about.ts), the program's docs/about.json and the changes written at build time
// (tools/about.mjs). A window as the manifest's (chapter 16): ✕, Escape, a click beside it.
//
//   {about && <About logo={<Logo />} onClose={() => setAbout(false)} />}
//
// `lang`: "pl" or "en" (default: <html lang>); `headers`: what every request of the page carries
// (SELforge: its X-Token); `onUpdate`: the program's own update action (default: the event
// "view-shell:upgrade", which upgrade/client's box takes: it installs and offers the restart);
// children: what only this program shows (diagnostics: the versions of its libraries, times),
// below the license.

import { type ReactNode, useEffect, useRef, useState } from "react";

export interface AboutText {
  description?: string;
}

/** GET /api/about (about/server/about.ts: AboutState) */
export interface AboutData {
  name: string;
  version: string;
  repo?: string;
  /** the text of the license can be fetched: /api/about/license */
  licenseFile: boolean;
  /** the program's own license (SPDX, docs/about.json); absent: the family's freeware */
  license?: string;
  pl: AboutText;
  en: AboutText;
  changes: { since: string | null; to: string | null; items: string[]; pl?: string[] };
  latest?: { tag: string; version: string; url: string; newer: boolean; installable: boolean; changes: string[] };
}

export type AboutLang = "pl" | "en";

/** the event upgrade/client's box listens to (upgrade/client/upgrade.ts: UPGRADE_EVENT) */
export const UPGRADE_EVENT = "view-shell:upgrade";

export const ABOUT_TEXTS = {
  pl: {
    title: "O programie",
    version: "wersja",
    close: "Zamknij",
    license: "Licencja",
    // the license of every program of the family (View-Shell LICENSE.txt), in two sentences
    licenseShort:
      "Freeware: program można bezpłatnie używać, także komercyjnie, i przekazywać dalej w niezmienionej postaci. Bez gwarancji; pełny tekst licencji w pliku LICENSE.",
    // a program of its own license, docs/about.json "license": GPL-3.0-only / GPL-3.0-or-later
    licenseGpl3:
      "Wolne oprogramowanie na licencji GNU GPL w wersji 3: można go używać, zmieniać i rozpowszechniać na jej warunkach. Bez gwarancji; pełny tekst licencji w pliku LICENSE.",
    licenseOther: (id: string) => `Licencja ${id}. Pełny tekst licencji w pliku LICENSE.`,
    licenseText: "Pełny tekst licencji (LICENSE)",
    licenseHide: "Ukryj tekst licencji",
    github: "Na GitHubie",
    checking: "sprawdzam…",
    unknown: "nie udało się sprawdzić (brak sieci albo GitHub nie odpowiada)",
    check: "Sprawdź aktualizacje",
    checkT: "Zapytaj GitHuba teraz o najnowsze wydanie (program sprawdza też sam co 5 minut)",
    current: (v: string) => `${v}: masz najnowszą wersję`,
    older: (v: string) => `${v}: masz nowszą wersję`,
    newer: (v: string) => `${v}: jest nowsza wersja`,
    update: (v: string) => `Aktualizuj do ${v}`,
    updateT: "Pobierz, sprawdź sumą SHA-256 i zainstaluj; postęp w okienku w prawym dolnym rogu",
    release: "Strona wydania",
    newIn: (v: string) => `Co nowego w ${v}`,
    changes: (since: string | null, to: string | null) =>
      to ? `Zmiany w ${to.replace(/^v/, "")}${since ? ` (od ${since.replace(/^v/, "")})` : ""}` : since ? `Zmiany od ${since.replace(/^v/, "")}` : "Zmiany",
    noChanges: "Brak zmian do pokazania.",
  },
  en: {
    title: "About",
    version: "version",
    close: "Close",
    license: "License",
    licenseShort: "Freeware: free to use, also commercially, and to pass on unmodified. No warranty; the full license text is in the LICENSE file.",
    licenseGpl3:
      "Free software under the GNU GPL version 3: you may use, change and pass it on under its terms. No warranty; the full license text is in the LICENSE file.",
    licenseOther: (id: string) => `The ${id} license. The full license text is in the LICENSE file.`,
    licenseText: "The full text of the license (LICENSE)",
    licenseHide: "Hide the text of the license",
    github: "On GitHub",
    checking: "checking…",
    unknown: "could not be checked (no network, or GitHub does not answer)",
    check: "Check for updates",
    checkT: "Ask GitHub for the latest release now (the program also checks by itself every 5 minutes)",
    current: (v: string) => `${v}: you have the latest version`,
    older: (v: string) => `${v}: yours is newer`,
    newer: (v: string) => `${v}: a newer version is out`,
    update: (v: string) => `Update to ${v}`,
    updateT: "Fetch it, check it against its SHA-256 and install it; the progress in the box at the bottom right",
    release: "The release page",
    newIn: (v: string) => `What is new in ${v}`,
    changes: (since: string | null, to: string | null) =>
      to ? `Changes in ${to.replace(/^v/, "")}${since ? ` (since ${since.replace(/^v/, "")})` : ""}` : since ? `Changes since ${since.replace(/^v/, "")}` : "Changes",
    noChanges: "No changes to show.",
  },
};

/** the language of the window: the one given, else the page's */
export function aboutLang(lang?: string): AboutLang {
  const l = lang ?? (typeof document !== "undefined" ? document.documentElement.lang : "") ?? "";
  return /^pl\b/i.test(l) ? "pl" : "en";
}

/** the text in the language, else in the other one */
export function aboutText(d: Pick<AboutData, "pl" | "en">, lang: AboutLang): Required<AboutText> {
  const a = d[lang] ?? {};
  const b = d[lang === "pl" ? "en" : "pl"] ?? {};
  return { description: a.description ?? b.description ?? "" };
}

/**
 * the license in two sentences: the family's freeware (no `license` in docs/about.json, or
 * "freeware"), the GNU GPL 3 (GPL-3.0-only, GPL-3.0-or-later, GPL-3.0+), else its name
 */
export function licenseSentences(license: string | undefined, lang: AboutLang): string {
  const t = ABOUT_TEXTS[lang];
  const id = license?.trim() ?? "";
  if (!id || /^freeware$/i.test(id)) return t.licenseShort;
  if (/^GPL-3\.0(-only|-or-later|\+)?$/i.test(id)) return t.licenseGpl3;
  return t.licenseOther(id);
}

/** where GitHub's latest stands against this one */
export function githubState(d: Pick<AboutData, "latest" | "version">): "newer" | "current" | "older" | "unknown" {
  const l = d.latest;
  if (!l) return "unknown";
  if (l.newer) return "newer";
  return l.version.replace(/^v/, "") === d.version.replace(/^v/, "").split("+")[0] ? "current" : "older";
}

export function About(props: { translateChange?: (text: string) => string; onClose: () => void; logo?: ReactNode; lang?: string; headers?: Record<string, string>; onUpdate?: () => void; children?: ReactNode }) {
  const { onClose } = props;
  // the headers of the first render: a new object at every render of the program asks nothing again
  const headers = useRef(props.headers).current;
  const [data, setData] = useState<AboutData | null>(null);
  const [github, setGithub] = useState<"wait" | "done">("wait");
  const [license, setLicense] = useState<string | null>(null);
  const [showLicense, setShowLicense] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const lang = aboutLang(props.lang);
  const t = ABOUT_TEXTS[lang];

  // the page still shown (Check for updates answers after a close)
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);
  const check = () => {
    setGithub("wait");
    fetch("/api/about?check=1", { headers })
      .then((r) => (r.ok ? (r.json() as Promise<AboutData>) : null))
      .then((d) => {
        if (!live.current) return;
        if (d) setData(d);
        setGithub("done");
      })
      .catch(() => live.current && setGithub("done"));
  };

  useEffect(() => {
    let live = true;
    const get = (q: string) => fetch(`/api/about${q}`, { headers }).then((r) => (r.ok ? (r.json() as Promise<AboutData>) : null));
    // the program at once, GitHub when it answers
    get("?github=0")
      .then((d) => live && d && setData((old) => old ?? d))
      .catch(() => {});
    get("")
      .then((d) => {
        if (!live) return;
        if (d) setData(d);
        setGithub("done");
      })
      .catch(() => live && setGithub("done"));
    return () => {
      live = false;
    };
  }, [headers]);

  useEffect(() => {
    // Escape closes it, also when the focus is lost (a button gone)
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", key, true);
    box.current?.focus();
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);

  const toggleLicense = () => {
    setShowLicense((s) => !s);
    if (license === null)
      fetch("/api/about/license", { headers })
        .then((r) => (r.ok ? r.text() : ""))
        .then(setLicense)
        .catch(() => setLicense(""));
  };
  const update = () => {
    if (props.onUpdate) props.onUpdate();
    else window.dispatchEvent(new Event(UPGRADE_EVENT));
    onClose();
  };

  const text = data ? aboutText(data, lang) : null;
  const gh = data ? githubState(data) : "unknown";
  const l = data?.latest;
  return (
    <div className="about-back" data-keep-panel="" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="about-window" role="dialog" aria-modal="true" aria-labelledby="about-title" tabIndex={-1} ref={box}>
        <div className="about-head">
          {props.logo && <span className="about-logo">{props.logo}</span>}
          <div className="about-name">
            <h2 id="about-title">{data?.name ?? t.title}</h2>
            <div className="about-version">
              {t.version} <b>{data?.version ?? "…"}</b>
            </div>
          </div>
          <button className="about-x" aria-label={t.close} title={t.close} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="about-body">
          {text?.description && <p className="about-desc">{text.description}</p>}
          {data && (
            <div className="about-license">
              <p>{licenseSentences(data.license, lang)}</p>
              {data?.licenseFile && (
                <button className="about-link" aria-expanded={showLicense} onClick={toggleLicense}>
                  {showLicense ? t.licenseHide : t.licenseText}
                </button>
              )}
              {showLicense && <pre className="about-license-text">{license ?? "…"}</pre>}
            </div>
          )}
          {props.children && <div className="about-extra">{props.children}</div>}
          {data && (
            <div className="about-github">
              <h3>{t.github}</h3>
              <p>
                {l && gh === "newer" ? (
                  <b>{t.newer(l.version)}</b>
                ) : l && gh === "current" ? (
                  t.current(l.version)
                ) : l && gh === "older" ? (
                  t.older(l.version)
                ) : github === "wait" ? (
                  t.checking
                ) : (
                  t.unknown
                )}
                {l && (
                  <>
                    {" · "}
                    <a href={l.url} target="_blank" rel="noopener noreferrer">
                      {t.release}
                    </a>
                  </>
                )}
              </p>
              <p>
                <button className="about-check" title={t.checkT} disabled={github === "wait"} onClick={check}>
                  {t.check}
                </button>
              </p>
              {l && gh === "newer" && (
                <>
                  {(l.installable || props.onUpdate) && (
                    <p>
                      <button className="about-update" title={t.updateT} onClick={update}>
                        {t.update(l.version)}
                      </button>
                    </p>
                  )}
                  {l.changes.length > 0 && (
                    <>
                      <h4>{t.newIn(l.version)}</h4>
                      <ul className="about-changes">
                        {l.changes.map((c, i) => (
                          <li key={i}>{props.translateChange?.(c) ?? c}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {data && (
            <div className="about-this">
              <h3>{t.changes(data.changes.since, data.changes.to)}</h3>
              {data.changes.items.length ? (
                <ul className="about-changes">
                  {data.changes.items.map((c, i) => (
                    <li key={i}>{props.translateChange?.(c) ?? (lang === "pl" ? data.changes.pl?.[i] : undefined) ?? c}</li>
                  ))}
                </ul>
              ) : (
                <p className="about-dim">{t.noChanges}</p>
              )}
            </div>
          )}
        </div>
        <div className="about-foot">
          <button onClick={onClose}>{t.close}</button>
        </div>
      </div>
    </div>
  );
}
