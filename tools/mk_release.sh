#!/usr/bin/env bash
# Cut a release: build every package from the tagged commit through the gate of the Makefile,
# publish them as a GitHub Release of that tag. View-Shell's tools/mk_release.sh, the one copy
# for every program of the family (Start View, CAD View, PDF View, … FITS View, PC View): the
# program's own tools/mk_release.sh only calls this one in its submodule
# (exec src/view-shell/tools/mk_release.sh "$@"), so `tools/mk_release.sh TAG` stays the way to
# release. From SafeEmbeddedLibrary's, which, with ciq-worker-project's, stays its own.
#
# Usage:  tools/mk_release.sh [--dry-run] [--draft] [--no-publish] TAG
#
#   TAG           v<x.y[.z]>, e.g. v0.3 (the version of the packages: 0.3)
#   --dry-run     build everything and write RELEASE.md into the folder of the release, but
#                 keep no tag and publish nothing; a dirty tree is allowed (said out loud:
#                 such packages match no commit)
#   --draft       publish the GitHub Release as a draft
#   --no-publish  tag locally and leave the packages in artefacts/release-TAG/ without
#                 pushing or publishing (a machine without gh)
#
#   RELEASE_TARGETS (environment): the make targets of the packages, default "packages";
#                 PC-View with its ARM agents: RELEASE_TARGETS="packages agents-arm"
#   MAC_EXTRA_ARCHES (environment or tools/release.conf): the macOS packages beside Apple
#                 silicon's, default "x64" (an Intel Mac): `make mac MAC_ARCH=<arch>` once
#                 more, the gate not run again; "" for none. Only where the Makefile has a
#                 target `mac` that takes MAC_ARCH (CAM View has none: no macOS)
#   tools/release.conf (optional, sourced): NAME= the name the packages begin with, when there
#                 is no package.json (ciq-worker-project: NAME=ciq); RELEASE_TARGETS= as above;
#                 RELEASE_REPO= where the GitHub Release goes (owner/name); a function
#                 use_custom FILE printing how a file of its own is used (the notes)
#
# Where the release goes: RELEASE_REPO, else <repository>-release when it exists (a public
# repository of the releases only, e.g. ArkadiuszRaj/CAD-View-release: the packages for those
# without access to the private sources; Start View looks there first, without a token), else
# the repository itself. The tag is always pushed to the repository of the sources; a
# repository of the releases gets a tag of the same name on its own default branch (it must
# have a commit: a README). The notes list the changes in short ("Zmiany / Changes": the first
# clause of each commit's subject since the previous tag, the trivial left out; tools/about.mjs,
# the same list Help › About shows), never the commits themselves.
#
# What it does, in order; a failure at any step leaves no tag and nothing published:
#   1. Preconditions: TAG well formed and unused (here and on origin), clean tree, HEAD
#      reachable on origin (the release points at a commit others can fetch), gh logged in,
#      MinGW-w64 and NSIS when the repository has a Windows package.
#   2. The tag, local for now: the packages take their version from it (git describe in
#      packaging/package.sh), so they say 0.3, not 0.2+5.gab0a886.
#   3. `make packages` ($RELEASE_TARGETS) into the folder of the release: the gate is in it (every package needs
#      `make test`: the type check and the tests), then .deb, AppImage, Windows zip and
#      installer, whatever the repository builds.
#   3b. When the program has docs/manual-pdf.json (or its Makefile a target `manual`): the
#      manual as PDFs (tools/manual_pdf.py --all, every language of the config) into the
#      same folder, the version of TAG on their cover; published with the packages under
#      their own names, without the version (releases/latest/download/<name>.pdf stays
#      a link that works). Without either nothing changes.
#   4. Release notes (commit, gate, the packages with their SHA-256, how to install them, the
#      changes since the last tag in short, "## Zmiany / Changes", which Help › About of an older
#      version shows of this one): the text of the GitHub Release. The table of the packages
#      is read by Start View, which checks a package it downloads against it (keep its form:
#      | `file` | size | `sha-256` |).
#   5. The tag pushed; `gh release create TAG` with the packages.
#   6. In a repository of the releases: its README.md (the product part of README.md, the logo
#      next to it, no links into the private sources but LICENSE; a section of the license when
#      it names none), LICENSE (the family's freeware license, View-Shell LICENSE.txt; the
#      program's own LICENSE when docs/about.json names its own license, "license":
#      "GPL-3.0-only", and then the section says that license), the logo and the other images
#      README.md shows (screenshots: into img/ there), when they changed.
#
# One heavy build at a time on this machine, in RAM: the whole release holds the machine's build
# token (build-token, ~/.local/bin, when it is there; `build-token status`), taken here unless the
# caller holds it (BUILD_TOKEN), named after the repository (view-launcher, cad-view, ...); its
# tmpfs directory BUILD_TMP (/dev/shm/build/<name>) is where packaging/package.sh keeps its
# stages, and the folder of the release is there too ($BUILD_TMP/release-TAG, else
# artefacts/release-TAG/; with --no-publish always artefacts/release-TAG/, kept for a later
# publish): the packages go from RAM to GitHub, the SSD of the repositories is written only for
# what changed in the sources (the SSD heated past its limit also after a build, writing the
# packages back). Its temperature is watched: the build stops at 67 °C and goes on at 62 °C.
#
# The release is the GitHub Release: the packages live outside the git history, consumers
# download one file (gh release download TAG -p '<file>'), Start View its AppImage or zip.
# The workflow of .github is a witness, not the release. The script never modifies the
# caller's branch or working tree.

