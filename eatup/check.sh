#!/bin/bash
# One scripted check for the Blood eatup-rules port: runs every recurring miss class.
set -uo pipefail
FAIL=0
say() { printf '%s\n' "$*"; }
ok() { say "PASS  $*"; }
bad() { say "FAIL  $*"; FAIL=1; }

BLOOD=${BLOOD:-blood}
cd "$(dirname "$0")"

# 1. Compile + lint
if $BLOOD check >/tmp/eatup_check.log 2>&1; then ok "blood check"; else bad "blood check"; cat /tmp/eatup_check.log; fi

# 2. Tests must execute natively: failed=0 AND refused=0 (VM-refused tests are a miss)
TEST_OUT=$($BLOOD test 2>&1)
echo "$TEST_OUT" | tail -3
if echo "$TEST_OUT" | grep -q "failed=0" && echo "$TEST_OUT" | grep -q "refused=0"; then ok "blood test native (failed=0 refused=0)"; else bad "blood test native (failed or refused tests)"; fi

# 3. Native build
BIN=/tmp/eatup-scan-check-$$
if $BLOOD build eatup_rules.main -o "$BIN" >/tmp/eatup_build.log 2>&1; then ok "blood build"; else bad "blood build"; cat /tmp/eatup_build.log; fi

# 4. Fixture behaviour: categories, duplicates (MD5), temp age gate
FX=/tmp/eatup-fx-$$
rm -rf "$FX"; mkdir -p "$FX/AppData/Local/Temp" "$FX/Temp" "$FX/Windows/System32" "$FX/Downloads" "$FX/sub"
printf 'hello world this is a test file\n' > "$FX/a.txt"
printf 'hello world this is a test file\n' > "$FX/sub/a-copy.txt"
head -c 4096 /dev/zero | tr '\0' 'A' > "$FX/dup1.bin"; cp "$FX/dup1.bin" "$FX/dup2.bin"
printf 'x' > "$FX/AppData/Local/Temp/t.tmp"; touch -d '2 days ago' "$FX/AppData/Local/Temp/t.tmp"
printf 'log' > "$FX/Temp/old.log"; touch -d '3 days ago' "$FX/Temp/old.log"
printf 'dll' > "$FX/Windows/System32/x.dll"
printf 'exe' > "$FX/Downloads/setup.exe"
printf 'v' > "$FX/video.mp4"; printf 'p' > "$FX/report.pdf"; printf 'i' > "$FX/pic.jpg"; printf 'm' > "$FX/song.mp3"
OUT=$("$BIN" "$FX" --max-depth 4 --json 2>/dev/null)
echo "$OUT" | grep -q '"duplicate_groups":1' && echo "$OUT" | grep -q '"duplicate_bytes":4096' && echo "$OUT" | grep -q '82a7348c2e03731109d0cf45a7325b88' && ok "duplicates: 1 group, 4096 B, md5 82a7348c..." || { bad "duplicates"; echo "$OUT" | head -c 400; }
echo "$OUT" | grep -q '"temp":{"files":2,"bytes":4}' && ok "temp age gate: 2 files older than 1 day" || { bad "temp age gate"; echo "$OUT" | head -c 400; }
echo "$OUT" | grep -q '"name":"Videos","files":1' && echo "$OUT" | grep -q '"name":"Downloads","files":1' && echo "$OUT" | grep -q '"name":"System","files":1' && echo "$OUT" | grep -q '"name":"Temporary","files":2' && ok "categories" || { bad "categories"; echo "$OUT" | head -c 400; }
rm -rf "$FX" "$BIN"

# 5. Miss-class greps
grep -rn "let mut " src/ >/dev/null 2>&1 && bad "old syntax: let mut" || ok "no let mut"
grep -rn "std.crypto.md5.md5" src/ >/dev/null 2>&1 && bad "wrong API: std.crypto.md5.md5" || ok "md5 API"
MAINS=$(grep -rn "^pub fn main(" src/ | wc -l); [ "$MAINS" -eq 1 ] && ok "single main" || bad "expected 1 main, found $MAINS"

if [ "$FAIL" -eq 0 ]; then say "ALL CHECKS PASSED"; else say "CHECKS FAILED"; fi
exit $FAIL
