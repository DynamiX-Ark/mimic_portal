#!/bin/bash
# G1 -> Lumo retarget with human-humanoid-tools' robot-to-robot IK (R2R), paired with rp1_retarget.sh:
#   HHT=<human-humanoid-tools checkout> tools/data/lumo_retarget.sh <G1 CSV dir> <out dir> [source fps, default 50]
# Input: tools/data/lumo_data.py g1csv (50 Hz) output; its shard_* subdirectories are retargeted one
# after another into <out dir>/shard_*. Robot presets: assets/hhtools_robots/{g1,lumo}; meshes from tools/download_data.sh.
# Resumable: a rerun skips finished clips (a Newton crash kills the worker, so each shard is retried).
set -u
IN=$(realpath "${1:?G1 CSV dir}"); OUT=$(realpath -m "${2:?out dir}"); SFPS=${3:-50}
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$SCRIPT_DIR/../.." && pwd)
HHT=$(realpath "${HHT:?set HHT to a checkout of github.com/Roboparty/human-humanoid-tools}")
cd "$REPO" || exit 1
PY=${HHT_PYTHON:-$HHT/.venv/bin/python}
R=$PWD/data/hhtools_robots
mkdir -p "$R/g1" && cp assets/hhtools_robots/g1/* "$R/g1/"
ln -sfn "$PWD/data/g1_description/meshes" "$R/g1/meshes"
rm -f "$R/lumo/lumo.urdf"
mkdir -p "$R/lumo/urdf"
cp assets/hhtools_robots/lumo/robot.yaml "$R/lumo/"
cp assets/hhtools_robots/lumo/r2r_calibration_g1.yaml "$R/lumo/urdf/"
cp assets/hhtools_robots/lumo/r2r_calibration_g1.yaml "$R/lumo/"
cp "$PWD/data/lumo_29dof_mjlab/urdf/lumo.urdf" "$R/lumo/urdf/lumo.urdf"
ln -sfn "$PWD/data/lumo_29dof_mjlab/meshes" "$R/lumo/meshes"
export HHTOOLS_ROBOT_PATH=$R PYTHONUNBUFFERED=1
shards=$(cd "$IN" && ls -d shard_* 2>/dev/null) || shards=.
for s in $shards; do
  mkdir -p "$OUT/$s"
  for try in 1 2 3 4 5; do
    (cd "$HHT" && "$PY" scripts/batch_r2r_retarget.py --source-robot g1 --target-robot lumo --in "$IN/$s" --out "$OUT/$s" \
      --profile mimic --backend newton --source-fps "$SFPS" --fps 50 --ik-iterations 24 --skip-existing --in-process \
      --failure-log "$OUT/$s/failures.jsonl" >> "$OUT/$s/log.txt" 2>&1) && break
    echo "try $try exit $?" >> "$OUT/$s/log.txt"
  done
  echo "$s: $(find "$OUT/$s" -name '*.csv' -size +0 | wc -l) clips"
done