set -euo pipefail

ARGS=("$@")
DRY_RUN=0; DRAFT=0; PUBLISH=1
while [[ $# -gt 0 ]]; do
    case "$1" in
        --dry-run)    DRY_RUN=1; shift ;;
        --draft)      DRAFT=1; shift ;;
        --no-publish) PUBLISH=0; shift ;;
        --help|-h)    sed -n '2,75p' "${BASH_SOURCE[0]}"; exit 0 ;;
        -*)           echo "unknown flag: $1" >&2; exit 2 ;;
        *)            break ;;
    esac
done
if [[ $# -ne 1 || -z "${1:-}" ]]; then
    echo "usage: $(basename "$0") [--dry-run] [--draft] [--no-publish] TAG" >&2
    exit 2
fi
TAG="$1"

# View-Shell, where this script and tools/about.mjs are
SHELL_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
REPO_ROOT=$(git rev-parse --show-toplevel)
if [[ -z "${BUILD_TOKEN:-}" ]] && command -v build-token > /dev/null; then
    exec build-token run "$(basename "$REPO_ROOT" | tr '[:upper:]' '[:lower:]')" -- "$SHELL_DIR/tools/mk_release.sh" "${ARGS[@]}"
fi
cd "$REPO_ROOT"
NAME=
# shellcheck source=/dev/null
[[ ! -f tools/release.conf ]] || . tools/release.conf
[[ -n "$NAME" ]] || NAME=$(node -p 'require("./package.json").name')
REPO=$(git remote get-url origin | sed -E 's#^(git@github.com:|https://github.com/)##; s#\.git$##')
TITLE="${REPO##*/} ${TAG}"
VERSION="${TAG#v}"
VERSION="${VERSION//-/\~}"

say() { echo "release: $*" >&2; }
die() { echo "release: error: $*" >&2; exit 1; }

# --- 1. preconditions ------------------------------------------------------------------
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+(\.[0-9]+)?(-[0-9A-Za-z.]+)?$ ]] || die "TAG must be v<x.y[.z]>, e.g. v0.3 (not '$TAG')"
if ! git diff --quiet HEAD || [[ -n "$(git ls-files --others --exclude-standard)" ]]; then
    if [[ $DRY_RUN -eq 1 ]]; then
        say "WARNING -- dirty tree; --dry-run builds from uncommitted state."
        say "           The packages are for a look, not for a release."
    else
        die "working tree not clean; commit or stash first."
    fi
fi
git rev-parse --verify --quiet "refs/tags/${TAG}" > /dev/null && die "git tag '${TAG}' already exists."
SHA=$(git rev-parse HEAD)
BRANCH=$(git rev-parse --abbrev-ref HEAD)
DATE=$(date -u +%Y-%m-%dT%H:%M:%SZ)

