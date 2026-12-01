#!/usr/bin/env bash
#
# Build the Lily58 ZMK firmware inside the build container.
#
#   docker-build.sh                 # every board/shield pair in build.yaml
#   docker-build.sh all             # same
#   docker-build.sh left            # lily58_left only
#   docker-build.sh right           # lily58_right only
#   docker-build.sh settings_reset  # reset image only
#
# Env overrides: OUT, ZMK_CONFIG, BUILD_ROOT, WORKSPACE.
set -euo pipefail

WORKSPACE="${WORKSPACE:-/zmk-workspace}"
OUT="${OUT:-/out}"
CONFIG_DIR="${ZMK_CONFIG:-$WORKSPACE/config}"
BUILD_ROOT="${BUILD_ROOT:-$WORKSPACE/build}"
MATRIX="$WORKSPACE/build.yaml"

cd "$WORKSPACE"
mkdir -p "$OUT"

build_one() {
  local board="$1" shield="$2"
  local dir="$BUILD_ROOT/$shield"
  local safe_board="${board//\//_}"
  local out="$OUT/${shield}-${safe_board}-zmk.uf2"

  printf '\n==> %s  (%s)\n' "$shield" "$board"
  west build -s zmk/app -d "$dir" -b "$board" -p auto -- \
    -DSHIELD="$shield" -DZMK_CONFIG="$CONFIG_DIR"

  if [[ ! -f "$dir/zephyr/zmk.uf2" ]]; then
    echo "!! build finished but $dir/zephyr/zmk.uf2 is missing" >&2
    return 1
  fi
  cp "$dir/zephyr/zmk.uf2" "$out"
  printf '    wrote %s\n' "$out"
}

# Parse the fixed-format build.yaml matrix into "board shield" lines.
matrix() {
  python3 - "$MATRIX" <<'PY'
import re
import sys

text = open(sys.argv[1], encoding="utf-8").read()
pairs = re.findall(r"-\s*board:\s*(\S+)\s*\n\s*shield:\s*(\S+)", text)
if not pairs:
    sys.exit("could not parse any board/shield pairs from build.yaml")
for board, shield in pairs:
    print(board, shield)
PY
}

# Resolve requested shields from the arguments.
declare -a WANT=()
for arg in "$@"; do
  case "$arg" in
    "" | all) ;;
    left) WANT+=("lily58_left") ;;
    right) WANT+=("lily58_right") ;;
    *) WANT+=("$arg") ;;
  esac
done

built=0
while read -r board shield; do
  [[ -z "${board:-}" ]] && continue
  if ((${#WANT[@]})); then
    keep=0
    for want in "${WANT[@]}"; do
      [[ "$want" == "$shield" ]] && keep=1
    done
    ((keep)) || continue
  fi
  build_one "$board" "$shield"
  built=$((built + 1))
done < <(matrix)

if ((built == 0)); then
  echo "No matching shields. Requested: ${WANT[*]:-<all>}" >&2
  echo "Available:" >&2
  matrix >&2
  exit 1
fi

printf '\n==> Done. %d firmware image(s) in %s\n' "$built" "$OUT"
