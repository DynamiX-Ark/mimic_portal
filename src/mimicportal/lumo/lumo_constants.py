"""Dobot Lumo (29 DoF) entity using ``menagerie_lite/lumo/lumo_mjlab.xml``.

Joint drives use BeyondMimic-style implicit PD (10 Hz natural frequency, damping ratio 2,
action scale ``0.25 * effort_limit / stiffness``) on measured reflected rotor/gear armatures
(``3907-36``, ``5016-25``, dual-linkage ``2×5016-25``, and ``8513-22``) from
``menagerie_lite/docs/robots/lumo-beyondmimic-actuator-report.md``, with Lumo's joint effort limits
from ``actuatorfrcrange`` and ``g1mj``-style contact settings (``condim=3, priority=1`` on foot
geoms; ``condim=1`` on other colliding geoms).
"""

from __future__ import annotations

import os
import re

import mujoco
import numpy as np
from mjlab.actuator import BuiltinPositionActuatorCfg
from mjlab.entity import EntityArticulationInfoCfg, EntityCfg

from mimicportal.motion import load_npz
from mimicportal.robot import RobotSpec

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
MJCF_PATH = os.path.join(REPO, "data", "lumo_29dof_mjlab", "lumo_mjlab.xml")
MOTION_DIR = os.path.join(REPO, "data", "motions", "lumo")

ARMATURE_3907_36 = 0.0023836834  # 3907-36 (g1=6.000, g2=6.000)
ARMATURE_5016_25 = 0.008692175   # 5016-25 (g1=3.636, g2=6.707, N=24.385)
ARMATURE_8513_22 = 0.044125913   # 8513-22 (g1=4.615, g2=4.836, N=22.318)

NATURAL_FREQ = 10 * 2.0 * 3.1415926535  # 10 Hz
DAMPING_RATIO = 2.0


def _kp(arm: float) -> float:
    return arm * NATURAL_FREQ**2


def _kd(arm: float) -> float:
    return 2.0 * DAMPING_RATIO * arm * NATURAL_FREQ


# Base joint key -> (effort_limit from lumo_mjlab.xml actuatorfrcrange, reflected armature kg*m^2).
JOINT_MOTORS: dict[str, tuple[float, float]] = {
    "hip_pitch": (130.0, ARMATURE_8513_22),
    "hip_roll": (130.0, ARMATURE_8513_22),
    "hip_yaw": (130.0, ARMATURE_8513_22),
    "knee": (130.0, ARMATURE_8513_22),
    "waist_yaw": (130.0, ARMATURE_8513_22),
    "ankle_pitch": (60.0, 2.0 * ARMATURE_5016_25),
    "waist_pitch": (60.0, 2.0 * ARMATURE_5016_25),
    "waist_roll": (50.0, 2.0 * ARMATURE_5016_25),
    "ankle_roll": (45.0, 2.0 * ARMATURE_5016_25),
    "shoulder_pitch": (30.0, ARMATURE_5016_25),
    "shoulder_roll": (30.0, ARMATURE_5016_25),
    "shoulder_yaw": (30.0, ARMATURE_5016_25),
    "elbow": (30.0, ARMATURE_5016_25),
    "wrist_roll": (30.0, ARMATURE_5016_25),
    "wrist_pitch": (10.0, ARMATURE_3907_36),
    "wrist_yaw": (10.0, ARMATURE_3907_36),
}

TRACKED_BODIES = (
    "pelvis", "left_hip_roll_link", "left_knee_link", "left_ankle_roll_link",
    "right_hip_roll_link", "right_knee_link", "right_ankle_roll_link", "torso_link",
    "left_shoulder_roll_link", "left_elbow_link", "left_wrist_yaw_link",
    "right_shoulder_roll_link", "right_elbow_link", "right_wrist_yaw_link",
)  # fmt: skip

INIT_POS = (0.0, 0.0, 0.624)

DEFAULT_JOINT_POS = {
    ".*_hip_pitch_joint": -0.312,
    ".*_knee_joint": 0.669,
    ".*_ankle_pitch_joint": -0.363,
    ".*_elbow_joint": 0.6,
    "left_shoulder_roll_joint": 0.2,
    "left_shoulder_pitch_joint": 0.2,
    "right_shoulder_roll_joint": -0.2,
    "right_shoulder_pitch_joint": 0.2,
}