if [[ $DRY_RUN -eq 0 && $PUBLISH -eq 1 ]]; then
    command -v gh > /dev/null 2>&1 || die "gh (GitHub CLI) not installed -- apt install gh, then gh auth login"
    gh auth status > /dev/null 2>&1 || die "gh is not authenticated -- gh auth login"
    git fetch -q --tags origin
    [[ -z "$(git ls-remote --tags origin "refs/tags/${TAG}")" ]] || die "tag '${TAG}' already exists on origin."
    [[ -n "$(git branch -r --contains "$SHA" 2> /dev/null)" ]] ||
        die "HEAD ($SHA) is not on origin -- push the branch first, a release must point at a commit others can fetch"
fi

# the repository of the release: RELEASE_REPO, <repository>-release when there is one, else this
PUB_REPO=${RELEASE_REPO:-}
if [[ -z "$PUB_REPO" ]] && command -v gh > /dev/null 2>&1 && gh api "repos/${REPO}-release" --silent > /dev/null 2>&1; then
    PUB_REPO="${REPO}-release"
fi
PUB_REPO=${PUB_REPO:-$REPO}
PUB_BRANCH=
if [[ "$PUB_REPO" != "$REPO" && $DRY_RUN -eq 0 && $PUBLISH -eq 1 ]]; then
    PUB_BRANCH=$(gh api "repos/${PUB_REPO}" -q .default_branch 2> /dev/null) || die "the repository of the releases ${PUB_REPO} is not reachable with gh"
    gh api "repos/${PUB_REPO}/commits?per_page=1" --silent > /dev/null 2>&1 ||
        die "${PUB_REPO} has no commit yet: a release needs one (add a README there)"
    gh release view "$TAG" -R "$PUB_REPO" > /dev/null 2>&1 && die "${PUB_REPO} already has a release ${TAG}"
fi
say "the release goes to ${PUB_REPO}"
if [[ -d packaging/windows && $DRY_RUN -eq 0 ]]; then
    command -v x86_64-w64-mingw32-gcc > /dev/null && command -v makensis > /dev/null ||
        die "the Windows package needs MinGW-w64 and NSIS: sudo apt install gcc-mingw-w64-x86-64 nsis"
fi

# Previous tag -> changelog range (before ours exists).
PREV=$(git describe --tags --abbrev=0 --match 'v[0-9]*' 2> /dev/null || true)
if [[ -n "$PREV" ]]; then
    LOG_HEADER="Od / since \`${PREV}\`:"
else
    LOG_HEADER="Od początku / from the start:"
fi

# --- 2. the tag, local until the release is published -----------------------------------
git tag -a -m "release ${TAG}" "${TAG}" "$SHA"
KEEP_TAG=0
cleanup() { [[ $KEEP_TAG -eq 1 ]] || git tag -d "${TAG}" > /dev/null 2>&1 || true; }
trap cleanup EXIT

# the changes of TAG in short (as dist/about.json of its packages has them)
CHANGES=$(node "$SHELL_DIR/tools/about.mjs" "$REPO_ROOT" --md --tag "$TAG") || die "tools/about.mjs: the list of the changes failed"
[[ -n "$CHANGES" ]] || CHANGES="- (none listed)"

# --- 3. the packages, the gate on the way --------------------------------------------------
OUT="$REPO_ROOT/artefacts/release-${TAG}"
[[ -z "${BUILD_TMP:-}" || $PUBLISH -eq 0 ]] || OUT="$BUILD_TMP/release-${TAG}"
rm -rf "$OUT"; mkdir -p "$OUT"
read -ra TARGETS <<< "${RELEASE_TARGETS:-packages}"
say "make ${TARGETS[*]} (the gate: make test) -> $OUT ..."
if ! make --no-print-directory "${TARGETS[@]}" DIST="$OUT" ARTEFACTS="$OUT" > "$OUT/make.log" 2>&1; then
    tail -40 "$OUT/make.log" >&2
    die "make ${TARGETS[*]} FAILED -- no release (the log above, all of it in $OUT/make.log)"
fi
# the macOS packages of the other processors (an Intel Mac): the same program, Node.js of
# that processor; `make -o test -o build`: the gate has passed and dist/ is built
if grep -q '^mac:' Makefile 2>/dev/null && grep -q 'MAC_ARCH' Makefile; then
    for a in ${MAC_EXTRA_ARCHES-x64}; do
        say "make mac MAC_ARCH=$a -> $OUT ..."
        if ! make --no-print-directory -o test -o build mac MAC_ARCH="$a" DIST="$OUT" ARTEFACTS="$OUT" >> "$OUT/make.log" 2>&1; then
            tail -40 "$OUT/make.log" >&2
            die "make mac MAC_ARCH=$a FAILED -- no release (the log above, all of it in $OUT/make.log)"
        fi
    done
