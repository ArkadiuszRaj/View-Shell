#!/bin/bash
# The macOS application of a View program, "<Name>.app" in a .zip: dragged into Applications,
# opened from the Dock, its own window (WKWebView, the engine of Safari: no other browser). Built
# on Linux, nothing of Apple needed: launcher.c compiled with zig, signed ad hoc with rcodesign.
# One for the family (View-Shell tools/macapp/), called from a program's packaging/package.sh
# once its macOS stage (lib/<id> with Node.js for macOS) is ready:
#
#   mk_macapp.sh app --id ID --name NAME --version VERSION --num X.Y.Z --arch arm64|x64 \
#       --lib DIR --icon FILE --out DIR/NAME.app [--category UTI] [--plist-extra FILE] \
#       [--file FILE]...
#       DIR/NAME.app: Contents/MacOS/ID (launcher.c), Info.plist (Info.plist.in), ID.icns,
#       Resources/lib (a copy of DIR: DIR/ID/node/bin/node and DIR/ID/bin/ID.js) and every
#       --file (LICENSE.txt, THIRD-PARTY-NOTICES.txt, COPYRIGHT.txt) in Resources; the whole
#       bundle signed ad hoc. --icon: SVG (drawn at 824 of 1024, Apple's margin), PNG or .icns.
#       --category: LSApplicationCategoryType (public.app-category.developer-tools);
#       --plist-extra: keys of the program's own, put into the dict as they are.
#   mk_macapp.sh zip DIR/NAME.app FILE.zip
#       the release's FILE.zip (links kept, no owner of this machine); View-Shell's upgrade
#       updates such an app ("macapp") from the ^<id>-<version>-macos-<arch>.zip$ of a release
#   mk_macapp.sh icns FILE OUT.icns
#   mk_macapp.sh zig | rcodesign
#       the path of the tool, downloaded once
#
# Not signed by Apple: without a signature macOS calls a downloaded app "damaged", signed ad hoc
# it is "from an unidentified developer", opened the first time through System Settings ›
# Privacy & Security › Open Anyway.
#
# Environment: ZIG (a zig of your own; else zig ZIG_VERSION, 0.17.1, of ziglang.org, its SHA-256
# checked against ziglang.org's index), MACAPP_CACHE (the downloads, ~/.cache/view-shell-macapp).
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
cache=${MACAPP_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/view-shell-macapp}
zig_version=${ZIG_VERSION:-0.17.1}
die() { echo "mk_macapp.sh: $*" >&2; exit 1; }

# zig (its clang cross compiles for macOS with the darwin headers it carries): the official
# build of ziglang.org, the SHA-256 of its index, kept in the cache; ZIG: one of your own
zig_tool() {
    if [ -n "${ZIG:-}" ]; then echo "$ZIG"; return; fi
    local host dir url sha file actual
    host=$(uname -m)-linux
    dir="$cache/zig-$host-$zig_version"
    if [ ! -x "$dir/zig" ]; then
        mkdir -p "$cache"
        echo "== downloading zig $zig_version" >&2
        curl -fsSL -o "$cache/zig-index.json" https://ziglang.org/download/index.json
        read -r url sha < <(python3 -c 'import json, sys
e = json.load(open(sys.argv[1]))[sys.argv[2]][sys.argv[3]]
print(e["tarball"], e["shasum"])' "$cache/zig-index.json" "$zig_version" "$host") ||
            die "zig $zig_version has no build for $host"
        file="$cache/$(basename "$url")"
        curl -fL --retry 3 --progress-bar -o "$file.part" "$url" >&2
        actual=$(sha256sum "$file.part" | cut -d' ' -f1)
        [ "$actual" = "$sha" ] || { rm -f "$file.part"; die "zig checksum mismatch ($actual, expected $sha)"; }
        rm -rf "$dir.part"
        mkdir -p "$dir.part"
        tar -xJf "$file.part" -C "$dir.part" --strip-components=1
        rm -f "$file.part"
        mv "$dir.part" "$dir"
    fi
    echo "$dir/zig"
}

# rcodesign (apple-codesign) of a release, its SHA-256 pinned here: Apple's signatures made on Linux
rcodesign_tool() {
    local v=0.29.0 sha=dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002
    local name="apple-codesign-$v-x86_64-unknown-linux-musl"
    [ "$(uname -m)" = x86_64 ] || die "rcodesign is pinned for x86_64 Linux only"
    mkdir -p "$cache"
    local archive="$cache/$name.tar.gz" tool="$cache/$name/rcodesign"
    if [ ! -f "$archive" ]; then
        curl -fL --retry 3 -o "$archive.part" "https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/$v/$name.tar.gz" >&2
        mv "$archive.part" "$archive"
    fi
    echo "$sha  $archive" | sha256sum -c --quiet - >&2 || { rm -f "$archive"; die "rcodesign $v: not the pinned SHA-256 ($archive removed)"; }
    [ -x "$tool" ] || tar -xzf "$archive" -C "$cache"
    echo "$tool"
}

# the icon: the PNGs of every size macOS asks for (16 to 1024, the @2x ones too) in one .icns;
# an SVG drawn at 824 of 1024, the margin of Apple's icons (full size it looks larger than the
# others in the Dock), a PNG taken as it is
make_icns() {
    local src=$1 out=$2 tmp
    command -v convert > /dev/null || die "ImageMagick's convert is needed for the icon (sudo apt install imagemagick)"
    tmp=$(mktemp -d)
    case "$src" in
        *.icns) cp "$src" "$out"; rm -rf "$tmp"; return ;;
        *.svg) convert -background none -density 768 "$src" -resize 824x824 -gravity center -extent 1024x1024 "PNG32:$tmp/1024.png" ;;
        *) convert -background none "$src" -resize 1024x1024 -gravity center -extent 1024x1024 "PNG32:$tmp/1024.png" ;;
    esac
    local s
    for s in 16 32 64 128 256 512; do convert "$tmp/1024.png" -resize "${s}x$s" -strip "PNG32:$tmp/$s.png"; done
    python3 - "$tmp" "$out" <<'EOF'
