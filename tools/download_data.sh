#!/bin/bash
# Download the G1-retargeted LAFAN1 motions and the G1 description, then build the MJCF asset; set up RP1 from
# RoboParty's rp1_description (meshes) and assets/rp1_28dof_mjlab (capsule-collision MJCF); set up Lumo from
# DynamiX Ark's menagerie_lite (lumo_mjlab.xml, urdf/lumo.urdf, and meshes).
# LAFAN1 (Ubisoft La Forge) is CC BY-NC-ND 4.0; Unitree G1 is BSD-3-Clause; Dobot Lumo is Apache-2.0.
set -euo pipefail
cd "$(dirname "$0")/.."
HF=https://huggingface.co/datasets/lvhaidong/LAFAN1_Retargeting_Dataset
API=https://huggingface.co/api/datasets/lvhaidong/LAFAN1_Retargeting_Dataset/tree/main
fetch() { curl -fsSL --retry 5 --retry-delay 3 --retry-all-errors "$@" || { echo "download failed: ${*: -1}" >&2; exit 1; }; }
list() {
  local out
  out=$(fetch "$API/$1" | python3 -c "import json,sys; [print(x['path']) for x in json.load(sys.stdin)]") &&
    [ -n "$out" ] || { echo "listing failed: $API/$1" >&2; exit 1; }
  echo "$out"
}
mkdir -p data/lafan1_g1 data/g1_description/meshes
CLIPS=$(list g1); MESHES=$(list robot_description/g1/meshes)
for f in $CLIPS; do fetch -o "data/lafan1_g1/$(basename "$f")" "$HF/resolve/main/$f"; done
fetch -o data/g1_description/g1_29dof_rev_1_0.urdf "$HF/resolve/main/robot_description/g1/g1_29dof_rev_1_0.urdf"
for f in $MESHES; do fetch -o "data/g1_description/meshes/$(basename "$f")" "$HF/resolve/main/$f"; done
n=$(ls data/lafan1_g1 | wc -l)
echo "motions: $n clips"
[ "$n" -eq 40 ] || { echo "expected 40 LAFAN1 clips, got $n" >&2; exit 1; }
uv run python tools/urdf_to_mjcf.py

RP1=19081d6f9fd5b613a304a7749f5886b30eb7a022  # github.com/Roboparty/rp1_description
mkdir -p data/rp1_28dof_mjlab/meshes
fetch "https://codeload.github.com/Roboparty/rp1_description/tar.gz/$RP1" |
  tar -xz -C data/rp1_28dof_mjlab/meshes --strip-components=2 "rp1_description-$RP1/meshes"
cp assets/rp1_28dof_mjlab/rp1_28dof.xml data/rp1_28dof_mjlab/
echo "RP1: $(ls data/rp1_28dof_mjlab/meshes | wc -l) meshes"

UM=1a37b051a10be723405b7ed6dc839361af036d88  # github.com/unitreerobotics/unitree_mujoco: G1 of tools/diversity
mkdir -p data/unitree_mujoco_g1
fetch "https://codeload.github.com/unitreerobotics/unitree_mujoco/tar.gz/$UM" |
  tar -xz -C data/unitree_mujoco_g1 --strip-components=3 "unitree_mujoco-$UM/unitree_robots/g1"

LUMO=1ff25063c6f93ffcd81953c996efe35b4dc70df4  # github.com/DynamiX-Ark/menagerie_lite
rm -rf data/lumo_29dof_mjlab/assets data/lumo_29dof_mjlab/meshes
mkdir -p data/lumo_29dof_mjlab/urdf data/lumo_29dof_mjlab/meshes
LUMO_ROOT="${ARK_MENAGERIE_LITE:-${DXL_MENAGERIE_LITE:-}}"
LUMO_LOCAL=${LUMO_ROOT:+${LUMO_ROOT}/lumo}
if [ -n "$LUMO_LOCAL" ] && [ -f "$LUMO_LOCAL/lumo_mjlab.xml" ] && [ -f "$LUMO_LOCAL/urdf/lumo.urdf" ] && [ -d "$LUMO_LOCAL/meshes" ]; then
  cp "$LUMO_LOCAL/lumo_mjlab.xml" data/lumo_29dof_mjlab/
  cp "$LUMO_LOCAL/urdf/lumo.urdf" data/lumo_29dof_mjlab/urdf/
  mapfile -t LUMO_MESHES < <(python3 -c "import xml.etree.ElementTree as ET; print('\n'.join(m.attrib['file'] for m in ET.parse('data/lumo_29dof_mjlab/lumo_mjlab.xml').findall('./asset/mesh')))")
  for f in "${LUMO_MESHES[@]}"; do cp "$LUMO_LOCAL/meshes/$f" "data/lumo_29dof_mjlab/meshes/$f"; done
else
  tmp_lumo=$(mktemp -d)
  fetch "https://codeload.github.com/DynamiX-Ark/menagerie_lite/tar.gz/$LUMO" |
    tar -xz -C "$tmp_lumo" --strip-components=2 \
      "menagerie_lite-$LUMO/lumo/lumo_mjlab.xml" "menagerie_lite-$LUMO/lumo/urdf/lumo.urdf" "menagerie_lite-$LUMO/lumo/meshes"
  cp "$tmp_lumo/lumo_mjlab.xml" data/lumo_29dof_mjlab/
  cp "$tmp_lumo/urdf/lumo.urdf" data/lumo_29dof_mjlab/urdf/
  mapfile -t LUMO_MESHES < <(python3 -c "import xml.etree.ElementTree as ET; print('\n'.join(m.attrib['file'] for m in ET.parse('data/lumo_29dof_mjlab/lumo_mjlab.xml').findall('./asset/mesh')))")
  for f in "${LUMO_MESHES[@]}"; do cp "$tmp_lumo/meshes/$f" "data/lumo_29dof_mjlab/meshes/$f"; done
  rm -rf "$tmp_lumo"
fi
for f in "${LUMO_MESHES[@]}"; do
  [ -f "data/lumo_29dof_mjlab/meshes/$f" ] || { echo "missing Lumo mesh: $f" >&2; exit 1; }
done
echo "Lumo: ${#LUMO_MESHES[@]} meshes"
