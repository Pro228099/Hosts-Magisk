#!/bin/sh
# Собирает установочный zip.
set -eu

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
VERSION=$(sed -n 's/^version=//p' "$ROOT/module/module.prop")
[ -n "$VERSION" ] || {
  printf 'version не найдена в module/module.prop\n' >&2
  exit 1
}

OUT="$ROOT/Hosts-Magisk-$VERSION.zip"
rm -f "$OUT"
(
  cd "$ROOT/module"
  zip -r9 "$OUT" . -x '.*' -x '*/.*' >/dev/null
)
printf '%s\n' "$OUT"
