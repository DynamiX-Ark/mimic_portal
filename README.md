# MimicPortal

<p align="center">
  <a href="https://dynamix-ark.github.io/mimic_portal/"><img src="https://img.shields.io/badge/Project_Page-dynamix--ark.github.io%2Fmimic__portal-0039c8?style=for-the-badge&logo=googlechrome&logoColor=white" alt="MimicPortal Project Page"></a>
</p>

**MimicPortal** is DynamiX Ark's humanoid whole-body motion tracking controller codebase, built on the differentiable world model and BPTT framework introduced by **[SuperMimic](https://github.com/HybridRobotics/supermimic)** (Apache-2.0) via **[PartyMimic](https://github.com/Roboparty/PartyMimic)** (commit `0897936`, MIT License), and informed by our systematic study of **137 models** and **126 paired ablations** on the 29-DoF **Dobot Lumo** humanoid.

- **Project page (interactive study report):** [dynamix-ark.github.io/mimic_portal](https://dynamix-ark.github.io/mimic_portal/)
- **Large-scale curated dataset:** 92.12 h (11,193 clips) stratified training subset and 110 held-out test clips drawn from 154,277 raw clips across 5 motion sources.
- **Systematic module ablations:** 10 ablation categories covering execution, training budget, observations, world model, normalization, optimizers, rewards, action interfaces, reset sampling, and randomization/latency.
- **High tracking precision (`DobotMimic`):** Cuts link position RMSE by **45.5%** vs. SuperMimic and **60.5%** vs. PartyMimic on the common-pass test set.
- **Cross-paradigm comparison vs. SONIC (`Unitree G1` & `Dobot Lumo`):** Evaluates `DobotMimic` (SuperMimic-style differentiable world model + BPTT) against NVIDIA's `sonic_release` on 40 held-out LAFAN1 G1 clips, cutting mean Joint RMSE by **61.0%** (`0.1387` vs. `0.3554 rad`, lower error on **36/40** clips) with **1× RTX 5090 (1.90 h, ~$1.88 est. cloud cost)** vs. **128× NVIDIA L40 (145.02 h, ~$15,221 est. cloud cost)** normalized via RunPod on-demand rates (`>1,000×` raw efficiency class per SuperMimic; `~2,488×` fewer simulation control steps).
- **High-dynamic & push recovery (`Stable DobotMimic`):** Somersault specialist fine-tuning and disturbance-recovery evaluation against 100–1,000 N torso pushes.
- **Upstream tracking:** Synced with PartyMimic `0897936`; see [`UPSTREAM.md`](UPSTREAM.md) for how upstream changes are tracked and ported.

## Benchmark Results (Dobot Lumo)

Fixed-physics evaluation across **110 held-out test clips** (200 Hz physics, 50 Hz control, reset to reference frame 0 with action delay, domain randomization, and assist forces disabled). Error metrics are averaged over the **51-clip common-pass set** across all 137 evaluated models ([full protocol & interactive table](https://dynamix-ark.github.io/mimic_portal/#results)):

| Method | Training Time (Δ vs SuperMimic) | Pass Rate (110 clips) | Link Pos RMSE (mm) | Root Pos RMSE (mm) | Link Ori RMSE (rad) | Root Ori RMSE (rad) | Joint RMSE (rad) |
|---|---:|---:|---:|---:|---:|---:|---:|
| SuperMimic | 212.3 min (—) | 93 / 110 | 118.1 | 116.8 | 0.0853 | 0.0510 | 0.0626 |
| PartyMimic | **98.3 min (-53.7%)** | **96 / 110** | 162.8 | 162.0 | **0.0493** | **0.0221** | **0.0316** |
| **DobotMimic** | 191.8 min (-9.7%) | 95 / 110 | **64.4** | **58.9** | 0.0751 | 0.0438 | 0.0556 |

Key comparisons:
- **DobotMimic vs. SuperMimic:** Link position RMSE **-45.5%** (64.4 vs. 118.1 mm), Root position RMSE **-49.5%** (58.9 vs. 116.8 mm), training time **-9.7%** (191.8 vs. 212.3 min), and +2 passed clips (`95/110` vs. `93/110`).
- **DobotMimic vs. PartyMimic:** Link position RMSE **-60.5%** (64.4 vs. 162.8 mm) and Root position RMSE **-63.6%** (58.9 vs. 162.0 mm), while PartyMimic trains faster (`-53.7%` vs. SuperMimic) and achieves lower orientation and joint-angle RMSE.

[![Position error vs. training configurations across 137 models](https://dynamix-ark.github.io/mimic_portal/figures/error-vs-training.png)](https://dynamix-ark.github.io/mimic_portal/#results)

<sub>**Fixed evaluation pass criteria:** Every step of all $N-1$ control steps must keep pelvis height deviation $\le 0.20\text{ m}$, projected gravity $z$-component difference $\le 0.8$, finite states/actions, and per-step 29-joint RMSE $\le 0.30\text{ rad}$. All experiments were run on the same dataset under controlled conditions for reference only and do not evaluate overall framework quality outside these settings.</sub>

## Dataset & Splits

All clips are unified to the 29-DoF Dobot Lumo skeleton at 50 Hz root poses and joint trajectories ([interactive lineage & t-SNE plots](https://dynamix-ark.github.io/mimic_portal/#dataset)):

- **Raw dataset:** **154,277 clips (1,468.26 h)** across 5 sources.
- **Cleaned dataset:** **117,994 clips (969.18 h)** after trimming anomalous start prefixes, removing 2,575 scene-dependent clips, and dropping 33,708 clips containing ~30° joint jumps (without extra smoothing or retargeting).
- **Training subset:** **11,193 clips (92.12 h)** stratified (~10%) by source, motion category, and 4 duration buckets from the 111,933 training clips (919.73 h) as complete trajectories.
- **Test set:** **110 held-out clips (0.88 h)** covering flat-ground locomotion, jumping, and ground-to-stand motions.

| Source | Raw Clips | Retained | Train Subset | Test Set |
|---|---:|---:|---:|---:|
| BONES-SEED | 49,547 | 41,223 | 3,916 | 75 |
| MotionDecode | 69,407 | 67,452 | 6,396 | 15 |
| HIPHI55 | 35,018 | 9,299 | 880 | 14 |
| HIPHI51 | 228 | 5 | 0 | 1 |
| LAFAN1 | 77 | 15 | 1 | 5 |

## Key Ablation Findings & Optimization Directions

Selected findings from our 10 ablation categories ([all 126 ablations](https://dynamix-ark.github.io/mimic_portal/#supermimic) and [recommended optimization directions](https://dynamix-ark.github.io/mimic_portal/#recipe)):

| Category | Key Measured Finding |
|---|---|
| **Execution Speedup** | Batched FK and reward computation cuts runtime by **-63.7%**; capturing the full Actor update graph cuts **-38.0%** (with a `+21.4 mm` test link RMSE trade-off). |
| **Training Budget** | Halving Actor & World Model batch size (`4096 → 2048`) saves **-47.1%** time but adds `+29.2 mm` test link RMSE; optimize execution before reducing budget. |
| **Reference & Observations** | Adding future or history root orientation lowers test link RMSE by **-230.3 mm / -225.4 mm**; preserving Critic relative-position features improves tracking. |
| **World Model** | Velocity-delta integration adds `+27.0 mm` test link RMSE; restoring error scaling recovers **-20.1 mm**. |
| **Networks & Normalization** | Adding LayerNorm to Actor/Critic cuts test link RMSE by **-43.8 mm**; using GELU in the World Model and termination head cuts **-10.1 mm** (in the ref-skip config). |
| **Optimizer & LR Schedule** | Keep Actor LR scheduling for both Adam and Muon; switching Critic alone to full Adam adds `+41.6 mm` test link RMSE. |
| **Tracking Rewards** | Raising pelvis position weight (`0.5 → 1.0`) lowers Root/Link RMSE by **-21.5 mm / -19.3 mm**. |
| **Randomization & Latency** | Add domain randomization and action delay matched to deployment targets, and evaluate under corresponding perturbations. |

## High-Dynamic Flips & Push Robustness

- **Somersault Specialist Evaluation ([videos & error curves](https://dynamix-ark.github.io/mimic_portal/#flip-specialists)):** Fine-tuning 30k checkpoints for 3,000 Actor updates on 407 flip-annotated clips and evaluating on 77 flat-ground flip clips (with the strict 0.30 rad per-step joint RMSE criterion disabled):
  - **SuperMimic:** `56/77` complete flips, `72/77` full-length tracking
  - **DobotMimic:** `51/77` complete flips, `67/77` full-length tracking
  - **PartyMimic:** `50/77` complete flips, `64/77` full-length tracking
- **Disturbance & Self-Recovery — `Stable DobotMimic` ([videos](https://dynamix-ark.github.io/mimic_portal/#robustness)):** Extending `DobotMimic` with network and recovery-oriented design enables standing back up after lateral-flip instability and recovering from 0.2 s `+X` torso pushes across 100 / 400 / 700 / 1,000 N (automatically returning near the reference trajectory after a 100 N push, and recovering from falls at 700 N and 1,000 N).

## SuperMimic (`DobotMimic`) vs. SONIC

Cross-paradigm comparison between our SuperMimic-style model-based controller (**DobotMimic**, 20k checkpoint trained from scratch on 288.42 h of BONES-SEED G1 data) and NVIDIA's large-scale model-free PPO tracker (**SONIC**, `sonic_release`) under identical flat-ground simulation (5 ms physics, 50 Hz control, reset to reference frame 0, perturbations/delay/DR disabled) across **40 held-out LAFAN1 G1 clips** ([interactive charts, category breakdown & paired replays](https://dynamix-ark.github.io/mimic_portal/#sonic-comparison)):

| Method | Joint RMSE (40 LAFAN1) | Lower-Error Clips | Hardware & Wall Time | Raw Compute Budget | Est. Cloud Cost (RunPod) | Sim Control Steps | G1 Actor Params |
|---|---:|---:|---:|---:|---:|---:|---:|
| SONIC (`sonic_release`) | 0.3554 rad | 4 / 40 | 128 × NVIDIA L40 · 145.02 h | 18,563 L40 GPU·h | ~$15,221 | 522.82B | 14.42 M |
| **DobotMimic (20k)** | **0.1387 rad (-61.0%)** | **36 / 40** | **1 × RTX 5090 · 1.90 h** | **1.898 RTX 5090 GPU·h** | **~$1.88** | **210.2M** | **9.21 M** |

### Normalized Cloud Training Cost Comparison (SuperMimic, DobotMimic, SONIC)

Because `DobotMimic` and our `SuperMimic` baseline ran on `1 × NVIDIA RTX 5090` whereas `sonic_release` ran on `128 × NVIDIA L40`, raw `GPU·h` across different GPU architectures is not directly comparable. Below we normalize per-model cloud training cost using **RunPod public on-demand hourly rates** (`2026-12`, [runpod.io/pricing](https://www.runpod.io/pricing): `NVIDIA L40: $0.82/GPU·h`, `NVIDIA RTX 5090: $0.99/GPU·h`):

| Model & Benchmark Scope | Hardware | Wall Time | Raw GPU·h | Reference Rate (RunPod On-Demand) | Est. Training Cost / Model (USD) |
|---|---|---:|---:|---:|---:|
| **DobotMimic** (Unitree G1, 20k) | 1 × NVIDIA RTX 5090 | 1.90 h | 1.898 (`5090`) | $0.99 / h | **$1.88** |
| **DobotMimic** (Dobot Lumo, 30k) | 1 × NVIDIA RTX 5090 | 3.20 h | 3.196 (`5090`) | $0.99 / h | **$3.16** *(−9.7% vs. SuperMimic on identical 5090)* |
| **SuperMimic** (Dobot Lumo, 30k) | 1 × NVIDIA RTX 5090 | 3.54 h | 3.538 (`5090`) | $0.99 / h | **$3.50** |
| **SONIC** (`sonic_release`, Unitree G1) | 128 × NVIDIA L40 | 145.02 h | 18,563 (`L40`) | $0.82 / h | **$15,221** |

- **Hardware & efficiency framing:** Raw `GPU·h` across `NVIDIA L40` and `RTX 5090` is not directly comparable (raw cross-GPU percentage/ratio reductions are omitted). Following the original [SuperMimic](https://arxiv.org/abs/2610.28480) paper (`arXiv:2610.28480`), differentiable world-model + BPTT delivers **`>1,000×`** (`~1,000×`) raw architectural efficiency over cluster-scale model-free PPO, alongside **`~2,488×`** fewer hardware-independent simulation control steps on G1 (`210.2M` vs. `522.82B`).
- **Category & checkpoint convergence:** `DobotMimic` lowers mean Joint RMSE in all 6 motion groups (including `-84.4%` on running/sprinting and `-59.8%` on fall-and-get-up), and already outperforms `sonic_release` by the `1k` checkpoint (`0.2498 rad` at `0.154 RTX 5090 GPU·h`, `~$0.15` est. cloud cost).
- **Dobot Lumo paired replays & scope note:** Four synchronized Lumo rollouts (`spin-jump`, `clap`, `pick`, `dance`) demonstrate consistent Root and Joint RMSE reductions (`0.081 → 0.043`, `0.130 → 0.026`, `0.079 → 0.020`, `0.129 → 0.048 rad`). Note that USD amounts are RunPod-normalized estimates rather than billed spend, and training corpora/schedules differ across G1 20k (`288.42 h` BONES-SEED), Lumo 30k (`92.12 h` subset), and SONIC; results are provided as a controlled-sim reference.

## Quick Start (Codebase)

Linux x86_64, an NVIDIA GPU with a CUDA 12.8 driver, and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/DynamiX-Ark/mimic_portal.git && cd mimic_portal
uv sync                    # mjlab, MuJoCo Warp, torch 2.9.0 (CUDA 12.8)
tools/download_data.sh     # G1 description + 40 LAFAN1 G1 clips, RP1 meshes + MJCF, Lumo meshes + MJCF
```

Train, evaluate, or export to ONNX using the `mimicportal` package:

```bash
bash scripts/train.sh logs/g1_s0 --robot g1mj --motion_dir data/motions/g1_mix --seed 0
uv run python -m mimicportal.train -h   # supports --robot g1mj, rp1, g1, lumo
SIM2REAL=<patched sim2real checkout> bash scripts/eval.sh checkpoints/g1_mlp.pt eval/g1_mlp g1
mkdir -p deploy && uv run python tools/export_deploy_onnx.py checkpoints/g1_mlp.pt deploy/g1_mlp.onnx
```

Shipped upstream baseline checkpoints from PartyMimic (`0897936`):

| File | Robot / Variant | Notes |
|---|---|---|
| [`checkpoints/g1_mlp.pt`](checkpoints/g1_mlp.pt) | Unitree G1 (`--robot g1mj`) | Policy, world model, critic (12k iterations) |
| [`checkpoints/rp1_mlp.pt`](checkpoints/rp1_mlp.pt) | RoboParty RP1 (`--robot rp1`) | Policy, world model, critic (12k iterations) |
| [`checkpoints/rp1_dh116s_g3.onnx`](checkpoints/rp1_dh116s_g3.onnx) + [`.yaml`](checkpoints/rp1_dh116s_g3.yaml) + [`.pt`](checkpoints/rp1_dh116s_g3.pt) | RP1 + DH116S hands | Deploy ONNX/YAML + checkpoint (`sparse5` grasping) |

See [`UPSTREAM.md`](UPSTREAM.md) for syncing with the local `partymimic` remote.

## Citation

If you build on this codebase or recipe, please cite **[SuperMimic](https://github.com/HybridRobotics/supermimic)** (the original work introducing the differentiable world model and BPTT framework), **[PartyMimic](https://github.com/Roboparty/PartyMimic)**, and the methods/datasets you rely on:

```bibtex
@inproceedings{liao2026supermimic,
  title     = {{SuperMimic}: Scaling Humanoid Whole-Body Control with One Differentiable World Model},
  author    = {Liao, Qiayuan and Shao, Yiyang and Long, Junfeng and Zakka, Kevin and Horowitz, Roberto and Abbeel, Pieter and Sreenath, Koushil},
  booktitle = {Conference on Robot Learning (CoRL)},
  year      = {2026},
  url       = {https://arxiv.org/abs/2610.28480}
}

@software{partymimic2026,
  title        = {PartyMimic: general humanoid motion tracking in minutes on one GPU},
  author       = {jaggerShen and PartyMimic contributors},
  year         = {2026},
  url          = {https://github.com/Roboparty/PartyMimic},
  license      = {MIT}
}
```

## Attribution and License

The differentiable world model and BPTT training framework originate from **[SuperMimic](https://github.com/HybridRobotics/supermimic)** (Liao et al., *SuperMimic: Scaling Humanoid Whole-Body Control with One Differentiable World Model*, arXiv:2610.28480, Apache-2.0 License). MimicPortal is built directly on **[PartyMimic](https://github.com/Roboparty/PartyMimic)** (commit `0897936`, MIT License), which is derived from [BlinkMimic](https://github.com/fuyichen0725/blinkmimic), building on
[supermimic_vibed](https://github.com/zita-ch/supermimic_vibed) and
[InstantTrack](https://github.com/Huy-Quang-Dao/instantTrack). All three MIT-licensed ancestors and the SuperMimic Apache-2.0 notice are included in
[LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Methods: SuperMimic (Liao et al., arXiv:2610.28480, 2026), SONIC (arXiv:2511.07820), SHAC (Xu et al., 2022), BeyondMimic (Liao et al., 2025)
and Muon (Jordan et al., 2024).
Simulation: [mjlab](https://github.com/mujocolab/mjlab) and [MuJoCo Warp](https://github.com/google-deepmind/mujoco_warp).
Retargeting: [human-humanoid-tools](https://github.com/Roboparty/human-humanoid-tools) (Apache-2.0).
Robots: Unitree G1 ([unitree_mujoco](https://github.com/unitreerobotics/unitree_mujoco), BSD-3-Clause), RoboParty RP1
([rp1_description](https://github.com/Roboparty/rp1_description)), and Dobot Lumo
([menagerie_lite](https://github.com/DynamiX-Ark/menagerie_lite), Apache-2.0).

Code: MIT ([LICENSE](LICENSE)), with Apache-2.0 notices for SuperMimic included in [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Checkpoints, videos, and built motion libraries derived from third-party motion datasets follow their respective dataset licenses (LAFAN1: CC BY-NC-ND 4.0; BONES-SEED: its own license; KungfuAthlete and XtremeMotion: Apache-2.0; MotionDecode: non-commercial terms) and are not covered by the MIT License. The kneeling and crawling clips in [`assets/motions/kneel_crawl`](assets/motions/kneel_crawl) are from PartyMimic under the MIT License; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