fi
GATE_RESULT="PASS"
say "gate and packages: PASS"

# the packages: the files of NAME (not the "latest" links, not SHA256SUMS)
mapfile -t FILES < <(find "$OUT" -maxdepth 1 -type f \( -name "${NAME}[-_]*" \) ! -name '*latest*' -printf '%P\n' | sort)
[[ ${#FILES[@]} -gt 0 ]] || die "make packages produced no packages in $OUT"
for f in "${FILES[@]}"; do
    [[ $DRY_RUN -eq 1 || "$f" == *"$VERSION"* ]] || die "$f does not carry the version $VERSION (git describe saw another tag?)"
done

# --- 3b. the manual as PDFs, where the program has one ----------------------------------
# docs/manual-pdf.json is enough: View-Shell's manual_pdf.py makes every language of it. A
# Makefile's own target `manual` (older programs) is used instead when there is one.
MANUALS=()
if make -n manual > /dev/null 2>&1 || [[ -f docs/manual-pdf.json ]]; then
    rm -f "$OUT"/*.pdf
    if make -n manual > /dev/null 2>&1; then
        say "make manual -> $OUT ..."
        MAKE_MANUAL=(make --no-print-directory manual DIST="$OUT" VERSION="${TAG#v}")
    else
        say "manual_pdf.py --all (docs/manual-pdf.json) -> $OUT ..."
        MAKE_MANUAL=(python3 "$SHELL_DIR/tools/manual_pdf.py" . --all --outdir "$OUT" --version "${TAG#v}")
    fi
    if ! "${MAKE_MANUAL[@]}" >> "$OUT/make.log" 2>&1; then
        tail -20 "$OUT/make.log" >&2
        die "the manual FAILED (${MAKE_MANUAL[*]}) -- no release"
    fi
    mapfile -t MANUALS < <(find "$OUT" -maxdepth 1 -type f -name '*.pdf' -printf '%P\n' | sort)
    [[ ${#MANUALS[@]} -gt 0 ]] || die "the manual produced no PDF in $OUT"
fi

# --- 4. release notes ------------------------------------------------------------------
row() { printf '| `%s` | %s | `%s` |\n' "$1" "$(stat -c '%s' "$OUT/$1")" "$(sha256sum "$OUT/$1" | awk '{print $1}')"; }
use() {
    local f=$1 t
    # tools/release.conf may say how its own files are used: use_custom FILE prints it
    if declare -F use_custom > /dev/null && t=$(use_custom "$f") && [[ -n "$t" ]]; then echo "- \`$f\`: $t"; return; fi
    case "$f" in
        *.AppImage)   echo "- \`$f\`: Linux, no installation: \`chmod +x $f && ./$f\` (or let Start View fetch it)" ;;
        *-setup.exe)  echo "- \`$f\`: Windows, the installer (per user, no administrator)" ;;
        *-macos-*.zip) a=${f##*-macos-}; a=${a%.zip}; [[ $a == arm64 ]] && a="Apple silicon" || a="Intel"
                      echo "- \`$f\`: macOS ($a), the app: open it in the Finder and drag the app into Applications; not notarized by Apple, so the first time System Settings › Privacy & Security › Open Anyway" ;;
        *.zip)        echo "- \`$f\`: Windows, unpacked anywhere (or let Start View fetch it)" ;;
        *.deb)        echo "- \`$f\`: Debian/Ubuntu, system-wide: \`sudo apt install ./$f\`" ;;
        *-macos-*.tar.gz) a=${f##*-macos-}; a=${a%.tar.gz}
                      echo "- \`$f\`: macOS, $a (arm64: Apple silicon, x64: Intel), in the Terminal: \`tar xzf $f && ${f%.tar.gz}/install.sh\` (\`--user\`: without sudo); README-macOS.txt in it" ;;
        *)            echo "- \`$f\`" ;;
    esac
}
{
    echo "# ${TITLE}"
    echo
    echo "- Tag:            \`${TAG}\`"
    echo "- Source commit:  \`${SHA}\`"
    echo "- Source branch:  \`${BRANCH}\`"
    echo "- Built (UTC):    ${DATE}"
    echo "- Gate:           \`make test\` -> **${GATE_RESULT}** on this commit"
    echo
    echo "## Artefacts"
    echo
    echo "| file | size (bytes) | sha-256 |"
    echo "|------|-------------:|---------|"
    for f in "${FILES[@]}"; do row "$f"; done
    echo
    echo "## Use"
    echo
    for f in "${FILES[@]}"; do use "$f"; done
    echo "- One file: \`gh release download ${TAG} -R ${PUB_REPO} -p '<file>'\`."
    if [[ ${#MANUALS[@]} -gt 0 ]]; then
        echo
        echo "## Manual"
        echo
        for f in "${MANUALS[@]}"; do echo "- \`$f\`: the manual of ${TAG} as a PDF, to read and print"; done
    fi
    # the changes in short (tools/about.mjs: the first clause of each subject, the trivial and
    # any e-mail address left out), the list Help › About of an older version shows of this one
    echo
    echo "## Zmiany / Changes"
    echo
    echo "${LOG_HEADER}"
    echo
    echo "$CHANGES"
} > "$OUT/RELEASE.md"

if [[ $DRY_RUN -eq 1 ]]; then
    say "--dry-run -- no tag, nothing published"
    say "packages -> $OUT"
    ls -l "$OUT" | sed 's/^/         /' >&2
    exit 0
fi

# --- 5. tag + publish --------------------------------------------------------------------
KEEP_TAG=1
say "tag ${TAG} on ${SHA}"
if [[ $PUBLISH -eq 0 ]]; then
    say "--no-publish -- the tag is local, the packages in $OUT; publish with:"
    say "  git push origin refs/tags/${TAG} && gh release create ${TAG} --title '${TITLE}' --notes-file $OUT/RELEASE.md $(printf "$OUT/%s " "${FILES[@]}" "${MANUALS[@]}")"
    exit 0
fi
git push origin "refs/tags/${TAG}"
if [[ "$PUB_REPO" == "$REPO" ]]; then
    GH_ARGS=(release create "$TAG" -R "$REPO" --title "$TITLE" --notes-file "$OUT/RELEASE.md" --verify-tag)
else
    # the tag of the same name in the repository of the releases, on its default branch
    GH_ARGS=(release create "$TAG" -R "$PUB_REPO" --title "$TITLE" --notes-file "$OUT/RELEASE.md" --target "$PUB_BRANCH")
fi
[[ $DRAFT -eq 1 ]] && GH_ARGS+=(--draft)
gh "${GH_ARGS[@]}" "${FILES[@]/#/$OUT/}" "${MANUALS[@]/#/$OUT/}"
say "published: $(gh release view "$TAG" -R "$PUB_REPO" --json url -q .url)"

# --- 6. the README of the repository of the releases ------------------------------------
# README.md is the product (its logo, installing, using): in <repository>-release the same text
# with the logo next to it and without the links into the private sources (DEVELOPMENT.md,
# docs/...), written there with the logo when they changed
if [[ "$PUB_REPO" != "$REPO" && -f README.md ]]; then
    LOGO=$(grep -o -m1 '<img src="[^"]*"' README.md | sed 's/<img src="//; s/"$//' || true)
    # a license of its own (docs/about.json "license": CAD View's GPL-3.0-only), else the family's freeware
    OWN_LICENSE=$(node -e 'try { const l = require(process.argv[1]).license; if (typeof l === "string" && l.trim() && !/^freeware$/i.test(l.trim())) console.log(l.trim()); } catch {}' "$REPO_ROOT/docs/about.json")
    OWN_LICENSE="$OWN_LICENSE" python3 - "$LOGO" README.md "$OUT/README.images" > "$OUT/README.release.md" <<'PYEOF2'
import re, sys
logo = sys.argv[1]
s = open(sys.argv[2], encoding="utf-8").read()
if logo:
    s = s.replace(f'src="{logo}"', 'src="' + logo.split("/")[-1] + '"', 1)
# the other images of the sources (screenshots): img/<name> there, listed for the upload
images = []
def there(m):
    src = m.group(2)
    if re.match(r"https?://", src) or src == logo.split("/")[-1]:
        return m.group(0)
    images.append(src)
    return m.group(1) + "img/" + src.split("/")[-1] + m.group(3)
s = re.sub(r'(<img src=")([^"]+)(")', there, s)
s = re.sub(r"(!\[[^\]]*\]\()([^)\s]+)(\))", there, s)
open(sys.argv[3], "w").write("".join(i + "\n" for i in dict.fromkeys(images)))
s = re.sub(r"\n[^\n]*\(DEVELOPMENT\.md\)[^\n]*\n", "\n", s)
s = re.sub(r"(?<!!)\[([^\]]+)\]\((?!https?://|LICENSE\))[^)]+\)", r"\1", s)  # links, not images
# the license: the family's freeware, or the program's own (OWN_LICENSE), its text beside the
# README there (LICENSE)
import os
own = os.environ.get("OWN_LICENSE", "").strip()
if "(LICENSE)" not in s:
    if re.match(r"(?i)^GPL-3\.0(-only|-or-later|\+)?$", own):
        text = ("Free software under the GNU GPL version 3: you may use, change and pass it on under its terms; no warranty. "
                "Wolne oprogramowanie na licencji GNU GPL w wersji 3; bez gwarancji. The full text: [LICENSE](LICENSE).")
    elif own:
        text = f"{own}. The full text: [LICENSE](LICENSE)."
    else:
        text = ("Freeware: free to use, also commercially, and to pass on unmodified; no warranty. "
                "Program bezpłatny, także do użytku komercyjnego; bez gwarancji. The full text: [LICENSE](LICENSE).")
    s = s.rstrip("\n") + "\n\n## Licencja / License\n\n" + text + "\n"
sys.stdout.write(s)
PYEOF2
    put_file() { # repo path local message: written when it differs from what is there
        local sha
        sha=$(gh api "repos/$1/contents/$2" --jq .sha 2> /dev/null) || sha=""
        if [[ -n "$sha" ]]; then
            gh api "repos/$1/contents/$2" --jq .content 2> /dev/null | base64 -d > "$OUT/there" 2> /dev/null || true
            cmp -s "$OUT/there" "$3" && return 0
        fi
        # the body from a file (--input), not the content as an argument: a screenshot of some
        # hundred KB is longer than the command line may be ("Argument list too long")
        python3 - "$3" "$4" "$sha" > "$OUT/put.json" <<'PYEOF3' || return 1
import base64, json, sys
body = {"message": sys.argv[2], "content": base64.b64encode(open(sys.argv[1], "rb").read()).decode()}
if sys.argv[3]:
    body["sha"] = sys.argv[3]
json.dump(body, sys.stdout)
PYEOF3
        gh api -X PUT "repos/$1/contents/$2" --input "$OUT/put.json" > /dev/null || return 1
        say "$PUB_REPO: $2 written"
    }
    if [[ -n "$OWN_LICENSE" ]]; then
        # the program's own license: its LICENSE, never the family's freeware text in its place
        LICENSE_TEXT=LICENSE
        LICENSE_MSG="LICENSE: ${OWN_LICENSE}"
    else
        LICENSE_TEXT="$SHELL_DIR/LICENSE.txt"
        [[ -f "$LICENSE_TEXT" ]] || LICENSE_TEXT=LICENSE
        LICENSE_MSG="LICENSE: the freeware license of the View programs"
    fi
    if [[ -f "$LICENSE_TEXT" ]]; then
        put_file "$PUB_REPO" LICENSE "$LICENSE_TEXT" "$LICENSE_MSG" ||
            say "WARNING: the LICENSE could not be written to $PUB_REPO (its rules?)"
    fi
    if [[ -n "$LOGO" && -f "$LOGO" ]]; then
        put_file "$PUB_REPO" "$(basename "$LOGO")" "$LOGO" "The logo of the application" ||
            say "WARNING: the logo could not be written to $PUB_REPO (its rules?)"
    fi
    while IFS= read -r img; do
        [[ -f "$img" ]] || { say "WARNING: $img (README.md) not found"; continue; }
        put_file "$PUB_REPO" "img/$(basename "$img")" "$img" "A screenshot of README.md" ||
            say "WARNING: $img could not be written to $PUB_REPO (its rules?)"
    done < "$OUT/README.images"
    put_file "$PUB_REPO" README.md "$OUT/README.release.md" "README of ${TAG}: the application, its installation and updates" ||
        say "WARNING: the README could not be written to $PUB_REPO (its rules?)"
fi
