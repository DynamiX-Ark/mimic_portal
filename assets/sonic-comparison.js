"use strict";

(() => {
  const data = window.SONIC_COMPARISON;
  if (!data) return;

  const { records, clips, dobotmimic, sonic, replays, pricing, cost_models: costModels = [] } = data;
  const baseline = records[0];
  const checkpoints = records.slice(1);
  const selected = checkpoints[checkpoints.length - 1];

  const SVG_NS = "http://www.w3.org/2000/svg";
  const I18N = {
    lang: () => (window.MP_I18N ? window.MP_I18N.lang() : "zh"),
    pick: (zh, en) => (window.MP_I18N ? window.MP_I18N.pick(zh, en) : zh),
    bi: (zh, en) => {
      if (window.MP_I18N) return window.MP_I18N.bi(zh, en);
      const s = document.createElement("span");
      s.textContent = zh;
      return s;
    },
  };

  const GROUP_EN = {
    "行走": "Walking",
    "跑步 / 冲刺": "Running / Sprinting",
    "舞蹈": "Dancing",
    "武术 / 运动": "Martial Arts / Sports",
    "倒地与起身": "Fall & Get-Up",
    "跳跃": "Jumping",
  };
  const GROUP_ORDER = ["行走", "跑步 / 冲刺", "舞蹈", "武术 / 运动", "倒地与起身", "跳跃"];

  const REPLAY_EN = {
    "spin-jump": "Spin Jump",
    "clap": "Two-Hand Clap",
    "pick": "Side Two-Hand Pick",
    "dance": "Macarena Dance",
  };

  const byId = (id) => document.getElementById(id);
  const jointRmse = (record) => record.full_joint_rmse_rad;
  const sonicError = (clip) => clip.sonic_joint_rmse_rad;
  const dobotError = (clip) => clip.dobot_joint_rmse_rad;
  const errorDelta = (clip) => dobotError(clip) - sonicError(clip);
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const groupEn = (clipGroup, sampleClip) => sampleClip?.group_en || GROUP_EN[clipGroup] || clipGroup;
  const replayEn = (replay) => replay.title_en || REPLAY_EN[replay.id] || replay.title;

  const fmt = (number, places = 1) =>
    number.toLocaleString("en-US", {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    });
  const fmtUsd = (amount, places = amount >= 1000 ? 0 : 2) => "$" + fmt(amount, places);
  const shortGpu = (model) => (/5090/.test(model) ? "5090" : /L40/i.test(model) ? "L40" : model);
  const barGpuTag = (model) => (/5090/.test(model) ? "RTX 5090" : /L40/i.test(model) ? "L40" : model);
  const trainingHours = (seconds) => fmt(seconds / 3600, 2);
  const pct = (value, places = 1) => fmt(value * 100, places) + "%";
  const signedPct = (pctVal) => {
    if (!Number.isFinite(pctVal) || Math.abs(pctVal) < 0.05) return "0.0%";
    return (pctVal > 0 ? "+" : "−") + fmt(Math.abs(pctVal), 1) + "%";
  };
  const statTone = (advantage) => (advantage > 0 ? "stat-good" : advantage < 0 ? "stat-bad" : "");

  function svgEl(tag, attrs = {}, text) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function makeCell(content, { className = "", sortValue, isHeader = false } = {}) {
    const cell = document.createElement(isHeader ? "th" : "td");
    if (isHeader) cell.scope = "row";
    if (className) cell.className = className;
    if (sortValue !== undefined) cell.dataset.sortValue = String(sortValue);
    if (content instanceof Node) cell.append(content);
    else cell.textContent = String(content);
    return cell;
  }

  function deltaSpan(relRatio, decimals = 1) {
    const pctVal = relRatio * 100;
    const abs = Math.abs(pctVal);
    const span = document.createElement("span");
    const tone = statTone(-pctVal);
    if (tone) span.className = tone;
    if (abs < 0.005) {
      span.textContent = "0.0%";
    } else {
      const sign = pctVal > 0 ? "+" : "−";
      span.textContent = `${sign}${fmt(abs, decimals)}%`;
    }
    return span;
  }

  // Computed headline values
  const dobotGpuModel = dobotmimic.gpu_model || "NVIDIA RTX 5090";
  const sonicGpuModel = sonic.gpu_model || "NVIDIA L40";
  const dobotRate = dobotmimic.hourly_rate_usd ?? pricing?.rates_usd_per_gpu_h?.[dobotGpuModel] ?? 0.99;
  const sonicRate = sonic.hourly_rate_usd ?? pricing?.rates_usd_per_gpu_h?.[sonicGpuModel] ?? 0.82;
  const dobotHours = selected.wall / 3600;
  const sonicHours = sonic.timed_seconds / 3600;
  const sonicGpuHours = sonicHours * sonic.gpus;
  const dobotCostUsd = dobotHours * dobotRate;
  const sonicCostUsd = sonicGpuHours * sonicRate;

  // 1. Summary row hooks ([data-sonic-stat="joint"] and [data-sonic-stat="cost"])
  const jointRatio = 100 * (1 - jointRmse(selected) / jointRmse(baseline));

  const summaryValues = {
    joint: {
      zh: jointRatio === 0 ? "持平" : `${jointRatio > 0 ? "低" : "高"} ${fmt(Math.abs(jointRatio), 1)}%`,
      en: jointRatio === 0 ? "tied" : `${jointRatio > 0 ? "lower" : "higher"} by ${fmt(Math.abs(jointRatio), 1)}%`,
      advantage: jointRatio,
    },
    cost: {
      zh: `~${fmtUsd(dobotCostUsd)} vs. ~${fmtUsd(sonicCostUsd)}（>1,000×）`,
      en: `~${fmtUsd(dobotCostUsd)} vs. ~${fmtUsd(sonicCostUsd)} (>1,000×)`,
      advantage: sonicCostUsd - dobotCostUsd,
    },
  };

  for (const el of document.querySelectorAll("[data-sonic-stat]")) {
    const entry = summaryValues[el.dataset.sonicStat];
    if (!entry) continue;
    el.replaceChildren(I18N.bi(entry.zh, entry.en));
    const tone = statTone(entry.advantage);
    if (tone) el.classList.add(tone);
  }

  // 2. Card 1 (#sonic-accuracy): delta figure, grouped clip table, interactive scatter
  const categoryStats = [];
  const allSMean = mean(clips.map(sonicError));
  const allDMean = mean(clips.map(dobotError));
  const allRelPct = ((allDMean - allSMean) / allSMean) * 100;

  for (const group of GROUP_ORDER) {
    const samples = clips.filter((c) => c.group === group);
    if (!samples.length) continue;
    const sMean = mean(samples.map(sonicError));
    const dMean = mean(samples.map(dobotError));
    const relPct = ((dMean - sMean) / sMean) * 100;
    categoryStats.push({
      group,
      en: groupEn(group, samples[0]),
      samples,
      sMean,
      dMean,
      relPct,
    });
  }

  if (typeof window.renderDeltaFigure === "function") {
    window.renderDeltaFigure("#sonic-accuracy-figure", {
      ariaLabel: "40 条 LAFAN1 轨迹按动作类别的 Joint RMSE 相对变化（DobotMimic 相对于 SONIC）",
      ariaLabel_en: "Joint RMSE relative change across 40 LAFAN1 clips by motion category (DobotMimic vs. SONIC)",
      metrics: [
        {
          key: "joint_rmse",
          label: { zh: "Joint RMSE", en: "Joint RMSE" },
          pattern: "solid",
        },
      ],
      groups: [
        {
          label: { zh: `全部轨迹 (${clips.length})`, en: `All clips (${clips.length})` },
          bars: [{ metric: "joint_rmse", value: allRelPct }],
        },
        ...categoryStats.map((cat) => ({
          label: { zh: `${cat.group} (${cat.samples.length})`, en: `${cat.en} (${cat.samples.length})` },
          bars: [{ metric: "joint_rmse", value: cat.relPct }],
        })),
      ],
    });
  }

  const accuracyBody = byId("sonic-accuracy-table")?.tBodies[0];
  if (accuracyBody) {
    const frag = document.createDocumentFragment();
    for (const cat of categoryStats) {
      const subRow = document.createElement("tr");
      subRow.className = "ablation-subgroup";
      const subTh = document.createElement("th");
      subTh.colSpan = 4;
      const deltaStr = signedPct(cat.relPct);
      subTh.append(
        I18N.bi(
          `${cat.group} · ${cat.samples.length} 条（均值 ${fmt(cat.sMean, 4)} → ${fmt(cat.dMean, 4)} rad，${deltaStr}）`,
          `${cat.en} · ${cat.samples.length} clips (mean ${fmt(cat.sMean, 4)} → ${fmt(cat.dMean, 4)} rad, ${deltaStr})`
        )
      );
      subRow.append(subTh);
      frag.append(subRow);

      const sortedClips = cat.samples
        .slice()
        .sort((a, b) => errorDelta(a) / sonicError(a) - errorDelta(b) / sonicError(b));

      for (const clip of sortedClips) {
        const sVal = sonicError(clip);
        const dVal = dobotError(clip);
        const rel = (dVal - sVal) / sVal;

        const row = document.createElement("tr");
        const clipCell = document.createElement("td");
        clipCell.dataset.sortValue = clip.clip;
        const code = document.createElement("code");
        code.textContent = clip.clip;
        const dur = document.createElement("small");
        dur.textContent = `${fmt(clip.seconds, 1)} s`;
        clipCell.append(code, dur);

        row.append(
          clipCell,
          makeCell(fmt(sVal, 4), { className: "n sonic-col", sortValue: sVal }),
          makeCell(fmt(dVal, 4), { className: "n dobot-col", sortValue: dVal }),
          makeCell(deltaSpan(rel, 1), { className: "n", sortValue: rel * 100 })
        );
        frag.append(row);
      }
    }
    accuracyBody.replaceChildren(frag);
  }

  // Interactive Scatter in #sonic-clip-chart
  let selectedGroup = "";
  function positionTooltip(wrap, tip, clientX, clientY) {
    const rect = wrap.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const flipX = x > rect.width * 0.62;
    tip.style.left = flipX ? `${Math.max(8, x - 12)}px` : `${Math.min(rect.width - 8, x + 12)}px`;
    tip.style.top = `${Math.max(8, y - 12)}px`;
    tip.style.transform = flipX ? "translate(-100%, -100%)" : "translate(0, -100%)";
  }

  function renderClipChart() {
    const host = byId("sonic-clip-chart");
    if (!host) return;

    const lang = I18N.lang();
    const shown = selectedGroup ? clips.filter((c) => c.group === selectedGroup) : clips;
    const betterInGroup = shown.filter((c) => errorDelta(c) < 0).length;
    const activeCat = categoryStats.find((c) => c.group === selectedGroup);

    const box = document.createElement("div");
    box.className = "sonic-chart-box";

    const head = document.createElement("div");
    head.className = "sonic-chart-head";

    const title = document.createElement("h5");
    title.className = "sonic-chart-title";
    title.append(I18N.bi("逐轨迹 Joint RMSE 散点对照", "Per-Clip Joint RMSE Scatter"));

    const select = document.createElement("select");
    select.className = "sonic-chart-select";
    select.setAttribute(
      "aria-label",
      I18N.pick("按动作类型筛选散点图", "Filter scatter plot by motion category")
    );
    select.add(new Option(I18N.pick("全部动作 (40)", "All motions (40)"), ""));
    for (const cat of categoryStats) {
      const optLabel =
        lang === "en"
          ? `${cat.en} (${cat.samples.length})`
          : `${cat.group} (${cat.samples.length})`;
      select.add(new Option(optLabel, cat.group));
    }
    select.value = selectedGroup;
    select.addEventListener("change", () => {
      selectedGroup = select.value;
      renderClipChart();
    });

    head.append(title, select);

    const legend = document.createElement("div");
    legend.className = "sonic-chart-legend";
    legend.innerHTML = "";
    const leg1 = document.createElement("span");
    const dot1 = document.createElement("i");
    dot1.className = "sonic-legend-dot";
    leg1.append(dot1, I18N.bi("DobotMimic 误差更低（对角线下方）", "DobotMimic lower (below diagonal)"));

    const leg2 = document.createElement("span");
    const dot2 = document.createElement("i");
    dot2.className = "sonic-legend-diamond";
    leg2.append(dot2, I18N.bi("SONIC 误差更低（对角线上方）", "SONIC lower (above diagonal)"));
    legend.append(leg1, leg2);

    const W = 500;
    const H = 410;
    const pad = { l: 58, r: 22, t: 16, b: 48 };
    const size = Math.min(W - pad.l - pad.r, H - pad.t - pad.b);
    const x0 = pad.l + (W - pad.l - pad.r - size) / 2;
    const y0 = pad.t;
    const maxVal = Math.max(...shown.map(sonicError), ...shown.map(dobotError)) * 1.1;
    const niceStep = maxVal > 0.6 ? 0.2 : maxVal > 0.3 ? 0.1 : 0.05;
    const domainMax = Math.ceil(maxVal / niceStep) * niceStep;
    const sx = (v) => x0 + (v / domainMax) * size;
    const sy = (v) => y0 + size - (v / domainMax) * size;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "sonic-svg",
      role: "img",
      "aria-label": I18N.pick(
        "两模型在同一轨迹上的 Joint RMSE 散点对照图",
        "Scatter comparison of per-clip Joint RMSE between SONIC and DobotMimic"
      ),
    });

    svg.append(
      svgEl("polygon", {
        points: `${sx(0)},${sy(0)} ${sx(domainMax)},${sy(0)} ${sx(domainMax)},${sy(domainMax)}`,
        fill: "#f1f6ff",
      })
    );

    for (let t = 0; t <= domainMax + 1e-9; t += niceStep) {
      const gx = sx(t);
      const gy = sy(t);
      svg.append(svgEl("line", { x1: gx, y1: y0, x2: gx, y2: y0 + size, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(svgEl("line", { x1: x0, y1: gy, x2: x0 + size, y2: gy, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(
        svgEl(
          "text",
          { x: gx, y: y0 + size + 16, "text-anchor": "middle", class: "sonic-axis-tick" },
          t.toFixed(niceStep < 0.1 ? 2 : 1)
        )
      );
      svg.append(
        svgEl(
          "text",
          { x: x0 - 8, y: gy + 4, "text-anchor": "end", class: "sonic-axis-tick" },
          t.toFixed(niceStep < 0.1 ? 2 : 1)
        )
      );
    }

    svg.append(svgEl("rect", { x: x0, y: y0, width: size, height: size, fill: "none", stroke: "#cbd7e8", "stroke-width": 1 }));
    svg.append(
      svgEl("line", {
        x1: sx(0),
        y1: sy(0),
        x2: sx(domainMax),
        y2: sy(domainMax),
        stroke: "#8597b0",
        "stroke-width": 1.4,
        "stroke-dasharray": "5 4",
      })
    );

    svg.append(
      svgEl(
        "text",
        { x: x0 + size / 2, y: y0 + size + 38, "text-anchor": "middle", class: "sonic-axis-label" },
        I18N.pick("SONIC Joint RMSE（rad）", "SONIC Joint RMSE (rad)")
      )
    );
    svg.append(
      svgEl(
        "text",
        {
          x: x0 - 42,
          y: y0 + size / 2,
          "text-anchor": "middle",
          transform: `rotate(-90 ${x0 - 42} ${y0 + size / 2})`,
          class: "sonic-axis-label",
        },
        I18N.pick("DobotMimic Joint RMSE（rad）", "DobotMimic Joint RMSE (rad)")
      )
    );
    svg.append(
      svgEl(
        "text",
        { x: x0 + size - 10, y: y0 + size - 12, "text-anchor": "end", class: "sonic-region-label" },
        I18N.pick("DobotMimic 误差更低区", "DobotMimic lower error")
      )
    );

    const wrap = document.createElement("div");
    wrap.className = "sonic-svg-wrap";
    const tip = document.createElement("div");
    tip.className = "sonic-tooltip";
    tip.hidden = true;

    const showTip = (clip, clientX, clientY) => {
      const delta = errorDelta(clip);
      const rel = delta / sonicError(clip);
      const catName = lang === "en" ? groupEn(clip.group, clip) : clip.group;
      const cls = delta < 0 ? "stat-good" : "stat-bad";
      const verb = delta < 0 ? I18N.pick("降低", "lower by") : I18N.pick("升高", "higher by");
      tip.innerHTML = `
        <strong>${clip.clip}</strong>
        <span>${catName} · ${fmt(clip.seconds, 1)} s</span>
        <span>SONIC: ${fmt(sonicError(clip), 4)} rad</span>
        <span>DobotMimic: ${fmt(dobotError(clip), 4)} rad</span>
        <span class="${cls}">${verb} ${fmt(Math.abs(delta), 4)} rad (${fmt(Math.abs(rel) * 100, 1)}%)</span>
      `;
      tip.hidden = false;
      positionTooltip(wrap, tip, clientX, clientY);
    };
    const hideTip = () => {
      tip.hidden = true;
    };

    for (const clip of shown) {
      const cx = sx(sonicError(clip));
      const cy = sy(dobotError(clip));
      const isBetter = errorDelta(clip) < 0;
      const catName = lang === "en" ? groupEn(clip.group, clip) : clip.group;
      const ariaLabel = `${clip.clip} (${catName}), SONIC ${fmt(sonicError(clip), 4)}, DobotMimic ${fmt(dobotError(clip), 4)}`;

      const point = isBetter
        ? svgEl("circle", {
            cx,
            cy,
            r: 5.5,
            fill: "#0039c8",
            "fill-opacity": 0.88,
            stroke: "#ffffff",
            "stroke-width": 1.2,
            class: "sonic-pt",
            tabindex: "0",
            "aria-label": ariaLabel,
          })
        : svgEl("polygon", {
            points: `${cx},${cy - 6.5} ${cx + 6.5},${cy} ${cx},${cy + 6.5} ${cx - 6.5},${cy}`,
            fill: "#946127",
            "fill-opacity": 0.94,
            stroke: "#ffffff",
            "stroke-width": 1.2,
            class: "sonic-pt",
            tabindex: "0",
            "aria-label": ariaLabel,
          });

      point.addEventListener("mouseenter", (e) => showTip(clip, e.clientX, e.clientY));
      point.addEventListener("mousemove", (e) => showTip(clip, e.clientX, e.clientY));
      point.addEventListener("mouseleave", hideTip);
      point.addEventListener("focus", () => {
        const r = point.getBoundingClientRect();
        showTip(clip, r.left + r.width / 2, r.top);
      });
      point.addEventListener("blur", hideTip);
      svg.append(point);
    }

    const status = document.createElement("p");
    status.className = "sonic-chart-status";
    status.setAttribute("role", "status");
    const zhGroup = activeCat ? activeCat.group : "全部动作";
    const enGroup = activeCat ? activeCat.en : "All motions";
    status.append(
      I18N.bi(
        `${zhGroup} · ${shown.length} 条轨迹：DobotMimic 误差更低 ${betterInGroup} 条，SONIC 误差更低 ${shown.length - betterInGroup} 条。`,
        `${enGroup} · ${shown.length} clips: DobotMimic lower on ${betterInGroup}, SONIC lower on ${shown.length - betterInGroup}.`
      )
    );

    wrap.append(svg, tip);
    box.append(head, legend, wrap, status);
    host.replaceChildren(box);
  }

  // 3. Card 2 (#sonic-replays): delta figure + 7-col table
  if (replays?.length) {
    if (typeof window.renderDeltaFigure === "function") {
      window.renderDeltaFigure("#sonic-replays-figure", {
        ariaLabel: "4 段 Dobot Lumo 配对回放的 Root 位置与 Joint RMSE 相对变化",
        ariaLabel_en: "Root position and Joint RMSE relative change across 4 Dobot Lumo paired replays",
        metrics: [
          {
            key: "root_pos",
            label: { zh: "Root 位置 RMSE", en: "Root Position RMSE" },
            pattern: "stripe-fwd",
          },
          {
            key: "joint_rmse",
            label: { zh: "Joint RMSE", en: "Joint RMSE" },
            pattern: "solid",
          },
        ],
        groups: replays.map((r) => ({
          label: { zh: r.title, en: replayEn(r) },
          bars: [
            { metric: "root_pos", value: ((r.dobot_root_rmse_m - r.sonic_root_rmse_m) / r.sonic_root_rmse_m) * 100 },
            { metric: "joint_rmse", value: ((r.dobot_joint_rmse_rad - r.sonic_joint_rmse_rad) / r.sonic_joint_rmse_rad) * 100 },
          ],
        })),
      });
    }

    const replayBody = byId("sonic-replays-table")?.tBodies[0];
    if (replayBody) {
      const frag = document.createDocumentFragment();
      for (const r of replays) {
        const rootRel = (r.dobot_root_rmse_m - r.sonic_root_rmse_m) / r.sonic_root_rmse_m;
        const jointRel = (r.dobot_joint_rmse_rad - r.sonic_joint_rmse_rad) / r.sonic_joint_rmse_rad;
        const row = document.createElement("tr");
        row.append(
          makeCell(I18N.bi(r.title, replayEn(r)), { isHeader: true }),
          makeCell(r.sonic_root_rmse_m.toFixed(3), { className: "n sonic-col", sortValue: r.sonic_root_rmse_m }),
          makeCell(r.dobot_root_rmse_m.toFixed(3), { className: "n dobot-col", sortValue: r.dobot_root_rmse_m }),
          makeCell(deltaSpan(rootRel, 1), { className: "n", sortValue: rootRel * 100 }),
          makeCell(r.sonic_joint_rmse_rad.toFixed(3), { className: "n sonic-col", sortValue: r.sonic_joint_rmse_rad }),
          makeCell(r.dobot_joint_rmse_rad.toFixed(3), { className: "n dobot-col", sortValue: r.dobot_joint_rmse_rad }),
          makeCell(deltaSpan(jointRel, 1), { className: "n", sortValue: jointRel * 100 })
        );
        frag.append(row);
      }
      replayBody.replaceChildren(frag);
    }
  }

  // 4. Card 3 (#sonic-budget): normalized cost bar chart + cost table + resources + milestones + convergence chart
  const COST_TONE_COLORS = {
    dobot_g1: "#0039c8",
    dobot_lumo: "#2864b4",
    super_lumo: "#c62828",
    sonic_g1: "#946127",
  };
  const fallbackToneColor = (tone) => (tone === "super" ? "#c62828" : tone === "sonic" ? "#946127" : "#0039c8");

  function renderCostComparisonChart() {
    const host = byId("sonic-budget-figure");
    if (!host || !costModels.length) return;

    const lang = I18N.lang();
    const box = document.createElement("div");
    box.className = "sonic-chart-box sonic-cost-box";

    const head = document.createElement("div");
    head.className = "sonic-chart-head";

    const title = document.createElement("h5");
    title.className = "sonic-chart-title";
    title.append(
      I18N.bi(
        "单模型预估云端训练成本对比（USD，对数坐标）",
        "Normalized Cloud Training Cost per Model (USD, log scale)"
      )
    );
    head.append(title);

    const legend = document.createElement("div");
    legend.className = "sonic-chart-legend";
    const rateNote = document.createElement("span");
    const rateText =
      lang === "en"
        ? `${pricing?.provider || "RunPod"} ${pricing?.tier || "On-Demand"} (${pricing?.date || "2026-12"}): RTX 5090 ${fmtUsd(dobotRate, 2)}/GPU·h · L40 ${fmtUsd(sonicRate, 2)}/GPU·h`
        : `${pricing?.provider || "RunPod"} 按需单价（${pricing?.date || "2026-12"}）：RTX 5090 ${fmtUsd(dobotRate, 2)}/GPU·h · L40 ${fmtUsd(sonicRate, 2)}/GPU·h`;
    rateNote.textContent = rateText;

    const swDobot = document.createElement("span");
    const dotDobot = document.createElement("i");
    dotDobot.className = "sonic-cost-swatch";
    dotDobot.style.background = "#0039c8";
    swDobot.append(dotDobot, I18N.bi("DobotMimic（5090）", "DobotMimic (5090)"));

    const swSuper = document.createElement("span");
    const dotSuper = document.createElement("i");
    dotSuper.className = "sonic-cost-swatch";
    dotSuper.style.background = "#c62828";
    swSuper.append(dotSuper, I18N.bi("SuperMimic（5090）", "SuperMimic (5090)"));

    const swSonic = document.createElement("span");
    const dotSonic = document.createElement("i");
    dotSonic.className = "sonic-cost-swatch";
    dotSonic.style.background = "#946127";
    swSonic.append(dotSonic, I18N.bi("SONIC（L40）", "SONIC (L40)"));

    legend.append(swDobot, swSuper, swSonic, rateNote);

    const W = 740;
    const pad = { l: 204, r: 162, t: 18, b: 42 };
    const rowH = 44;
    const pw = W - pad.l - pad.r;
    const ph = rowH * costModels.length;
    const H = pad.t + ph + pad.b;

    const minX = 1;
    const maxX = 100000;
    const logMin = Math.log10(minX);
    const logMax = Math.log10(maxX);
    const sx = (v) => pad.l + ((Math.log10(Math.max(minX, v)) - logMin) / (logMax - logMin)) * pw;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "sonic-cost-svg",
      role: "img",
      "aria-label": I18N.pick(
        "按 RunPod 单价归一化的各模型预估云端训练成本对数条形图（USD）",
        "Log-scale horizontal bar chart comparing RunPod-normalized cloud training cost per model in USD"
      ),
    });

    const ticks = [1, 10, 100, 1000, 10000, 100000];
    for (const t of ticks) {
      const gx = sx(t);
      svg.append(
        svgEl("line", {
          x1: gx,
          y1: pad.t,
          x2: gx,
          y2: pad.t + ph,
          stroke: t === minX ? "#cbd7e8" : "#e2eaf4",
          "stroke-width": t === minX ? 1.4 : 1,
        })
      );
      svg.append(
        svgEl(
          "text",
          { x: gx, y: pad.t + ph + 16, "text-anchor": "middle", class: "sonic-axis-tick" },
          `$${t.toLocaleString("en-US")}`
        )
      );
    }

    svg.append(
      svgEl(
        "text",
        { x: pad.l + pw / 2, y: pad.t + ph + 35, "text-anchor": "middle", class: "sonic-axis-label" },
        I18N.pick("预估云端训练成本（USD，对数坐标）", "Est. cloud training cost (USD, log scale)")
      )
    );

    costModels.forEach((m, idx) => {
      const cy = pad.t + idx * rowH + rowH / 2;
      const wallH = m.wall_seconds / 3600;
      const rawGpuH = wallH * m.gpus;
      const costUsd = rawGpuH * m.hourly_rate_usd;
      const barW = Math.max(4, sx(costUsd) - pad.l);
      const barH = 22;
      const barY = cy - barH / 2;
      const color = COST_TONE_COLORS[m.id] || fallbackToneColor(m.tone);
      const modelLabel = lang === "en" ? m.model_en : m.model_zh;
      const scopeLabel = lang === "en" ? m.scope_en : m.scope_zh;
      const gpuTag = barGpuTag(m.gpu_model);

      svg.append(
        svgEl("text", { x: pad.l - 12, y: cy - 2, "text-anchor": "end", class: "sonic-cost-label" }, modelLabel)
      );
      svg.append(
        svgEl("text", { x: pad.l - 12, y: cy + 13, "text-anchor": "end", class: "sonic-cost-sub" }, scopeLabel)
      );

      const barGroup = svgEl("g", { class: "sonic-cost-bar" });
      barGroup.append(
        svgEl(
          "title",
          {},
          `${modelLabel} (${scopeLabel}): ${m.gpus}× ${m.gpu_model}, ${fmt(wallH, 2)} h wall, ${fmt(rawGpuH, m.gpus > 1 ? 0 : 3)} GPU·h × ${fmtUsd(m.hourly_rate_usd, 2)}/h = ${fmtUsd(costUsd)}`
        )
      );
      barGroup.append(
        svgEl("rect", {
          x: pad.l,
          y: barY,
          width: barW,
          height: barH,
          rx: 4,
          fill: color,
        })
      );
      svg.append(barGroup);

      svg.append(
        svgEl(
          "text",
          {
            x: pad.l + barW + 8,
            y: cy + 4,
            "text-anchor": "start",
            fill: color,
            class: "sonic-cost-val",
          },
          `${fmtUsd(costUsd)} · ${m.gpus}× ${gpuTag}`
        )
      );
    });

    const dobotLumo = costModels.find((m) => m.id === "dobot_lumo");
    const superLumo = costModels.find((m) => m.id === "super_lumo");
    const status = document.createElement("p");
    status.className = "sonic-chart-status";
    if (dobotLumo && superLumo) {
      const dCost = (dobotLumo.wall_seconds / 3600) * dobotLumo.gpus * dobotLumo.hourly_rate_usd;
      const sCost = (superLumo.wall_seconds / 3600) * superLumo.gpus * superLumo.hourly_rate_usd;
      const pctSavings = Math.abs(((dCost - sCost) / sCost) * 100);
      status.append(
        I18N.bi(
          `同款 RTX 5090 硬件上，DobotMimic（Lumo 30k，${fmtUsd(dCost)}）较 SuperMimic（${fmtUsd(sCost)}）成本低 ${fmt(pctSavings, 1)}%；G1 20k 仅约 ${fmtUsd(dobotCostUsd)}（对比 128× L40 SONIC 约 ${fmtUsd(sonicCostUsd)}）。`,
          `On identical RTX 5090 hardware, DobotMimic (Lumo 30k, ${fmtUsd(dCost)}) cuts cost by ${fmt(pctSavings, 1)}% vs. SuperMimic (${fmtUsd(sCost)}); G1 20k costs ~${fmtUsd(dobotCostUsd)} vs. ~${fmtUsd(sonicCostUsd)} for 128× L40 SONIC.`
        )
      );
    }

    box.append(head, legend, svg, status);
    host.replaceChildren(box);
  }

  renderCostComparisonChart();

  const costTableBody = byId("sonic-cost-table")?.tBodies[0];
  if (costTableBody && costModels.length) {
    const toneClassMap = { dobot: "dobot-col", super: "super-col", sonic: "sonic-col" };
    const frag = document.createDocumentFragment();
    for (const item of costModels) {
      const wallHours = item.wall_seconds / 3600;
      const rawGpuHours = wallHours * item.gpus;
      const costUsd = rawGpuHours * item.hourly_rate_usd;
      const toneCls = toneClassMap[item.tone] || "";
      const gpuTag = shortGpu(item.gpu_model);

      const modelCell = document.createElement("th");
      modelCell.scope = "row";
      const titleWrap = document.createElement("span");
      if (toneCls) titleWrap.className = toneCls;
      titleWrap.append(I18N.bi(item.model_zh, item.model_en));
      const scopeEl = document.createElement("small");
      scopeEl.append(I18N.bi(item.scope_zh, item.scope_en));
      modelCell.append(titleWrap, scopeEl);

      const row = document.createElement("tr");
      if (item.tone === "dobot") row.classList.add("ours");
      row.append(
        modelCell,
        makeCell(`${item.gpus} × ${item.gpu_model}`),
        makeCell(fmt(wallHours, 2), { className: "n", sortValue: wallHours }),
        makeCell(`${fmt(rawGpuHours, item.gpus > 1 ? 0 : 3)} (${gpuTag})`, {
          className: "n",
          sortValue: rawGpuHours,
        }),
        makeCell(fmtUsd(item.hourly_rate_usd, 2), { className: "n", sortValue: item.hourly_rate_usd }),
        makeCell(fmtUsd(costUsd), { className: `n ${toneCls}`.trim(), sortValue: costUsd })
      );
      frag.append(row);
    }
    costTableBody.replaceChildren(frag);
  }

  const resourcesBody = byId("sonic-resources")?.tBodies[0];
  if (resourcesBody) {
    const { gpu, actor_params } = dobotmimic;
    const costRows = [
      {
        zh: "训练 GPU 型号",
        en: "Training GPU",
        dobot: I18N.bi(`1 × ${dobotGpuModel}`, `1 × ${dobotGpuModel}`),
        sonic: I18N.bi(`${fmt(sonic.gpus, 0)} × ${sonicGpuModel}`, `${fmt(sonic.gpus, 0)} × ${sonicGpuModel}`),
        dobotSort: 1,
        sonicSort: sonic.gpus,
      },
      {
        zh: "训练耗时（h）",
        en: "Training time (h)",
        dobot: I18N.bi(trainingHours(selected.wall), trainingHours(selected.wall)),
        sonic: I18N.bi(trainingHours(sonic.timed_seconds), trainingHours(sonic.timed_seconds)),
        dobotSort: selected.wall / 3600,
        sonicSort: sonic.timed_seconds / 3600,
      },
      {
        zh: "原始算力（GPU·h）",
        en: "Raw GPU·h",
        dobot: I18N.bi(`${fmt(dobotHours, 2)} (${shortGpu(dobotGpuModel)})`, `${fmt(dobotHours, 2)} (${shortGpu(dobotGpuModel)})`),
        sonic: I18N.bi(`${fmt(sonicGpuHours, 0)} (${shortGpu(sonicGpuModel)})`, `${fmt(sonicGpuHours, 0)} (${shortGpu(sonicGpuModel)})`),
        dobotSort: dobotHours,
        sonicSort: sonicGpuHours,
      },
      {
        zh: "参考云租单价（RunPod）",
        en: "Ref. Rate ($/h, RunPod)",
        dobot: I18N.bi(`${fmtUsd(dobotRate, 2)}/h`, `${fmtUsd(dobotRate, 2)}/h`),
        sonic: I18N.bi(`${fmtUsd(sonicRate, 2)}/h`, `${fmtUsd(sonicRate, 2)}/h`),
        dobotSort: dobotRate,
        sonicSort: sonicRate,
      },
      {
        zh: "预估训练成本（USD）",
        en: "Est. Cloud Cost (USD)",
        dobot: I18N.bi(fmtUsd(dobotCostUsd), fmtUsd(dobotCostUsd)),
        sonic: I18N.bi(fmtUsd(sonicCostUsd), fmtUsd(sonicCostUsd)),
        dobotSort: dobotCostUsd,
        sonicSort: sonicCostUsd,
      },
      {
        zh: "使用 GPU 数",
        en: "GPUs used",
        dobot: I18N.bi("1 张", "1"),
        sonic: I18N.bi(`${fmt(sonic.gpus, 0)} 张`, fmt(sonic.gpus, 0)),
        dobotSort: 1,
        sonicSort: sonic.gpus,
      },
      {
        zh: "单卡并行环境数",
        en: "Parallel envs / GPU",
        dobot: I18N.bi("4,096", "4,096"),
        sonic: I18N.bi(fmt(sonic.envs_per_gpu, 0), fmt(sonic.envs_per_gpu, 0)),
        dobotSort: 4096,
        sonicSort: sonic.envs_per_gpu,
      },
      {
        zh: "仿真控制步",
        en: "Sim control steps",
        dobot: I18N.bi(`${fmt(selected.transitions / 1e8, 2)} 亿`, `${fmt(selected.transitions / 1e6, 1)}M`),
        sonic: I18N.bi(`${fmt(sonic.transitions / 1e8, 2)} 亿`, `${fmt(sonic.transitions / 1e9, 2)}B`),
        dobotSort: selected.transitions,
        sonicSort: sonic.transitions,
      },
      {
        zh: "峰值显存",
        en: "Peak VRAM",
        dobot: I18N.bi(`${fmt(gpu.gpu_peak_used_mib / 1024, 2)} GiB`, `${fmt(gpu.gpu_peak_used_mib / 1024, 2)} GiB`),
        sonic: I18N.bi("—", "—"),
        dobotSort: gpu.gpu_peak_used_mib / 1024,
        sonicSort: "",
      },
      {
        zh: "G1 推理参数量",
        en: "G1 actor params",
        dobot: I18N.bi(`${fmt(actor_params / 1e6, 2)} M`, `${fmt(actor_params / 1e6, 2)} M`),
        sonic: I18N.bi(`${fmt(sonic.actor_params / 1e6, 2)} M`, `${fmt(sonic.actor_params / 1e6, 2)} M`),
        dobotSort: actor_params,
        sonicSort: sonic.actor_params,
      },
    ];

    const frag = document.createDocumentFragment();
    for (const item of costRows) {
      const row = document.createElement("tr");
      row.append(
        makeCell(I18N.bi(item.zh, item.en), { isHeader: true }),
        makeCell(item.dobot, { className: "n dobot-col", sortValue: item.dobotSort }),
        makeCell(item.sonic, { className: "n sonic-col", sortValue: item.sonicSort })
      );
      frag.append(row);
    }
    resourcesBody.replaceChildren(frag);
  }

  const milestonesBody = byId("sonic-milestones")?.tBodies[0];
  if (milestonesBody) {
    const frag = document.createDocumentFragment();
    for (const record of [baseline, ...checkpoints]) {
      const isSonic = record === baseline;
      const labelNode = isSonic
        ? I18N.bi("SONIC 发布权重", "SONIC Release")
        : document.createTextNode(`DobotMimic · ${record.updates / 1000}k`);
      const hours = isSonic ? sonicHours : record.wall / 3600;
      const gpuHours = isSonic ? sonicGpuHours : record.wall / 3600;
      const costUsd = gpuHours * (isSonic ? sonicRate : dobotRate);
      const gpuTag = shortGpu(isSonic ? sonicGpuModel : dobotGpuModel);
      const transitions = isSonic ? sonic.transitions : record.transitions;
      const rmse = jointRmse(record);

      const row = document.createElement("tr");
      if (!isSonic && record === selected) row.classList.add("ours");
      row.append(
        makeCell(labelNode, {
          className: isSonic ? "sonic-col" : "dobot-col",
          isHeader: true,
        }),
        makeCell(fmt(hours, 2), { className: "n", sortValue: hours }),
        makeCell(`${isSonic ? fmt(gpuHours, 0) : fmt(gpuHours, 3)} (${gpuTag})`, {
          className: "n",
          sortValue: gpuHours,
        }),
        makeCell(fmtUsd(costUsd), {
          className: `n ${isSonic ? "sonic-col" : "dobot-col"}`,
          sortValue: costUsd,
        }),
        makeCell(fmt(transitions, 0), { className: "n", sortValue: transitions }),
        makeCell(fmt(rmse, 4), { className: "n", sortValue: rmse })
      );
      frag.append(row);
    }
    milestonesBody.replaceChildren(frag);
  }

  // Interactive Convergence Chart in #sonic-node-chart
  let showFullBudget = false;
  const firstLower = checkpoints.find((r) => jointRmse(r) < jointRmse(baseline));
  const bestCkpt = checkpoints.reduce((a, b) => (jointRmse(a) <= jointRmse(b) ? a : b));

  function renderNodeChart() {
    const host = byId("sonic-node-chart");
    if (!host) return;

    const showFull = showFullBudget;
    const box = document.createElement("div");
    box.className = "sonic-chart-box";

    const head = document.createElement("div");
    head.className = "sonic-chart-head";

    const title = document.createElement("h5");
    title.className = "sonic-chart-title";
    title.append(I18N.bi("Joint RMSE 随归一化训练成本变化", "Joint RMSE vs. Est. Cloud Cost"));

    const segmented = document.createElement("div");
    segmented.className = "sonic-chart-segmented";
    segmented.setAttribute("role", "group");
    segmented.setAttribute("aria-label", I18N.pick("归一化训练成本图范围", "Normalized cost chart scale"));

    const btnFocus = document.createElement("button");
    btnFocus.type = "button";
    btnFocus.dataset.sonicBudget = "focus";
    btnFocus.setAttribute("aria-pressed", String(!showFull));
    btnFocus.append(I18N.bi("检查点", "Checkpoints"));

    const btnFull = document.createElement("button");
    btnFull.type = "button";
    btnFull.dataset.sonicBudget = "full";
    btnFull.setAttribute("aria-pressed", String(showFull));
    btnFull.append(I18N.bi("全预算", "Full Budget"));

    btnFocus.addEventListener("click", () => {
      if (!showFullBudget) return;
      showFullBudget = false;
      renderNodeChart();
    });
    btnFull.addEventListener("click", () => {
      if (showFullBudget) return;
      showFullBudget = true;
      renderNodeChart();
    });

    segmented.append(btnFocus, btnFull);
    head.append(title, segmented);

    const legend = document.createElement("div");
    legend.className = "sonic-chart-legend";
    const leg1 = document.createElement("span");
    const dot = document.createElement("i");
    dot.className = "sonic-legend-dot";
    leg1.append(dot, I18N.bi("DobotMimic 检查点（1× RTX 5090）", "DobotMimic checkpoints (1× RTX 5090)"));

    const leg2 = document.createElement("span");
    const dash = document.createElement("i");
    dash.className = "sonic-legend-dash";
    leg2.append(
      dash,
      I18N.bi(
        `SONIC 发布权重（128× L40，${fmt(jointRmse(baseline), 4)} rad）`,
        `SONIC release (128× L40, ${fmt(jointRmse(baseline), 4)} rad)`
      )
    );
    legend.append(leg1, leg2);

    const W = 540;
    const H = 360;
    const pad = { l: 60, r: 24, t: 24, b: 50 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const ckptCost = (r) => (r.wall / 3600) * dobotRate;
    const xVals = checkpoints.map(ckptCost);
    const yVals = checkpoints.map(jointRmse);
    const refY = jointRmse(baseline);
    const minY = 0.08;
    const maxY = Math.max(refY, ...yVals) * 1.14;

    const xMin = showFull ? xVals[0] * 0.48 : 0;
    const xMax = showFull ? sonicCostUsd * 1.8 : xVals[xVals.length - 1] * 1.14;
    const sx = showFull
      ? (v) => pad.l + ((Math.log10(v) - Math.log10(xMin)) / (Math.log10(xMax) - Math.log10(xMin))) * pw
      : (v) => pad.l + ((v - xMin) / (xMax - xMin)) * pw;
    const sy = (v) => pad.t + ph - ((v - minY) / (maxY - minY)) * ph;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "sonic-svg",
      role: "img",
      "aria-label": showFull
        ? I18N.pick("全预算尺度对数坐标归一化成本收敛图", "Full-budget log-scale normalized cost convergence plot")
        : I18N.pick("DobotMimic 检查点归一化成本收敛图", "DobotMimic checkpoint normalized cost convergence plot"),
    });

    for (let y = 0.1; y <= maxY + 1e-9; y += 0.05) {
      const py = sy(y);
      svg.append(svgEl("line", { x1: pad.l, y1: py, x2: pad.l + pw, y2: py, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(svgEl("text", { x: pad.l - 8, y: py + 4, "text-anchor": "end", class: "sonic-axis-tick" }, y.toFixed(2)));
    }

    const xTicks = showFull ? [0.1, 1, 10, 100, 1000, 10000] : [0, 0.5, 1.0, 1.5, 2.0];
    for (const t of xTicks) {
      if (t < xMin || t > xMax) continue;
      const px = sx(t);
      svg.append(svgEl("line", { x1: px, y1: pad.t, x2: px, y2: pad.t + ph, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(
        svgEl(
          "text",
          { x: px, y: pad.t + ph + 17, "text-anchor": "middle", class: "sonic-axis-tick" },
          showFull ? (t < 1 ? `$${t}` : `$${t.toLocaleString("en-US")}`) : `$${t.toFixed(1)}`
        )
      );
    }

    svg.append(svgEl("rect", { x: pad.l, y: pad.t, width: pw, height: ph, fill: "none", stroke: "#cbd7e8", "stroke-width": 1 }));

    const refPy = sy(refY);
    svg.append(
      svgEl("line", {
        x1: pad.l,
        y1: refPy,
        x2: pad.l + pw,
        y2: refPy,
        stroke: "#946127",
        "stroke-width": 1.6,
        "stroke-dasharray": "6 4",
      })
    );
    svg.append(
      svgEl(
        "text",
        { x: pad.l + (showFull ? 8 : pw - 8), y: refPy - 6, "text-anchor": showFull ? "start" : "end", class: "sonic-ref-label" },
        I18N.pick(`SONIC 发布权重 · ${fmt(refY, 4)} rad`, `SONIC Release · ${fmt(refY, 4)} rad`)
      )
    );

    if (showFull) {
      const sxBudget = sx(sonicCostUsd);
      svg.append(
        svgEl("line", {
          x1: sxBudget,
          y1: pad.t,
          x2: sxBudget,
          y2: pad.t + ph,
          stroke: "#946127",
          "stroke-width": 1.2,
          "stroke-dasharray": "3 3",
        })
      );
      svg.append(
        svgEl(
          "text",
          { x: sxBudget - 6, y: refPy + 18, "text-anchor": "end", class: "sonic-ref-label" },
          `~${fmtUsd(sonicCostUsd)}`
        )
      );
    }

    const pts = checkpoints.map((r) => `${sx(ckptCost(r))},${sy(jointRmse(r))}`).join(" ");
    svg.append(
      svgEl("polyline", {
        points: pts,
        fill: "none",
        stroke: "#0039c8",
        "stroke-width": 2.8,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      })
    );

    const wrap = document.createElement("div");
    wrap.className = "sonic-svg-wrap";
    const tip = document.createElement("div");
    tip.className = "sonic-tooltip";
    tip.hidden = true;

    const showTip = (label, costStr, rawComputeStr, rmse, trans, clientX, clientY) => {
      const stepsLabel =
        I18N.lang() === "en"
          ? trans >= 1e9
            ? `${fmt(trans / 1e9, 2)}B`
            : `${fmt(trans / 1e6, 1)}M`
          : `${fmt(trans / 1e8, 2)} 亿`;
      tip.innerHTML = `
        <strong>${label}</strong>
        <span>${I18N.pick("预估云租成本", "Est. Cloud Cost")}: ${costStr}</span>
        <span>${I18N.pick("原始算力", "Raw Compute")}: ${rawComputeStr}</span>
        <span>Joint RMSE: ${fmt(rmse, 4)} rad</span>
        <span>${I18N.pick("仿真控制步", "Sim steps")}: ${stepsLabel}</span>
      `;
      tip.hidden = false;
      positionTooltip(wrap, tip, clientX, clientY);
    };
    const hideTip = () => {
      tip.hidden = true;
    };

    const labelPos = { 1000: [-2, -12], 3000: [0, 17], 5000: [0, -12], 10000: [10, -10], 15000: [12, -10], 20000: [0, 18] };
    for (const r of checkpoints) {
      const gpuh = r.wall / 3600;
      const cost = gpuh * dobotRate;
      const costStr = fmtUsd(cost);
      const rawStr = `${fmt(gpuh, 3)} GPU·h (RTX 5090)`;
      const cx = sx(cost);
      const cy = sy(jointRmse(r));
      const isLast = r === selected;
      const dotEl = svgEl("circle", {
        cx,
        cy,
        r: isLast ? 6.5 : 5,
        fill: "#0039c8",
        stroke: "#ffffff",
        "stroke-width": 1.5,
        class: "sonic-pt",
        tabindex: "0",
        "aria-label": `DobotMimic ${r.updates / 1000}k, ${costStr}, ${rawStr}, Joint RMSE ${fmt(jointRmse(r), 4)} rad`,
      });
      dotEl.addEventListener("mouseenter", (e) =>
        showTip(`DobotMimic · ${r.updates / 1000}k`, costStr, rawStr, jointRmse(r), r.transitions, e.clientX, e.clientY)
      );
      dotEl.addEventListener("mouseleave", hideTip);
      dotEl.addEventListener("focus", () => {
        const rect = dotEl.getBoundingClientRect();
        showTip(
          `DobotMimic · ${r.updates / 1000}k`,
          costStr,
          rawStr,
          jointRmse(r),
          r.transitions,
          rect.left + rect.width / 2,
          rect.top
        );
      });
      dotEl.addEventListener("blur", hideTip);
      svg.append(dotEl);

      if (!showFull || [1000, 20000].includes(r.updates)) {
        const [ox, oy] = labelPos[r.updates] || [0, -12];
        svg.append(
          svgEl(
            "text",
            { x: cx + ox, y: cy + oy, "text-anchor": "middle", class: "sonic-ckpt-label" },
            `${r.updates / 1000}k`
          )
        );
      }
    }

    if (showFull) {
      const bx = sx(sonicCostUsd);
      const by = refPy;
      const sonicLabel = I18N.pick("SONIC 发布权重", "SONIC Release");
      const sonicCostStr = `~${fmtUsd(sonicCostUsd)}`;
      const sonicRawStr = `${fmt(sonicGpuHours, 0)} GPU·h (${sonicGpuModel})`;
      const diamond = svgEl("polygon", {
        points: `${bx},${by - 7.5} ${bx + 7.5},${by} ${bx},${by + 7.5} ${bx - 7.5},${by}`,
        fill: "#946127",
        stroke: "#ffffff",
        "stroke-width": 1.5,
        class: "sonic-pt",
        tabindex: "0",
        "aria-label": `${sonicLabel}, ${sonicCostStr}, ${sonicRawStr}, Joint RMSE ${fmt(refY, 4)} rad`,
      });
      diamond.addEventListener("mouseenter", (e) =>
        showTip(sonicLabel, sonicCostStr, sonicRawStr, refY, sonic.transitions, e.clientX, e.clientY)
      );
      diamond.addEventListener("mouseleave", hideTip);
      diamond.addEventListener("focus", () => {
        const rect = diamond.getBoundingClientRect();
        showTip(sonicLabel, sonicCostStr, sonicRawStr, refY, sonic.transitions, rect.left + rect.width / 2, rect.top);
      });
      diamond.addEventListener("blur", hideTip);
      svg.append(diamond);
    }

    svg.append(
      svgEl(
        "text",
        { x: pad.l + pw / 2, y: pad.t + ph + 39, "text-anchor": "middle", class: "sonic-axis-label" },
        showFull
          ? I18N.pick("预估云端训练成本（USD，对数坐标）", "Est. cloud cost (USD, log scale)")
          : I18N.pick("预估云端训练成本（USD，线性 · RTX 5090）", "Est. cloud cost (USD, linear · RTX 5090)")
      )
    );
    svg.append(
      svgEl(
        "text",
        {
          x: 16,
          y: pad.t + ph / 2,
          "text-anchor": "middle",
          transform: `rotate(-90 16 ${pad.t + ph / 2})`,
          class: "sonic-axis-label",
        },
        I18N.pick("整段 Joint RMSE（rad）", "Full-Clip Joint RMSE (rad)")
      )
    );

    const status = document.createElement("p");
    status.className = "sonic-chart-status";
    const firstGpuH = firstLower ? firstLower.wall / 3600 : 0;
    const firstCost = firstGpuH * dobotRate;
    const zhNote =
      (firstLower
        ? `按 RunPod 单价归一化，约 ${fmtUsd(firstCost)}（${firstLower.updates / 1000}k，${fmt(firstGpuH, 3)} RTX 5090 GPU·h）检查点误差已低于 SONIC 发布权重（约 ${fmtUsd(sonicCostUsd)}）；`
        : "") + `所测检查点中 ${bestCkpt.updates / 1000}k 的整段 Joint RMSE 最低（${fmt(jointRmse(bestCkpt), 4)} rad）。`;
    const enNote =
      (firstLower
        ? `By ~${fmtUsd(firstCost)} (${firstLower.updates / 1000}k, ${fmt(firstGpuH, 3)} RTX 5090 GPU·h), DobotMimic already beats SONIC release (~${fmtUsd(sonicCostUsd)}, RunPod-normalized); `
        : "") + `${bestCkpt.updates / 1000}k achieves the lowest full-clip Joint RMSE (${fmt(jointRmse(bestCkpt), 4)} rad).`;
    status.append(I18N.bi(zhNote, enNote));

    wrap.append(svg, tip);
    box.append(head, legend, wrap, status);
    host.replaceChildren(box);
  }

  renderClipChart();
  renderNodeChart();

  document.addEventListener("langchange", () => {
    renderCostComparisonChart();
    renderClipChart();
    renderNodeChart();
  });
})();
