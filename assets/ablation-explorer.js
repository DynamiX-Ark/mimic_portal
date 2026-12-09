"use strict";

(() => {
  const mount = document.getElementById("ablation-explorer");
  if (!mount) return;

  const SVG_NS = "http://www.w3.org/2000/svg";

  const CATEGORY_COLORS = [
    "#0039c8",
    "#c62828",
    "#0f766e",
    "#b45309",
    "#6d28d9",
    "#0284c7",
    "#be185d",
    "#3f6212",
    "#475569",
    "#9a3412",
  ];

  const METRICS = [
    {
      key: "testLink",
      col: 4,
      unit: "mm",
      decimals: 1,
      zh: "测试 Link Δ (mm)",
      en: "Test Link Δ (mm)",
      axisZh: "测试 Link 位置误差 Δ (mm)",
      axisEn: "Test Link Position Error Δ (mm)",
    },
    {
      key: "testRoot",
      col: 3,
      unit: "mm",
      decimals: 1,
      zh: "测试 Root Δ (mm)",
      en: "Test Root Δ (mm)",
      axisZh: "测试 Root 位置误差 Δ (mm)",
      axisEn: "Test Root Position Error Δ (mm)",
    },
    {
      key: "trainLink",
      col: 2,
      unit: "%",
      decimals: 1,
      zh: "训练 Link Δ (%)",
      en: "Train Link Δ (%)",
      axisZh: "训练 Link 位置误差 Δ (%)",
      axisEn: "Train Link Position Error Δ (%)",
    },
    {
      key: "trainRoot",
      col: 1,
      unit: "%",
      decimals: 1,
      zh: "训练 Root Δ (%)",
      en: "Train Root Δ (%)",
      axisZh: "训练 Root 位置误差 Δ (%)",
      axisEn: "Train Root Position Error Δ (%)",
    },
  ];

  const i18n = {
    lang() {
      if (window.MP_I18N && typeof window.MP_I18N.lang === "function") {
        return window.MP_I18N.lang();
      }
      return document.documentElement.getAttribute("data-ui-lang") === "en" ? "en" : "zh";
    },
    pick(zh, en) {
      if (window.MP_I18N && typeof window.MP_I18N.pick === "function") {
        return window.MP_I18N.pick(zh, en);
      }
      return this.lang() === "en" ? en : zh;
    },
  };

  function visibleText(el, lang) {
    if (!el) return "";
    const hideSelector = lang === "en" ? '[lang="zh-CN"]' : '[lang="en"]';
    const clone = el.cloneNode(true);
    for (const hidden of clone.querySelectorAll(hideSelector)) {
      hidden.remove();
    }
    for (const num of clone.querySelectorAll(".section-number")) {
      num.remove();
    }
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function extractCategory(sectionEl, lang) {
    const h3 = sectionEl.querySelector("h3");
    const raw = visibleText(h3, lang);
    return raw
      .replace(/\s*[·・]\s*\d+(?:\s*(?:项|items?|cases?|ablations?|experiments?))?\s*$/iu, "")
      .replace(/\s*\d+\s*项\s*$/u, "")
      .trim();
  }

  function extractLabel(rowEl, lang) {
    const cell = rowEl.cells[0];
    if (!cell) return rowEl.id || "";
    const hideSelector = lang === "en" ? '[lang="zh-CN"]' : '[lang="en"]';
    const clone = cell.cloneNode(true);
    for (const hidden of clone.querySelectorAll(hideSelector)) {
      hidden.remove();
    }
    const strong = clone.querySelector("strong");
    const text = (strong ? strong.textContent : clone.textContent || "").replace(/\s+/g, " ").trim();
    return text || rowEl.id || "";
  }

  function parseFirstNumber(cellEl, lang) {
    if (!cellEl) return null;
    const raw = visibleText(cellEl, lang).replace(/[\u2212\u2013]/g, "-");
    const match = raw.match(/[+-]?\d+(?:\.\d+)?/);
    if (!match) return null;
    const value = Number(match[0]);
    return Number.isFinite(value) ? value : null;
  }

  function collectData() {
    const lang = i18n.lang();
    const sections = Array.from(
      document.querySelectorAll("section.ablation-study:not(.comparison-study)")
    );
    const categories = [];
    const rows = [];
    let invalidRowCount = 0;

    sections.forEach((sectionEl, secIdx) => {
      const trs = Array.from(sectionEl.querySelectorAll('tr[id^="experiment-"]'));
      if (!trs.length) return;

      const catKey = sectionEl.id || sectionEl.querySelector("h3")?.id || `cat-${secIdx}`;
      const color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length];
      const catInfo = {
        key: catKey,
        color,
        sectionEl,
        label: extractCategory(sectionEl, lang),
        count: 0,
      };

      for (const rowEl of trs) {
        if (rowEl.cells.length < 7) {
          invalidRowCount += 1;
          continue;
        }
        const trainRoot = parseFirstNumber(rowEl.cells[1], lang);
        const trainLink = parseFirstNumber(rowEl.cells[2], lang);
        const testRoot = parseFirstNumber(rowEl.cells[3], lang);
        const testLink = parseFirstNumber(rowEl.cells[4], lang);
        const sharedClips = parseFirstNumber(rowEl.cells[5], lang);
        const timeDelta = parseFirstNumber(rowEl.cells[6], lang);

        catInfo.count += 1;
        rows.push({
          id: rowEl.id,
          rowEl,
          sectionEl,
          catKey,
          color,
          category: catInfo.label,
          label: extractLabel(rowEl, lang),
          trainRoot,
          trainLink,
          testRoot,
          testLink,
          sharedClips,
          timeDelta,
        });
      }

      if (catInfo.count > 0) {
        categories.push(catInfo);
      }
    });

    return { categories, rows, invalidRowCount };
  }

  function svgEl(tag, attrs = {}, text) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function niceStep(range, targetTicks = 6) {
    const safeRange = Math.max(range, 1e-6);
    const rough = safeRange / targetTicks;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    let niceFrac = 1;
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 2.5) niceFrac = 2.5;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
    return niceFrac * pow10;
  }

  function buildDomain(values, targetTicks = 6) {
    let min = Math.min(0, ...values);
    let max = Math.max(0, ...values);
    const rawSpan = Math.max(max - min, 10);
    const pad = rawSpan * 0.1;

    min = min === 0 ? -Math.max(5, rawSpan * 0.14) : min - pad;
    max = max === 0 ? Math.max(5, rawSpan * 0.14) : max + pad;

    const step = niceStep(max - min, targetTicks);
    const dMin = Math.floor(min / step) * step;
    const dMax = Math.ceil(max / step) * step;
    const ticks = [];
    // Step safely avoiding float accumulation drift
    const count = Math.round((dMax - dMin) / step);
    for (let i = 0; i <= count; i++) {
      const val = Number((dMin + i * step).toFixed(6));
      ticks.push(val);
    }
    return { min: dMin, max: dMax, ticks };
  }

  function formatSigned(value, unit = "", decimals = 1) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    const abs = Math.abs(value).toFixed(decimals);
    return unit ? `${sign}${abs}${unit === "%" ? "%" : " " + unit}` : `${sign}${abs}`;
  }

  function formatTick(value) {
    if (Object.is(value, -0) || value === 0) return "0";
    const sign = value > 0 ? "+" : "−";
    const abs = Math.abs(value);
    return sign + (Number.isInteger(abs) ? String(abs) : abs.toFixed(1));
  }

  let selectedMetricKey = METRICS[0].key;
  let selectedCategoryKey = null;
  let flashTimer = null;
  let lastCompact = (mount.clientWidth || window.innerWidth) < 540;

  function jumpToRow(item) {
    const row = item.rowEl;
    if (!row) return;

    const details = row.closest("details");
    const wasClosed = Boolean(details && !details.open);
    if (wasClosed) {
      details.open = true;
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const runScrollAndFlash = () => {
      row.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
      if (!row.hasAttribute("tabindex")) {
        row.setAttribute("tabindex", "-1");
      }
      row.focus({ preventScroll: true });

      row.classList.remove("ablation-row-flash");
      void row.offsetWidth;
      row.classList.add("ablation-row-flash");

      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        row.classList.remove("ablation-row-flash");
      }, 2300);
    };

    if (wasClosed) {
      requestAnimationFrame(() => requestAnimationFrame(runScrollAndFlash));
    } else {
      runScrollAndFlash();
    }
  }

  function render() {
    const { categories, rows, invalidRowCount } = collectData();
    if (!rows.length && !invalidRowCount) {
      mount.replaceChildren();
      return;
    }

    if (selectedCategoryKey && !categories.some((c) => c.key === selectedCategoryKey)) {
      selectedCategoryKey = null;
    }

    const metric = METRICS.find((m) => m.key === selectedMetricKey) || METRICS[0];
    const filteredRows = selectedCategoryKey
      ? rows.filter((r) => r.catKey === selectedCategoryKey)
      : rows;

    const plottable = [];
    let skippedNoNumber = invalidRowCount;
    for (const r of filteredRows) {
      const yVal = r[metric.key];
      const xVal = r.timeDelta;
      if (xVal === null || yVal === null) {
        skippedNoNumber += 1;
      } else {
        plottable.push({ ...r, x: xVal, y: yVal });
      }
    }

    // Count line
    const visibleCats = selectedCategoryKey
      ? 1
      : new Set(plottable.map((r) => r.catKey)).size || categories.length;
    const totalCount = rows.length;
    const totalCats = categories.length;

    let countText;
    if (selectedCategoryKey) {
      countText = i18n.pick(
        `${plottable.length} 项改动 · ${visibleCats} 类（全部 ${totalCount} 项 · ${totalCats} 类）`,
        `${plottable.length} ablations · ${visibleCats} category (${totalCount} total · ${totalCats} categories)`
      );
    } else {
      countText = i18n.pick(
        `${plottable.length} 项改动 · ${visibleCats} 类`,
        `${plottable.length} ablations · ${visibleCats} categories`
      );
    }
    if (skippedNoNumber > 0) {
      countText += i18n.pick(
        ` · 跳过 ${skippedNoNumber} 项无数值`,
        ` · ${skippedNoNumber} skipped (no number)`
      );
    }

    const card = document.createElement("section");
    card.className = "ae-card";
    card.setAttribute("aria-label", i18n.pick("消融实验交互探索图", "Ablation Explorer Scatter Plot"));

    // Header
    const header = document.createElement("div");
    header.className = "ae-header";

    const titleBlock = document.createElement("div");
    titleBlock.className = "ae-title-block";

    const title = document.createElement("h3");
    title.className = "ae-title";
    title.textContent = i18n.pick(
      "消融实验全景：精度变化 vs. 训练耗时变化",
      "Ablation Landscape: Error Change vs. Training Time Change"
    );

    const countEl = document.createElement("p");
    countEl.className = "ae-count";
    countEl.textContent = countText;

    titleBlock.append(title, countEl);

    const controls = document.createElement("div");
    controls.className = "ae-controls";

    const selectId = "ae-metric-select";
    const selectLabel = document.createElement("label");
    selectLabel.className = "ae-select-label";
    selectLabel.htmlFor = selectId;
    selectLabel.textContent = i18n.pick("纵轴指标", "Y-Axis Metric");

    const select = document.createElement("select");
    select.id = selectId;
    select.className = "ae-select";
    for (const m of METRICS) {
      const opt = new Option(i18n.pick(m.zh, m.en), m.key, false, m.key === metric.key);
      select.add(opt);
    }
    select.addEventListener("change", () => {
      selectedMetricKey = select.value;
      render();
    });

    controls.append(selectLabel, select);
    header.append(titleBlock, controls);

    // Legend chips
    const legend = document.createElement("div");
    legend.className = "ae-legend";
    legend.setAttribute("role", "group");
    legend.setAttribute("aria-label", i18n.pick("按消融类别筛选", "Filter by ablation category"));

    const allChip = document.createElement("button");
    allChip.type = "button";
    allChip.className = "ae-chip";
    allChip.setAttribute("aria-pressed", String(selectedCategoryKey === null));
    allChip.append(
      Object.assign(document.createElement("span"), {
        className: "ae-chip-label",
        textContent: i18n.pick("全部类别", "All"),
      }),
      Object.assign(document.createElement("span"), {
        className: "ae-chip-count",
        textContent: String(rows.length),
      })
    );
    allChip.addEventListener("click", () => {
      if (selectedCategoryKey !== null) {
        selectedCategoryKey = null;
        render();
      }
    });
    legend.append(allChip);

    for (const cat of categories) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ae-chip";
      const isActive = selectedCategoryKey === cat.key;
      chip.setAttribute("aria-pressed", String(isActive));

      const swatch = document.createElement("span");
      swatch.className = "ae-chip-swatch";
      swatch.style.backgroundColor = cat.color;

      const labelSpan = document.createElement("span");
      labelSpan.className = "ae-chip-label";
      labelSpan.textContent = cat.label;

      const countSpan = document.createElement("span");
      countSpan.className = "ae-chip-count";
      countSpan.textContent = String(cat.count);

      chip.append(swatch, labelSpan, countSpan);
      chip.addEventListener("click", () => {
        selectedCategoryKey = isActive ? null : cat.key;
        render();
      });
      legend.append(chip);
    }

    // Plot stage
    const stage = document.createElement("div");
    stage.className = "ae-stage";

    if (!plottable.length) {
      const empty = document.createElement("p");
      empty.className = "ae-empty";
      empty.textContent = i18n.pick("当前筛选下暂无可绘制的数值点。", "No numeric points available for this selection.");
      stage.append(empty);
    } else {
      const compact = (mount.clientWidth || window.innerWidth) < 540;
      lastCompact = compact;
      const W = compact ? 420 : 780;
      const H = compact ? 330 : 420;
      const pad = compact
        ? { l: 58, r: 16, t: 14, b: 48 }
        : { l: 68, r: 22, t: 18, b: 50 };
      const plotW = W - pad.l - pad.r;
      const plotH = H - pad.t - pad.b;

      const xDom = buildDomain(
        plottable.map((d) => d.x),
        compact ? 5 : 7
      );
      const yDom = buildDomain(
        plottable.map((d) => d.y),
        compact ? 5 : 6
      );

      const sx = (v) => pad.l + ((v - xDom.min) / (xDom.max - xDom.min)) * plotW;
      const sy = (v) => pad.t + plotH - ((v - yDom.min) / (yDom.max - yDom.min)) * plotH;

      const xZero = sx(0);
      const yZero = sy(0);

      const svg = svgEl("svg", {
        viewBox: `0 0 ${W} ${H}`,
        class: "ae-svg",
        role: "img",
        "aria-label": i18n.pick(
          `消融实验散点图：横轴为训练耗时变化，纵轴为${metric.zh}`,
          `Ablation scatter plot: Training time change vs. ${metric.en}`
        ),
      });

      // Highlight ideal quadrant (x < 0, y < 0)
      if (xZero > pad.l && yZero < pad.t + plotH) {
        svg.append(
          svgEl("rect", {
            x: pad.l,
            y: yZero,
            width: Math.max(0, xZero - pad.l),
            height: Math.max(0, pad.t + plotH - yZero),
            fill: "rgba(0, 57, 200, 0.045)",
          })
        );
      }

      // Grid lines & ticks
      for (const tx of xDom.ticks) {
        const px = sx(tx);
        const isZero = tx === 0;
        svg.append(
          svgEl("line", {
            x1: px,
            y1: pad.t,
            x2: px,
            y2: pad.t + plotH,
            class: isZero ? "ae-zero-axis" : "ae-grid-line",
          })
        );
        svg.append(
          svgEl(
            "text",
            {
              x: px,
              y: pad.t + plotH + 18,
              "text-anchor": "middle",
              class: "ae-tick-text",
            },
            `${formatTick(tx)}%`
          )
        );
      }

      for (const ty of yDom.ticks) {
        const py = sy(ty);
        const isZero = ty === 0;
        svg.append(
          svgEl("line", {
            x1: pad.l,
            y1: py,
            x2: pad.l + plotW,
            y2: py,
            class: isZero ? "ae-zero-axis" : "ae-grid-line",
          })
        );
        svg.append(
          svgEl(
            "text",
            {
              x: pad.l - 8,
              y: py + 4,
              "text-anchor": "end",
              class: "ae-tick-text",
            },
            formatTick(ty)
          )
        );
      }

      // Plot frame
      svg.append(
        svgEl("rect", {
          x: pad.l,
          y: pad.t,
          width: plotW,
          height: plotH,
          class: "ae-axis-border",
        })
      );

      // Axis titles
      svg.append(
        svgEl(
          "text",
          {
            x: pad.l + plotW / 2,
            y: H - 6,
            "text-anchor": "middle",
            class: "ae-axis-title",
          },
          i18n.pick("训练耗时 Δ (%)", "Training Time Δ (%)")
        )
      );

      const yTitleX = compact ? 14 : 16;
      const yTitleY = pad.t + plotH / 2;
      svg.append(
        svgEl(
          "text",
          {
            x: yTitleX,
            y: yTitleY,
            "text-anchor": "middle",
            transform: `rotate(-90 ${yTitleX} ${yTitleY})`,
            class: "ae-axis-title",
          },
          i18n.pick(metric.axisZh, metric.axisEn)
        )
      );

      // Quadrant labels
      const qPadX = 8;
      const qPadYTop = 16;
      const qPadYBot = 8;
      svg.append(
        svgEl(
          "text",
          {
            x: pad.l + qPadX,
            y: pad.t + plotH - qPadYBot,
            "text-anchor": "start",
            class: "ae-quad-label ae-quad-label--best",
          },
          i18n.pick("↙ 更快且更准", "↙ Faster & more accurate")
        ),
        svgEl(
          "text",
          {
            x: pad.l + qPadX,
            y: pad.t + qPadYTop,
            "text-anchor": "start",
            class: "ae-quad-label",
          },
          i18n.pick("↖ 更快但误差升高", "↖ Faster, higher error")
        ),
        svgEl(
          "text",
          {
            x: pad.l + plotW - qPadX,
            y: pad.t + plotH - qPadYBot,
            "text-anchor": "end",
            class: "ae-quad-label",
          },
          i18n.pick("↘ 更慢但更准", "↘ Slower, more accurate")
        ),
        svgEl(
          "text",
          {
            x: pad.l + plotW - qPadX,
            y: pad.t + qPadYTop,
            "text-anchor": "end",
            class: "ae-quad-label ae-quad-label--worst",
          },
          i18n.pick("↗ 更慢且误差升高", "↗ Slower & higher error")
        )
      );

      // Tooltip
      const tip = document.createElement("div");
      tip.className = "ae-tooltip";
      tip.setAttribute("role", "tooltip");
      tip.hidden = true;

      function showTooltip(item, ptEl) {
        tip.replaceChildren();

        const catRow = document.createElement("div");
        catRow.className = "ae-tooltip-cat";
        const dot = document.createElement("span");
        dot.className = "ae-tooltip-dot";
        dot.style.backgroundColor = item.color;
        catRow.append(dot, document.createTextNode(item.category));

        const titleEl = document.createElement("div");
        titleEl.className = "ae-tooltip-title";
        titleEl.textContent = item.label;

        const metricsWrap = document.createElement("div");
        metricsWrap.className = "ae-tooltip-metrics";

        const yRow = document.createElement("div");
        yRow.className = "ae-tooltip-row";
        const yName = document.createElement("span");
        yName.textContent = i18n.pick(metric.zh, metric.en);
        const yVal = document.createElement("strong");
        yVal.className = item.y < 0 ? "is-good" : item.y > 0 ? "is-bad" : "";
        yVal.textContent = formatSigned(item.y, metric.unit, metric.decimals);
        yRow.append(yName, yVal);

        const xRow = document.createElement("div");
        xRow.className = "ae-tooltip-row";
        const xName = document.createElement("span");
        xName.textContent = i18n.pick("训练耗时 Δ", "Time Δ");
        const xVal = document.createElement("strong");
        xVal.className = item.x < 0 ? "is-good" : item.x > 0 ? "is-bad" : "";
        xVal.textContent = formatSigned(item.x, "%", 1);
        xRow.append(xName, xVal);

        const clipsRow = document.createElement("div");
        clipsRow.className = "ae-tooltip-row";
        const clipsName = document.createElement("span");
        clipsName.textContent = i18n.pick("共同通过轨迹", "Shared clips");
        const clipsVal = document.createElement("strong");
        clipsVal.textContent = item.sharedClips !== null ? String(item.sharedClips) : "—";
        clipsRow.append(clipsName, clipsVal);

        metricsWrap.append(yRow, xRow, clipsRow);

        const hint = document.createElement("div");
        hint.className = "ae-tooltip-hint";
        hint.textContent = i18n.pick("点击或按 Enter 定位表格行", "Click or Enter to jump to row");

        tip.append(catRow, titleEl, metricsWrap, hint);
        tip.hidden = false;

        // Position relative to stage using point bounding box (works for both mouse and keyboard focus)
        const stageRect = stage.getBoundingClientRect();
        const ptRect = ptEl.getBoundingClientRect();
        const tipRect = tip.getBoundingClientRect();

        const cx = ptRect.left - stageRect.left + ptRect.width / 2;
        const cy = ptRect.top - stageRect.top + ptRect.height / 2;

        let left = cx - tipRect.width / 2;
        const maxLeft = Math.max(8, stageRect.width - tipRect.width - 8);
        left = Math.min(Math.max(8, left), maxLeft);

        let top = cy - tipRect.height - 12;
        if (top < 4) {
          top = cy + 14;
        }

        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
      }

      function hideTooltip() {
        tip.hidden = true;
      }

      // Points
      const radius = compact ? 6 : 5.5;
      for (const item of plottable) {
        const cx = sx(item.x);
        const cy = sy(item.y);
        const ariaLabel = `${item.label} (${item.category}): ${i18n.pick(metric.zh, metric.en)} ${formatSigned(
          item.y,
          metric.unit,
          metric.decimals
        )}, ${i18n.pick("耗时 Δ", "Time Δ")} ${formatSigned(item.x, "%", 1)}`;

        const pt = svgEl("circle", {
          cx,
          cy,
          r: radius,
          fill: item.color,
          class: "ae-pt",
          tabindex: "0",
          role: "button",
          "aria-label": ariaLabel,
        });

        pt.addEventListener("pointerenter", () => showTooltip(item, pt));
        pt.addEventListener("pointerleave", hideTooltip);
        pt.addEventListener("focus", () => showTooltip(item, pt));
        pt.addEventListener("blur", hideTooltip);
        pt.addEventListener("click", () => jumpToRow(item));
        pt.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            jumpToRow(item);
          } else if (event.key === "Escape") {
            hideTooltip();
          }
        });

        svg.append(pt);
      }

      stage.append(svg, tip);
    }

    const footnote = document.createElement("p");
    footnote.className = "ae-footnote";
    footnote.textContent = i18n.pick(
      "负值表示误差降低或训练更快（红色为改善，绿色为退化）。点击或回车任意散点可展开对应证据表并高亮该行。",
      "Negative values indicate lower error or faster training (red = improvement, green = regression). Click or press Enter on any point to open its table and highlight the row."
    );

    card.append(header, legend, stage, footnote);
    mount.replaceChildren(card);
  }

  document.addEventListener("langchange", render);

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      const nowCompact = (mount.clientWidth || window.innerWidth) < 540;
      if (nowCompact !== lastCompact) {
        render();
      }
    });
    ro.observe(mount);
  }

  render();
})();
