#!/usr/bin/env bash
# Bounded diff of two builds of an AMC payload DLL (for a task allowed to change the CE payload):
#
#   bash DevTools/dualmode/ce_payload_diff.sh <oldDll> <newDll>
#
# Decompiles both with ilspycmd into project folders (one .cs file per type) under a temporary directory it creates
# and prints, then prints the types whose decompiled text differs, one per line: "changed <Type>", "only-old <Type>",
# "only-new <Type>". Compiler-generated types nested in a type are part of that type's file. Read the full diff with
#   diff -ru <tmp>/old <tmp>/new
# Exit 0 when both decompiled (whatever the list says: the caller compares it with what its task allows); exit 2 on bad
# arguments, a missing ilspycmd, or a decompile that fails or yields no type.
# ilspycmd is taken from PATH, else from $HOME/.dotnet/tools.
set -u

if [ $# -ne 2 ] || [ ! -f "$1" ] || [ ! -f "$2" ]; then
  echo "usage: ce_payload_diff.sh <oldDll> <newDll>" >&2
  exit 2
fi

ILSPY="$(command -v ilspycmd || true)"
if [ -z "$ILSPY" ] && [ -x "$HOME/.dotnet/tools/ilspycmd" ]; then
  ILSPY="$HOME/.dotnet/tools/ilspycmd"
fi
if [ -z "$ILSPY" ]; then
  echo "ilspycmd not found on PATH or in \$HOME/.dotnet/tools (dotnet tool install -g ilspycmd)" >&2
  exit 2
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/amc-payload-diff.XXXXXX")"
echo "work: $WORK"
for side in old new; do
  if [ "$side" = old ]; then dll="$1"; else dll="$2"; fi
  if ! "$ILSPY" -p -o "$WORK/$side" "$dll" >/dev/null 2>"$WORK/$side.err"; then
    echo "ilspycmd failed on $dll (see $WORK/$side.err)" >&2
    exit 2
  fi
  if [ -z "$(find "$WORK/$side" -name '*.cs' ! -path "$WORK/$side/Properties/*" 2>/dev/null | head -n 1)" ]; then
    echo "ilspycmd produced no type for $dll (see $WORK/$side.err)" >&2
    exit 2
  fi
done

# One file per type: <Namespace>/<Type>.cs (or <Type>.cs at the root). Project and assembly-info files are not types.
list() { (cd "$1" && find . -name '*.cs' ! -path './Properties/*' | sed 's#^\./##' | sort); }
list "$WORK/old" > "$WORK/old.list"
list "$WORK/new" > "$WORK/new.list"
type_of() { local f="${1%.cs}"; echo "${f//\//.}"; }

comm -12 "$WORK/old.list" "$WORK/new.list" | while read -r f; do
  cmp -s "$WORK/old/$f" "$WORK/new/$f" || echo "changed $(type_of "$f")"
done
comm -23 "$WORK/old.list" "$WORK/new.list" | while read -r f; do echo "only-old $(type_of "$f")"; done
comm -13 "$WORK/old.list" "$WORK/new.list" | while read -r f; do echo "only-new $(type_of "$f")"; done
# Assembly-level attributes (AssemblyInfo) are compared too: a change there is not a type but must be seen.
for f in Properties/AssemblyInfo.cs; do
  if [ -f "$WORK/old/$f" ] || [ -f "$WORK/new/$f" ]; then
    cmp -s "$WORK/old/$f" "$WORK/new/$f" 2>/dev/null || echo "changed (assembly attributes) $f"
  fi
done
exit 0
