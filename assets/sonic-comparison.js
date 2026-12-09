"use strict";

(() => {
  const data = window.SONIC_COMPARISON;
  if (!data) return;

  const { records, clips, dobotmimic, sonic, replays } = data;
  const baseline = records[0];
  const checkpoints = records.slice(1);
  const selected = checkpoints[checkpoints.length - 1];

  const SVG_NS = "http://www.w3.org/2000/svg";
  const byId = (id) => document.getElementById(id);
  const jointRmse = (record) => record.full_joint_rmse_rad;
  const sonicError = (clip) => clip.sonic_joint_rmse_rad;
  const dobotError = (clip) => clip.dobot_joint_rmse_rad;
  const errorDelta = (clip) => dobotError(clip) - sonicError(clip);
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

  const fmt = (number, places = 1) =>
    number.toLocaleString("zh-CN", {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    });
  const trainingHours = (seconds) => fmt(seconds / 3600, 2);
  const pct = (value) => fmt(value * 100, 1) + "%";

  function svgEl(tag, attrs = {}, text) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function addRow(tableId, heading, cells) {
    const tbody = byId(tableId)?.tBodies[0];
    if (!tbody) return null;
    const tr = tbody.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = heading;
    tr.append(th);
    for (const cell of cells) {
      const td = tr.insertCell();
      if (cell && typeof cell === "object" && "html" in cell) {
        td.innerHTML = cell.html;
        if (cell.sort !== undefined) td.dataset.sortValue = String(cell.sort);
        if (cell.className) td.className = cell.className;
      } else {
        td.textContent = String(cell);
      }
    }
    return tr;
  }

  function changeBadge(value, isPercent = false) {
    const amount = isPercent ? pct(Math.abs(value)) : fmt(Math.abs(value), 4) + " rad";
    if (value < 0) return `<span class="sonic-improvement">降低 ${amount}</span>`;
    if (value > 0) return `<span class="sonic-regression">升高 ${amount}</span>`;
    return amount;
  }

  // 1. Headline metrics
  const dobotHours = selected.wall / 3600;
  const sonicHours = sonic.timed_seconds / 3600;
  const sonicGpuHours = sonicHours * sonic.gpus;
  const gpuHoursRatio = Math.round(sonicGpuHours / dobotHours);
  const betterCount = clips.filter((c) => errorDelta(c) < 0).length;

  const setTxt = (id, value) => {
    const el = byId(id);
    if (el) el.textContent = value;
  };
  setTxt("sonic-headline-dobot", fmt(jointRmse(selected), 4));
  setTxt("sonic-headline-sonic", fmt(jointRmse(baseline), 4));
  setTxt("sonic-headline-dobot-hours", trainingHours(selected.wall));
  setTxt("sonic-headline-sonic-hours", trainingHours(sonic.timed_seconds));
  setTxt("sonic-joint-reduction", "−" + pct(1 - jointRmse(selected) / jointRmse(baseline)));
  setTxt("sonic-better-count", `${betterCount} / ${clips.length}`);
  setTxt("sonic-budget-ratio", `~${gpuHoursRatio.toLocaleString("zh-CN")}×`);

  // 2. Category precision table + filter select
  const groupSelect = byId("sonic-clip-group");
  const groups = ["行走", "跑步 / 冲刺", "舞蹈", "武术 / 运动", "倒地与起身", "跳跃"];
  for (const group of ["全部轨迹", ...groups]) {
    const samples = group === "全部轨迹" ? clips : clips.filter((c) => c.group === group);
    if (!samples.length) continue;
    const sMean = mean(samples.map(sonicError));
    const dMean = mean(samples.map(dobotError));
    const rel = (dMean - sMean) / sMean;
    const row = addRow("sonic-precision", group, [
      { html: fmt(samples.length, 0), sort: samples.length, className: "n" },
      { html: fmt(sMean, 4), sort: sMean, className: "n sonic-col" },
      { html: fmt(dMean, 4), sort: dMean, className: "n dobot-col" },
      { html: changeBadge(rel, true), sort: rel, className: "n" },
    ]);
    if (row && group !== "全部轨迹") {
      row.dataset.group = group;
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.title = `点击筛选「${group}」轨迹`;
      if (groupSelect) groupSelect.add(new Option(group, group));
    } else if (row && group === "全部轨迹") {
      row.dataset.group = "";
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.title = "点击查看全部轨迹";
    }
  }

  // 3. 40-clip detail table
  for (const clip of clips.slice().sort((a, b) => errorDelta(a) - errorDelta(b))) {
    const delta = errorDelta(clip);
    const row = addRow("sonic-clip-list", clip.clip, [
      { html: clip.group, sort: clip.group },
      { html: fmt(clip.seconds, 1) + " s", sort: clip.seconds, className: "n" },
      { html: fmt(sonicError(clip), 4), sort: sonicError(clip), className: "n sonic-col" },
      { html: fmt(dobotError(clip), 4), sort: dobotError(clip), className: "n dobot-col" },
      { html: changeBadge(delta, false), sort: delta, className: "n" },
    ]);
    if (row) row.firstElementChild.classList.add("clip-label");
  }

  // 4. Resources & checkpoints tables
  const { gpu, actor_params } = dobotmimic;
  const costRows = [
    ["训练耗时（h）", trainingHours(selected.wall), trainingHours(sonic.timed_seconds)],
    ["总算力开销（GPU·h）", trainingHours(selected.wall), fmt(sonicGpuHours, 0)],
    ["使用 GPU 数", "1 张", fmt(sonic.gpus, 0) + " 张"],
    ["单卡并行环境数", "4,096", fmt(sonic.envs_per_gpu, 0)],
    ["仿真控制步", fmt(selected.transitions / 1e8, 2) + " 亿", fmt(sonic.transitions / 1e8, 2) + " 亿"],
    ["峰值显存", fmt(gpu.gpu_peak_used_mib / 1024, 2) + " GiB", "—"],
    ["G1 推理参数量", fmt(actor_params / 1e6, 2) + " M", fmt(sonic.actor_params / 1e6, 2) + " M"],
  ];
  for (const [label, dobotVal, sonicVal] of costRows) {
    addRow("sonic-resources", label, [
      { html: dobotVal, className: "n dobot-col" },
      { html: sonicVal, className: "n sonic-col" },
    ]);
  }

  for (const record of [baseline, ...checkpoints]) {
    const isSonic = record === baseline;
    const title = isSonic ? "SONIC 发布权重" : `DobotMimic · ${record.updates / 1000}k`;
    const hours = isSonic ? sonicHours : record.wall / 3600;
    const gpuHours = isSonic ? sonicGpuHours : record.wall / 3600;
    const transitions = isSonic ? sonic.transitions : record.transitions;
    const rmse = jointRmse(record);
    const row = addRow("sonic-milestones", title, [
      { html: fmt(hours, 2), sort: hours, className: "n" },
      { html: isSonic ? fmt(gpuHours, 0) : fmt(gpuHours, 3), sort: gpuHours, className: "n" },
      { html: fmt(transitions, 0), sort: transitions, className: "n" },
      { html: fmt(rmse, 4), sort: rmse, className: "n" },
    ]);
    if (row) {
      row.firstElementChild.className = isSonic ? "sonic-col" : "dobot-col";
      if (!isSonic && record === selected) row.classList.add("ours");
    }
  }

  const firstLower = checkpoints.find((r) => jointRmse(r) < jointRmse(baseline));
  const bestCkpt = checkpoints.reduce((a, b) => (jointRmse(a) <= jointRmse(b) ? a : b));
  setTxt(
    "sonic-convergence-line",
    (firstLower ? `${fmt(firstLower.wall / 3600, 3)} GPU·h（${firstLower.updates / 1000}k）检查点已低于 SONIC 发布权重误差；` : "") +
      `所测检查点中 ${bestCkpt.updates / 1000}k 的整段 Joint RMSE 最低（${fmt(jointRmse(bestCkpt), 4)} rad）。`
  );

  // 5. Render replay cards if container exists and is empty
  const replayGrid = byId("sonic-replay-grid");
  if (replayGrid && replays?.length && !replayGrid.children.length) {
    for (const item of replays) {
      const fig = document.createElement("figure");
      const title = document.createElement("div");
      title.className = "action-video-title";
      title.textContent = item.title;

      const video = document.createElement("video");
      video.controls = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = "none";
      video.width = 1280;
      video.height = 486;
      video.poster = item.poster;
      video.src = item.video;
      video.setAttribute("aria-label", item.aria);

      const dl = document.createElement("dl");
      dl.className = "sonic-replay-score";
      dl.innerHTML = `
        <div><dt>Root 位置 RMSE（m）</dt><dd>${item.sonic_root_rmse_m.toFixed(3)} <span aria-label="对比">→</span> <strong>${item.dobot_root_rmse_m.toFixed(3)}</strong></dd></div>
        <div><dt>Joint RMSE（rad）</dt><dd>${item.sonic_joint_rmse_rad.toFixed(3)} <span aria-label="对比">→</span> <strong>${item.dobot_joint_rmse_rad.toFixed(3)}</strong></dd></div>
      `;
      fig.append(title, video, dl);
      replayGrid.append(fig);
    }
  }

  // 6. Interactive Scatter SVG Chart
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
    const group = groupSelect ? groupSelect.value : "";
    const shown = group ? clips.filter((c) => c.group === group) : clips;
    const betterInGroup = shown.filter((c) => errorDelta(c) < 0).length;

    const status = byId("sonic-clip-status");
    if (status) {
      status.textContent = `${group || "全部动作"} · ${shown.length} 条轨迹：DobotMimic 误差更低 ${betterInGroup} 条，SONIC 误差更低 ${shown.length - betterInGroup} 条。`;
    }
    for (const row of document.querySelectorAll("#sonic-precision tbody tr")) {
      row.classList.toggle("is-selected", row.dataset.group === group);
    }

    const W = 500;
    const H = 420;
    const pad = { l: 58, r: 22, t: 18, b: 48 };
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
      "aria-label": "两模型在同一轨迹上的 Joint RMSE 散点对照图",
    });

    // Shaded advantage triangle below y = x
    svg.append(
      svgEl("polygon", {
        points: `${sx(0)},${sy(0)} ${sx(domainMax)},${sy(0)} ${sx(domainMax)},${sy(domainMax)}`,
        fill: "#f1f6ff",
      })
    );

    // Gridlines and ticks
    for (let t = 0; t <= domainMax + 1e-9; t += niceStep) {
      const gx = sx(t);
      const gy = sy(t);
      svg.append(svgEl("line", { x1: gx, y1: y0, x2: gx, y2: y0 + size, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(svgEl("line", { x1: x0, y1: gy, x2: x0 + size, y2: gy, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(svgEl("text", { x: gx, y: y0 + size + 16, "text-anchor": "middle", class: "sonic-axis-tick" }, t.toFixed(niceStep < 0.1 ? 2 : 1)));
      svg.append(svgEl("text", { x: x0 - 8, y: gy + 4, "text-anchor": "end", class: "sonic-axis-tick" }, t.toFixed(niceStep < 0.1 ? 2 : 1)));
    }

    // Axes border & y=x parity line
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

    // Axis titles & region label
    svg.append(
      svgEl("text", { x: x0 + size / 2, y: y0 + size + 38, "text-anchor": "middle", class: "sonic-axis-label" }, "SONIC Joint RMSE（rad）")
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
        "DobotMimic Joint RMSE（rad）"
      )
    );
    svg.append(
      svgEl("text", { x: x0 + size - 10, y: y0 + size - 12, "text-anchor": "end", class: "sonic-region-label" }, "DobotMimic 误差更低区")
    );

    const wrap = document.createElement("div");
    wrap.className = "sonic-svg-wrap";
    const tip = document.createElement("div");
    tip.className = "sonic-tooltip";
    tip.hidden = true;

    const showTip = (clip, clientX, clientY) => {
      const delta = errorDelta(clip);
      const rel = delta / sonicError(clip);
      tip.innerHTML = `
        <strong>${clip.clip}</strong>
        <span>${clip.group} · ${fmt(clip.seconds, 1)} s</span>
        <span>SONIC: ${fmt(sonicError(clip), 4)} rad</span>
        <span>DobotMimic: ${fmt(dobotError(clip), 4)} rad</span>
        <span class="${delta < 0 ? "sonic-improvement" : "sonic-regression"}">${delta < 0 ? "降低" : "升高"} ${fmt(Math.abs(delta), 4)} rad (${fmt(Math.abs(rel) * 100, 1)}%)</span>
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
            "aria-label": `${clip.clip} (${clip.group})，SONIC ${fmt(sonicError(clip), 4)}，DobotMimic ${fmt(dobotError(clip), 4)}`,
          })
        : svgEl("polygon", {
            points: `${cx},${cy - 6.5} ${cx + 6.5},${cy} ${cx},${cy + 6.5} ${cx - 6.5},${cy}`,
            fill: "#b84a32",
            "fill-opacity": 0.94,
            stroke: "#ffffff",
            "stroke-width": 1.2,
            class: "sonic-pt",
            tabindex: "0",
            "aria-label": `${clip.clip} (${clip.group})，SONIC ${fmt(sonicError(clip), 4)}，DobotMimic ${fmt(dobotError(clip), 4)}`,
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

    wrap.append(svg, tip);
    host.replaceChildren(wrap);
  }

  // 7. Interactive Convergence SVG Chart (checkpoints vs. full budget)
  function renderNodeChart(showFull = false) {
    const host = byId("sonic-node-chart");
    if (!host) return;

    const W = 540;
    const H = 360;
    const pad = { l: 60, r: 24, t: 24, b: 50 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const xVals = checkpoints.map((r) => r.wall / 3600);
    const yVals = checkpoints.map(jointRmse);
    const refY = jointRmse(baseline);
    const minY = 0.08;
    const maxY = Math.max(refY, ...yVals) * 1.14;

    const xMin = showFull ? xVals[0] * 0.48 : 0;
    const xMax = showFull ? sonicGpuHours * 1.8 : xVals[xVals.length - 1] * 1.14;
    const sx = showFull
      ? (v) => pad.l + ((Math.log10(v) - Math.log10(xMin)) / (Math.log10(xMax) - Math.log10(xMin))) * pw
      : (v) => pad.l + ((v - xMin) / (xMax - xMin)) * pw;
    const sy = (v) => pad.t + ph - ((v - minY) / (maxY - minY)) * ph;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "sonic-svg",
      role: "img",
      "aria-label": showFull ? "全预算尺度对数坐标收敛图" : "DobotMimic 检查点收敛图",
    });

    // Horizontal Y grid
    for (let y = 0.1; y <= maxY + 1e-9; y += 0.05) {
      const py = sy(y);
      svg.append(svgEl("line", { x1: pad.l, y1: py, x2: pad.l + pw, y2: py, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(svgEl("text", { x: pad.l - 8, y: py + 4, "text-anchor": "end", class: "sonic-axis-tick" }, y.toFixed(2)));
    }

    // Vertical X grid
    const xTicks = showFull ? [0.1, 1, 10, 100, 1000, 10000] : [0, 0.5, 1.0, 1.5, 2.0];
    for (const t of xTicks) {
      if (t < xMin || t > xMax) continue;
      const px = sx(t);
      svg.append(svgEl("line", { x1: px, y1: pad.t, x2: px, y2: pad.t + ph, stroke: "#e2eaf4", "stroke-width": 1 }));
      svg.append(
        svgEl(
          "text",
          { x: px, y: pad.t + ph + 17, "text-anchor": "middle", class: "sonic-axis-tick" },
          showFull ? (t < 1 ? String(t) : t.toLocaleString("zh-CN")) : t.toFixed(1)
        )
      );
    }

    // Plot border
    svg.append(svgEl("rect", { x: pad.l, y: pad.t, width: pw, height: ph, fill: "none", stroke: "#cbd7e8", "stroke-width": 1 }));

    // SONIC reference horizontal dashed line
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
        `SONIC 发布权重 · ${fmt(refY, 4)} rad`
      )
    );

    if (showFull) {
      const sxBudget = sx(sonicGpuHours);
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
          `${fmt(sonicGpuHours, 0)} GPU·h`
        )
      );
    }

    // DobotMimic line path
    const pts = checkpoints.map((r) => `${sx(r.wall / 3600)},${sy(jointRmse(r))}`).join(" ");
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

    const showTip = (title, gpuh, rmse, trans, clientX, clientY) => {
      tip.innerHTML = `
        <strong>${title}</strong>
        <span>算力开销: ${gpuh} GPU·h</span>
        <span>Joint RMSE: ${fmt(rmse, 4)} rad</span>
        <span>仿真控制步: ${fmt(trans / 1e8, 2)} 亿</span>
      `;
      tip.hidden = false;
      positionTooltip(wrap, tip, clientX, clientY);
    };
    const hideTip = () => {
      tip.hidden = true;
    };

    const labelPos = { 1000: [-2, -12], 3000: [0, 17], 5000: [0, -12], 10000: [10, -10], 15000: [12, -10], 20000: [0, 18] };
    for (const r of checkpoints) {
      const cx = sx(r.wall / 3600);
      const cy = sy(jointRmse(r));
      const isLast = r === selected;
      const dot = svgEl("circle", {
        cx,
        cy,
        r: isLast ? 6.5 : 5,
        fill: "#0039c8",
        stroke: "#ffffff",
        "stroke-width": 1.5,
        class: "sonic-pt",
        tabindex: "0",
        "aria-label": `DobotMimic ${r.updates / 1000}k，${fmt(r.wall / 3600, 3)} GPU·h，Joint RMSE ${fmt(jointRmse(r), 4)} rad`,
      });
      dot.addEventListener("mouseenter", (e) =>
        showTip(`DobotMimic · ${r.updates / 1000}k`, fmt(r.wall / 3600, 3), jointRmse(r), r.transitions, e.clientX, e.clientY)
      );
      dot.addEventListener("mouseleave", hideTip);
      dot.addEventListener("focus", () => {
        const rect = dot.getBoundingClientRect();
        showTip(`DobotMimic · ${r.updates / 1000}k`, fmt(r.wall / 3600, 3), jointRmse(r), r.transitions, rect.left + rect.width / 2, rect.top);
      });
      dot.addEventListener("blur", hideTip);
      svg.append(dot);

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
      const bx = sx(sonicGpuHours);
      const by = refPy;
      const diamond = svgEl("polygon", {
        points: `${bx},${by - 7.5} ${bx + 7.5},${by} ${bx},${by + 7.5} ${bx - 7.5},${by}`,
        fill: "#946127",
        stroke: "#ffffff",
        "stroke-width": 1.5,
        class: "sonic-pt",
        tabindex: "0",
        "aria-label": `SONIC 发布权重，${fmt(sonicGpuHours, 0)} GPU·h，Joint RMSE ${fmt(refY, 4)} rad`,
      });
      diamond.addEventListener("mouseenter", (e) =>
        showTip("SONIC 发布权重", fmt(sonicGpuHours, 0), refY, sonic.transitions, e.clientX, e.clientY)
      );
      diamond.addEventListener("mouseleave", hideTip);
      diamond.addEventListener("focus", () => {
        const rect = diamond.getBoundingClientRect();
        showTip("SONIC 发布权重", fmt(sonicGpuHours, 0), refY, sonic.transitions, rect.left + rect.width / 2, rect.top);
      });
      diamond.addEventListener("blur", hideTip);
      svg.append(diamond);
    }

    svg.append(
      svgEl(
        "text",
        { x: pad.l + pw / 2, y: pad.t + ph + 39, "text-anchor": "middle", class: "sonic-axis-label" },
        showFull ? "已用 GPU·h（对数坐标）" : "已用 GPU·h（线性）"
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
        "整段 Joint RMSE（rad）"
      )
    );

    wrap.append(svg, tip);
    host.replaceChildren(wrap);
  }

  // Event bindings
  if (groupSelect) {
    groupSelect.addEventListener("change", renderClipChart);
  }
  const precisionTable = byId("sonic-precision");
  if (precisionTable && groupSelect) {
    const activateRow = (row) => {
      if (!row || !("group" in row.dataset)) return;
      groupSelect.value = row.dataset.group;
      renderClipChart();
    };
    precisionTable.addEventListener("click", (e) => activateRow(e.target.closest("tbody tr")));
    precisionTable.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const row = e.target.closest("tbody tr");
        if (row && "group" in row.dataset) {
          e.preventDefault();
          activateRow(row);
        }
      }
    });
  }

  const budgetButtons = [...document.querySelectorAll("[data-sonic-budget]")];
  for (const button of budgetButtons) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      for (const option of budgetButtons) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      renderNodeChart(button.dataset.sonicBudget === "full");
    });
  }

  renderClipChart();
  renderNodeChart(false);
})();