FOOT_GEOM_PATTERN = r"^(left|right)_foot_.*$"


def motor_of(joint_name: str) -> tuple[float, float]:
    key = joint_name.replace("left_", "").replace("right_", "").replace("_joint", "")
    return JOINT_MOTORS[key]


def action_scale(joint_name: str) -> float:
    effort, arm = motor_of(joint_name)
    return 0.25 * effort / _kp(arm)


def _model() -> mujoco.MjModel:
    return mujoco.MjModel.from_xml_path(MJCF_PATH)


def _joint_names(m: mujoco.MjModel) -> tuple[str, ...]:
    return tuple(m.joint(i).name for i in range(m.njnt) if m.jnt_type[i] != mujoco.mjtJoint.mjJNT_FREE)


def mirror_signs(m: mujoco.MjModel, names: tuple[str, ...]) -> tuple[float, ...]:
    """Compute sagittal-plane mirror signs from the MJCF joint axes at qpos0."""
    d = mujoco.MjData(m)
    mujoco.mj_kinematics(m, d)
    axis = {m.joint(i).name: d.xaxis[i].copy() for i in range(m.njnt)}
    M = np.diag([1.0, -1.0, 1.0])
    signs = []
    for n in names:
        partner = n.replace("left_", "@").replace("right_", "left_").replace("@", "right_")
        a, b = M @ axis[n], axis[partner]
        if np.allclose(b, -a, atol=1e-6):
            signs.append(1.0)
        elif np.allclose(b, a, atol=1e-6):
            signs.append(-1.0)
        else:
            raise ValueError(f"{n} / {partner}: axes {axis[n]} / {b} are not mirror images")
    return tuple(signs)


def get_spec() -> mujoco.MjSpec:
    """Load lumo_mjlab.xml and apply g1mj-style foot vs body collision settings."""
    spec = mujoco.MjSpec.from_file(MJCF_PATH)
    for geom in spec.geoms:
        if not (geom.contype or geom.conaffinity):
            continue
        geom.contype, geom.conaffinity = 1, 1
        if re.fullmatch(FOOT_GEOM_PATTERN, geom.name):
            geom.condim = 3
            geom.priority = 1
            geom.friction = [0.6, 0.005, 0.0001]
        else:
            geom.condim = 1
            geom.priority = 0
    return spec


def _actuators() -> tuple[BuiltinPositionActuatorCfg, ...]:
    acts = []
    for name in JOINT_NAMES:
        effort, arm = motor_of(name)
        acts.append(
            BuiltinPositionActuatorCfg(
                target_names_expr=(name,),
                stiffness=_kp(arm),
                damping=_kd(arm),
                effort_limit=effort,
                armature=arm,
            )
        )
    return tuple(acts)


def get_robot_cfg() -> EntityCfg:
    return EntityCfg(
        init_state=EntityCfg.InitialStateCfg(pos=INIT_POS, joint_pos=DEFAULT_JOINT_POS, joint_vel={".*": 0.0}),
        spec_fn=get_spec,
        articulation=EntityArticulationInfoCfg(actuators=_actuators(), soft_joint_pos_limit_factor=0.9),
    )


_M = _model()
JOINT_NAMES = _joint_names(_M)
for _j in range(_M.njnt):
    if _M.jnt_type[_j] == mujoco.mjtJoint.mjJNT_FREE:
        continue
    _jn = _M.joint(_j).name
    assert np.isclose(motor_of(_jn)[0], float(_M.jnt_actfrcrange[_j, 1])), (
        f"{_jn}: effort {motor_of(_jn)[0]} != MJCF {float(_M.jnt_actfrcrange[_j, 1])}"
    )

SPEC = RobotSpec(
    name="lumo",
    mjcf_path=MJCF_PATH,
    joint_names=JOINT_NAMES,
    tracked_bodies=TRACKED_BODIES,
    default_joint_pos=DEFAULT_JOINT_POS,
    action_scale={n: action_scale(n) for n in JOINT_NAMES},
    com_body="torso_link",
    com_range=((-0.025, 0.025), (-0.05, 0.05), (-0.05, 0.05)),
    robot_cfg=get_robot_cfg,
    motion_dir=MOTION_DIR,
    motion_glob="*.npz",
    load_motion=load_npz,
    mirror_sign=mirror_signs(_M, JOINT_NAMES),
)
