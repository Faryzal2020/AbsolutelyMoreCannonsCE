#!/usr/bin/env bash
# Usage: check_shared_seam.sh
# Fails if shared C# names Combat Extended outside Shared/Backend.cs, if Shared/ has an #if outside Backend.cs,
# or if a shared XML patch (Patches/**/*.xml) names a CE class (CombatExtended. or ProjectileImpactFX.).
# Shared patch files are not translated for Standalone mode, so they must not name CE classes.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 2
AMC="$(cd "$HERE/../.." && pwd)" || exit 2
SHARED="$AMC/Source/AbsolutelyMoreCannons/Shared"
[ -d "$SHARED" ] || { echo "not found: $SHARED" >&2; exit 2; }

bad=0
report() { # <title> <hits>
  if [ -n "$2" ]; then
    bad=1
    echo "FAIL: $1"
    echo "$2" | sed 's/^/  /'
  fi
}

ce_hits="$(grep -rn "CombatExtended" "$SHARED" --include='*.cs' | grep -v "^$SHARED/Backend\.cs:" | sed "s|^$SHARED/||")"
report "Shared/ names CombatExtended outside Backend.cs" "$ce_hits"

if_hits="$(grep -rnE "^[[:space:]]*#[[:space:]]*if" "$SHARED" --include='*.cs' | grep -v "^$SHARED/Backend\.cs:" | sed "s|^$SHARED/||")"
report "Shared/ has #if outside Backend.cs" "$if_hits"

xml_hits=""
if [ -d "$AMC/Patches" ]; then
  xml_hits="$(grep -rnE "CombatExtended\.|ProjectileImpactFX\." "$AMC/Patches" --include='*.xml' | sed "s|^$AMC/||")"
fi
report "Patches/ XML names a CE class" "$xml_hits"

if [ "$bad" -ne 0 ]; then echo "check_shared_seam: FAIL"; exit 1; fi
echo "check_shared_seam: PASS"