import struct, sys
d, out = sys.argv[1], sys.argv[2]
# the types of the PNG chunks: their size in pixels
types = [("icp4", 16), ("icp5", 32), ("ic11", 32), ("ic12", 64), ("ic07", 128), ("ic13", 256),
         ("ic08", 256), ("ic14", 512), ("ic09", 512), ("ic10", 1024)]
body = b""
for t, s in types:
    png = open(f"{d}/{s}.png", "rb").read()
    body += t.encode() + struct.pack(">I", len(png) + 8) + png
open(out, "wb").write(b"icns" + struct.pack(">I", len(body) + 8) + body)
EOF
    rm -rf "$tmp"
}

make_app() {
    local id= name= version= num= arch= lib= icon= out= category=public.app-category.developer-tools extra= files=()
    while [ $# -gt 0 ]; do
        case "$1" in
            --id) id=$2 ;; --name) name=$2 ;; --version) version=$2 ;; --num) num=$2 ;;
            --arch) arch=$2 ;; --lib) lib=$2 ;; --icon) icon=$2 ;; --out) out=$2 ;;
            --category) category=$2 ;; --plist-extra) extra=$2 ;; --file) files+=("$2") ;;
            *) die "app: unknown $1" ;;
        esac
        shift 2
    done
    [ -n "$id" ] && [ -n "$name" ] && [ -n "$version" ] && [ -n "$num" ] && [ -n "$lib" ] && [ -n "$icon" ] && [ -n "$out" ] ||
        die "app: --id, --name, --version, --num, --lib, --icon and --out are needed"
    local target
    case "$arch" in arm64) target=aarch64 ;; x64) target=x86_64 ;; *) die "app: --arch arm64 or x64, not '$arch'" ;; esac
    [ "${out%.app}" != "$out" ] || die "app: --out ends with .app ($out)"
    [ -f "$lib/$id/bin/$id.js" ] && [ -x "$lib/$id/node/bin/node" ] || die "app: no $lib/$id/bin/$id.js or $lib/$id/node/bin/node (the macOS stage first)"
    [ -f "$icon" ] || die "app: no icon $icon"
    local zig
    zig=$(zig_tool | tail -1)
    [ -x "$zig" ] || die "no zig for the launcher ($zig; ZIG=...)"
    echo "== $(basename "$out")"
    rm -rf "$out"
    mkdir -p "$out/Contents/MacOS" "$out/Contents/Resources"
    "$zig" cc -target "$target-macos.12.0" -O2 -Wall -Wextra -Werror \
        -DAPP_ID="\"$id\"" -DAPP_NAME="\"$name\"" -o "$out/Contents/MacOS/$id" "$here/launcher.c"
    rm -f "$out/Contents/MacOS/$id.o"
    python3 - "$here/Info.plist.in" "$out/Contents/Info.plist" "$id" "$name" "$num" "$version" "$category" "$extra" <<'EOF'
import sys
from xml.sax.saxutils import escape
src, dst, id_, name, num, version, category, extra = sys.argv[1:]
s = open(src, encoding="utf-8").read()
for k, v in (("ID", id_), ("NAME", name), ("NUM", num), ("VERSION", version), ("CATEGORY", category)):
    s = s.replace(f"@{k}@", escape(v))
s = s.replace("@EXTRA@", open(extra, encoding="utf-8").read() if extra else "")
open(dst, "w", encoding="utf-8").write(s)
EOF
    printf 'APPL????' > "$out/Contents/PkgInfo"
    make_icns "$icon" "$out/Contents/Resources/$id.icns"
    cp -R "$lib" "$out/Contents/Resources/lib"
    local f
    for f in "${files[@]}"; do cp "$f" "$out/Contents/Resources/"; done
    # what cannot run here is at least of the right kind
    if command -v file > /dev/null; then
        local want b
        want=$([ "$arch" = arm64 ] && echo arm64 || echo x86_64)
        for b in "$out/Contents/MacOS/$id" "$out/Contents/Resources/lib/$id/node/bin/node"; do
            file -b "$b" | grep -q "Mach-O.*$want" || die "$b is not a Mach-O $want binary: $(file -b "$b")"
        done
    fi
    # an ad hoc signature of the whole bundle (its files sealed)
    local log
    log=$(mktemp)
    "$(rcodesign_tool | tail -1)" sign "$out" > "$log" 2>&1 || { cat "$log" >&2; rm -f "$log"; die "rcodesign sign $out failed"; }
    rm -f "$log"
}

make_zip() {
    local app=${1:?the .app} file=${2:?the .zip}
    [ -f "$app/Contents/Info.plist" ] || die "zip: $app is no application"
    command -v zip > /dev/null || die "zip is needed (sudo apt install zip)"
    case "$file" in /*) ;; *) file="$PWD/$file" ;; esac
    rm -f "$file"
    # -y: links as links, -X: no owner of this machine; the modes kept (Archive Utility restores them)
    (cd "$(dirname "$app")" && zip -qryX "$file" "$(basename "$app")")
}

cmd=${1:-}
[ $# -gt 0 ] && shift
case "$cmd" in
    app) make_app "$@" ;;
    zip) make_zip "$@" ;;
    icns) make_icns "${1:?the icon}" "${2:?the .icns}" ;;
    zig) zig_tool ;;
    rcodesign) rcodesign_tool ;;
    *) sed -n '2,30p' "$0"; exit 2 ;;
esac
