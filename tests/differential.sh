#!/bin/bash
# Runs the Node original and the Blood binary on the same fixture and diffs
# stdout, index.json, INDEX.md, --check output and exit codes.
# Usage: differential.sh <blood-binary> <repo-root>
set -euo pipefail
BLOOD_BIN="$1"
REPO="$2"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

make_fixture() {
  local dir="$1"
  mkdir -p "$dir/tools/archive-index" "$dir/docs" "$dir/assets/gallery" "$dir/assets/ads" "$dir/scripts" "$dir/media" "$dir/notes" "$dir/shared/photos" "$dir/.git" "$dir/sub"
  cp "$REPO/tools/archive-index/build-index.mjs" "$dir/tools/archive-index/build-index.mjs"
  printf '# Project overview\n' > "$dir/README.md"
  printf '# Usage guide\n' > "$dir/docs/guide.md"
  printf 'png' > "$dir/assets/logo.png"
  printf 'echo hi\n' > "$dir/scripts/build.sh"
  printf 'mp4' > "$dir/media/demo.mp4"
  printf 'todo\n' > "$dir/notes/todo.txt"
  printf 'jpg' > "$dir/assets/gallery/img-01.jpg"
  printf 'png' > "$dir/assets/gallery/img-2.png"
  printf 'jpg' > "$dir/assets/gallery/img-abc.jpg"
  printf 'jpg' > "$dir/assets/ads/img-03.jpg"
  printf 'png' > "$dir/shared/photos/a.png"
  printf '# Notes\r\nline two\r\n' > "$dir/notes.txt"
  printf 'just text\n' > "$dir/plain.md"
  printf 'abc' > "$dir/data.bin"
  printf '[core]\n' > "$dir/.git/config"
  printf '# A | B\n' > "$dir/pipe.md"
  printf '# **Bold** `code`  title\n' > "$dir/markup.md"
  printf '\xef\xbb\xbf# BOM title\n' > "$dir/bom.md"
  printf 'first line\nsecond\n' > "$dir/nohash.txt"
  printf 'x' > "$dir/PHOTO.JPG"
  printf 'x' > "$dir/file.xyz"
  printf '# Sub index\n' > "$dir/sub/INDEX.md"
  printf '# CRLF title\r\nbody\r\n' > "$dir/crlf.md"
  printf '# Henry\xe2\x80\x99s plan \xe2\x80\x94 Monday\n' > "$dir/unicode.md"
  printf '# ' > "$dir/long.md"
  for i in $(seq 1 130); do printf 'A' >> "$dir/long.md"; done
  printf '\n' >> "$dir/long.md"
}

make_fixture "$WORK/node"
make_fixture "$WORK/blood"

# 1. Write mode: stdout, index.json and INDEX.md must be byte-identical.
(cd "$WORK/node" && node tools/archive-index/build-index.mjs > "$WORK/node-write.out" 2> "$WORK/node-write.err")
(cd "$WORK/blood" && "$BLOOD_BIN" --root . > "$WORK/blood-write.out" 2> "$WORK/blood-write.err")
diff -u "$WORK/node-write.out" "$WORK/blood-write.out"
diff -u "$WORK/node/index.json" "$WORK/blood/index.json"
diff -u "$WORK/node/INDEX.md" "$WORK/blood/INDEX.md"
echo "write mode: identical (index.json, INDEX.md, stdout)"

# 2. Check mode on a fresh index: stdout and exit code must match.
rc=0
(cd "$WORK/node" && node tools/archive-index/build-index.mjs --check > "$WORK/node-check.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/node-check.code"
rc=0
(cd "$WORK/blood" && "$BLOOD_BIN" --root . --check > "$WORK/blood-check.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/blood-check.code"
diff -u "$WORK/node-check.out" "$WORK/blood-check.out"
diff -u "$WORK/node-check.code" "$WORK/blood-check.code"
echo "check mode (clean): identical ($(cat "$WORK/blood-check.out"))"

# 3. Drift: change one file, add one, remove one; --check output and exit code must match.
for d in node blood; do
  printf 'changed\n' > "$WORK/$d/plain.md"
  printf '# Extra\n' > "$WORK/$d/extra.md"
  rm "$WORK/$d/data.bin"
done
rc=0
(cd "$WORK/node" && node tools/archive-index/build-index.mjs --check > "$WORK/node-drift.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/node-drift.code"
rc=0
(cd "$WORK/blood" && "$BLOOD_BIN" --root . --check > "$WORK/blood-drift.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/blood-drift.code"
diff -u "$WORK/node-drift.out" "$WORK/blood-drift.out"
diff -u "$WORK/node-drift.code" "$WORK/blood-drift.code"
echo "check mode (drift): identical (exit $(cat "$WORK/blood-drift.code"), $(wc -l < "$WORK/blood-drift.out") lines)"

# 4. Missing index files: output and exit code must match.
for d in node blood; do
  rm "$WORK/$d/index.json" "$WORK/$d/INDEX.md"
done
rc=0
(cd "$WORK/node" && node tools/archive-index/build-index.mjs --check > "$WORK/node-missing.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/node-missing.code"
rc=0
(cd "$WORK/blood" && "$BLOOD_BIN" --root . --check > "$WORK/blood-missing.out" 2>&1) || rc=$?
echo "$rc" > "$WORK/blood-missing.code"
diff -u "$WORK/node-missing.out" "$WORK/blood-missing.out"
diff -u "$WORK/node-missing.code" "$WORK/blood-missing.code"
echo "check mode (missing index): identical"
