# Placeholder texture

`placeholder_x.png` is the base game's "bad texture" (the red X on purple that dev buttons show), 64x64.

Rule (owner, 2026-12-04): any texture that is needed but not drawn yet is a **copy of this file at its final path and
final file name** under `Common/Textures/`. Code and XML refer to that final name from the start, so replacing the art
later means replacing one image file and nothing else.

Every placeholder in use is listed in `placeholders.txt` (one path per line, relative to the mod root), so they can be
found and replaced before a release.
