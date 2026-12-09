"""Lumo (lumo_29dof) data: G1 clips retargeted G1 -> Lumo with human-humanoid-tools' R2R (tools/data/lumo_retarget.sh).

    g1csv <npz dir> <out> [--shards N] [--fps 50] [--clips ...]
                                         G1 npz clips (pelvis-first world body states, 50 Hz) -> MotionDecode-style
                                         G1 CSVs (R2R input), split into <out>/shard_<i>/
    npz   <lumo csv dir> <out>           R2R Lumo CSVs -> lean npz clips (root position, wxyz root quaternion,
                                         joint pos in lumo_mjlab.xml MJCF order, fps)
    qa    <lumo npz dir> [--fix-floor]   Kinematic QA against lumo_mjlab.xml (finiteness, joint limits,
                                         >30 deg/frame jumps, collision sole floor z; --fix-floor snaps
                                         the 2nd percentile lowest collision-geom z to -0.005 m)
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path

import mujoco
import numpy as np

G1_JOINTS = [
    "left_hip_pitch_joint", "left_hip_roll_joint", "left_hip_yaw_joint", "left_knee_joint",
    "left_ankle_pitch_joint", "left_ankle_roll_joint",
    "right_hip_pitch_joint", "right_hip_roll_joint", "right_hip_yaw_joint", "right_knee_joint",
    "right_ankle_pitch_joint", "right_ankle_roll_joint",
    "waist_yaw_joint", "waist_roll_joint", "waist_pitch_joint",
    "left_shoulder_pitch_joint", "left_shoulder_roll_joint", "left_shoulder_yaw_joint", "left_elbow_joint",
    "left_wrist_roll_joint", "left_wrist_pitch_joint", "left_wrist_yaw_joint",
    "right_shoulder_pitch_joint", "right_shoulder_roll_joint", "right_shoulder_yaw_joint", "right_elbow_joint",
    "right_wrist_roll_joint", "right_wrist_pitch_joint", "right_wrist_yaw_joint",
]  # fmt: skip
REPO = Path(__file__).resolve().parents[2]
LUMO_XML = str(REPO / "data/lumo_29dof_mjlab/lumo_mjlab.xml")
OBJ_PREFIX = "x__"
FLOOR = -0.005


def lumo_joints(xml_path: str = LUMO_XML) -> list[str]:
    m = mujoco.MjModel.from_xml_path(xml_path)
    return [m.joint(i).name for i in range(m.njnt) if m.jnt_type[i] != mujoco.mjtJoint.mjJNT_FREE]


def g1csv(a: argparse.Namespace) -> None:
    files = sorted(Path(a.src).glob("*.npz"))
    if a.clips:
        wanted = set(a.clips)
        files = [f for f in files if f.stem in wanted]
        missing = sorted(wanted - {f.stem for f in files})
        if missing:
            raise SystemExit(f"requested clips not found in {a.src}: {missing}")
    header = ["root_pos_x(m)", "root_pos_y(m)", "root_pos_z(m)", "root_rot_w", "root_rot_x", "root_rot_y", "root_rot_z"]
    header += [f"dof_{n}(rad)" for n in G1_JOINTS]
    for i, f in enumerate(files):
        d = np.load(f)
        if float(d["fps"].reshape(-1)[0]) != a.fps:
            raise SystemExit(f"{f}: fps {d['fps']} != {a.fps}")
        rows = np.concatenate((d["body_pos_w"][:, 0], d["body_quat_w"][:, 0], d["joint_pos"]), -1)
        # R2R takes a folder holding an object_*.csv for an interaction scene and skips all of its clips
        stem = f"{OBJ_PREFIX}{f.stem}" if f.stem.startswith("object_") else f.stem
        out = Path(a.out) / f"shard_{i % a.shards}" / f"{stem}.csv"
        out.parent.mkdir(parents=True, exist_ok=True)
        np.savetxt(out, rows, delimiter=",", fmt="%.6f", header=",".join(header), comments="")
    print(len(files), "clips ->", a.out)


def load_lumo_csv(path: Path, joints: list[str]) -> tuple[np.ndarray, float | None]:
    """qpos rows [root xyz, root wxyz, joints in MJCF order] and the sample rate of an R2R Lumo CSV."""
    fps = None
    head = []
    n_meta = 0
    with open(path) as fh:
        for n_meta, line in enumerate(fh):
            if not line.startswith("#"):
                head = line.strip().split(",")
                break
            if line.startswith("# sample_rate:"):
                fps = float(line.split(":")[1])
    raw = np.loadtxt(path, delimiter=",", skiprows=n_meta + 1, ndmin=2)
    col = {n: i for i, n in enumerate(head)}
    q = raw[:, [col[k] for k in ("root_qw", "root_qx", "root_qy", "root_qz")]]
    q /= np.linalg.norm(q, axis=-1, keepdims=True)
    q *= np.where(q[:, :1] < 0, -1.0, 1.0)
    qpos = np.concatenate(
        (raw[:, [col["root_x"], col["root_y"], col["root_z"]]], q, raw[:, [col[f"dof_{n}"] for n in joints]]),
        -1,
    )
    return qpos, fps


def npz(a: argparse.Namespace) -> None:
    joints = lumo_joints(a.xml)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    n = bad = 0
    for f in sorted(Path(a.src).rglob("*.csv")):
        if f.stat().st_size == 0 or f.with_suffix(".csv.skip").exists():
            bad += 1
            continue
        qpos, fps = load_lumo_csv(f, joints)
        if fps is None or len(qpos) < 2 or not np.isfinite(qpos).all():
            bad += 1
            continue
        np.savez(
            out / f"{f.stem.removeprefix(OBJ_PREFIX)}.npz",
            fps=np.array([fps]),
            body_pos_w=qpos[:, None, :3].astype(np.float32),
            body_quat_w=qpos[:, None, 3:7].astype(np.float32),
            joint_pos=qpos[:, 7:].astype(np.float32),
        )
        n += 1
    print(n, "clips ->", out, "| skipped/unreadable:", bad)


def _lowest_collision_z(m: mujoco.MjModel, d: mujoco.MjData, geoms: list[int], mesh_verts: dict[int, np.ndarray]) -> float:
    zs = []
    for g in geoms:
        p, R, s, t = d.geom_xpos[g], d.geom_xmat[g].reshape(3, 3), m.geom_size[g], m.geom_type[g]
        if t == mujoco.mjtGeom.mjGEOM_SPHERE:
            zs.append(p[2] - s[0])
        elif t == mujoco.mjtGeom.mjGEOM_CAPSULE:
            zs.append(p[2] - s[0] - abs(R[2, 2]) * s[1])
        elif t == mujoco.mjtGeom.mjGEOM_BOX:
            zs.append(p[2] - np.abs(R[2]) @ s[:3])
        elif t == mujoco.mjtGeom.mjGEOM_CYLINDER:
            zs.append(p[2] - abs(R[2, 2]) * s[1] - np.hypot(R[2, 0], R[2, 1]) * s[0])
        elif t == mujoco.mjtGeom.mjGEOM_MESH:
            zs.append((mesh_verts[g] @ R.T)[:, 2].min() + p[2])
    return float(min(zs))


def qa(a: argparse.Namespace) -> None:
    m = mujoco.MjModel.from_xml_path(a.xml)
    d = mujoco.MjData(m)
    geoms = [g for g in range(m.ngeom) if m.geom_contype[g] or m.geom_conaffinity[g]]
    mesh_verts = {}
    for g in geoms:
        if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH:
            i = m.geom_dataid[g]
            mesh_verts[g] = m.mesh_vert[m.mesh_vertadr[i] : m.mesh_vertadr[i] + m.mesh_vertnum[i]]

    jnt_ids = [i for i in range(m.njnt) if m.jnt_type[i] != mujoco.mjtJoint.mjJNT_FREE]
    jnt_low = np.array([m.jnt_range[i, 0] for i in jnt_ids], dtype=np.float64)
    jnt_high = np.array([m.jnt_range[i, 1] for i in jnt_ids], dtype=np.float64)
    jnt_names = [m.joint(i).name for i in jnt_ids]

    files = sorted(Path(a.src).glob("*.npz"))
    if not files:
        raise SystemExit(f"no .npz files in {a.src}")

    q02s, q05s, max_deltas_deg, limit_violations, shifts = [], [], [], [], []
    nonfinite = []
    jump_clips = []
    total_frames = 0
    for f in files:
        z = dict(np.load(f))
        fps = float(z["fps"].reshape(-1)[0])
        pos = z["body_pos_w"][:, 0]
        quat = z["body_quat_w"][:, 0]
        jp = z["joint_pos"]
        T = len(jp)
        total_frames += T

        if not (np.isfinite(pos).all() and np.isfinite(quat).all() and np.isfinite(jp).all()):
            nonfinite.append(f.stem)
            continue

        # Joint limit check
        over_low = (jnt_low - jp).max(axis=0)
        over_high = (jp - jnt_high).max(axis=0)
        viol = np.maximum(over_low, over_high)
        max_viol = float(viol.max())
        if max_viol > 1e-3:
            worst_j = jnt_names[int(viol.argmax())]
            limit_violations.append((f.stem, worst_j, max_viol))

        # Per-frame joint delta check
        delta_deg = float(np.rad2deg(np.abs(np.diff(jp, axis=0)).max())) if T > 1 else 0.0
        max_deltas_deg.append(delta_deg)
        if delta_deg > 30.0:
            jump_clips.append((f.stem, delta_deg))

        # Lowest collision-geom z
        lows = np.empty(T, dtype=np.float64)
        for t in range(T):
            d.qpos[:3] = pos[t]
            d.qpos[3:7] = quat[t]
            d.qpos[7:] = jp[t]
            mujoco.mj_kinematics(m, d)
            lows[t] = _lowest_collision_z(m, d, geoms, mesh_verts)

        q02 = float(np.quantile(lows, 0.02))
        q05 = float(np.quantile(lows, 0.05))
        if a.fix_floor:
            dz = FLOOR - q02
            if abs(dz) >= 1e-3:
                z["body_pos_w"][..., 2] += np.float32(dz)
                tmp = str(f) + ".tmp.npz"
                np.savez(tmp, **z)
                os.replace(tmp, f)
                shifts.append(dz)
                q02 += dz
                q05 += dz
            else:
                shifts.append(0.0)
        q02s.append(q02)
        q05s.append(q05)
        if len(files) <= 10:
            print(
                f"  {f.stem:24s} T={T:5d} fps={fps:4.1f} q02={q02:+.4f}m q05={q05:+.4f}m "
                f"max_dq={delta_deg:5.2f}deg jlim_viol={max_viol:.4f}rad"
            )

    print(
        f"QA summary ({len(files)} clips, {total_frames} frames): "
        f"nonfinite={len(nonfinite)}, jlim_viol(>1mrad)={len(limit_violations)}, "
        f"jumps(>30deg/frame)={len(jump_clips)}"
    )
    if limit_violations:
        print("  worst jlim violations:", sorted(limit_violations, key=lambda x: -x[2])[:5])
    if jump_clips:
        print("  >30 deg/frame jumps:", sorted(jump_clips, key=lambda x: -x[1])[:5])
    if q02s:
        print(
            f"  floor q02: median={np.median(q02s):+.4f}m min={min(q02s):+.4f}m max={max(q02s):+.4f}m | "
            f"q05: median={np.median(q05s):+.4f}m min={min(q05s):+.4f}m max={max(q05s):+.4f}m"
        )
    if max_deltas_deg:
        print(f"  max per-frame joint delta: median={np.median(max_deltas_deg):.2f}deg max={max(max_deltas_deg):.2f}deg")
    if a.fix_floor and shifts:
        arr = np.array(shifts)
        print(
            f"  fix-floor: shifted {(arr != 0).sum()}/{len(arr)} clips, "
            f"dz median={np.median(arr) * 100:+.2f}cm min={arr.min() * 100:+.2f}cm max={arr.max() * 100:+.2f}cm"
        )


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("g1csv")
    p.add_argument("src")
    p.add_argument("out")
    p.add_argument("--shards", type=int, default=1)
    p.add_argument("--fps", type=float, default=50.0)
    p.add_argument("--clips", nargs="*", default=None, help="Optional clip stems to export")
    p = sub.add_parser("npz")
    p.add_argument("src")
    p.add_argument("out")
    p = sub.add_parser("qa")
    p.add_argument("src")
    p.add_argument("--fix-floor", action="store_true", help="Shift root z so 2nd-percentile sole z = -0.005 m")
    for p in sub.choices.values():
        p.add_argument("--xml", default=LUMO_XML, help="Lumo MJCF")
    a = ap.parse_args()
    a.xml = str(Path(a.xml).resolve())
    {"g1csv": g1csv, "npz": npz, "qa": qa}[a.cmd](a)


if __name__ == "__main__":
    main()
