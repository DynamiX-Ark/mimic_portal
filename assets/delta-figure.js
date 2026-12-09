"use strict";

(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const COLORS = {
    good: "#b71c1c",
    bad: "#267758",
    neutral: "#52647a",
    legend: "#4d647a",
    spine: "#64748b",
    grid: "#dbe4f0",
    separator: "#94a3b8",
  };

  let figureCounter = 0;

  function svgEl(tag, attrs = {}, text) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function resolvePair(value, fallbackEn) {
    if (value && typeof value === "object" && ("zh" in value || "en" in value)) {
      return {
        zh: String(value.zh ?? value.en ?? ""),
        en: String(value.en ?? value.zh ?? ""),
      };
    }
    const zh = String(value ?? "");
    const en = fallbackEn !== undefined ? String(fallbackEn) : zh;
    return { zh, en };
  }

  function biSpan(pair) {
    if (window.MP_I18N && typeof window.MP_I18N.bi === "function") {
      return window.MP_I18N.bi(pair.zh, pair.en);
    }
    const span = document.createElement("span");
    span.textContent = pair.zh;
    return span;
  }

  function normalizePattern(raw, index) {
    const defaults = ["solid", "stripe-fwd", "stripe-bwd", "dots", "cross"];
    if (!raw) return defaults[index % defaults.length];
    const key = String(raw).toLowerCase();
    if (key === "solid") return "solid";
    if (key === "stripe-fwd" || key === "hatch-fwd" || key === "diag-fwd" || key === "forward" || key === "slash") {
      return "stripe-fwd";
    }
    if (key === "stripe-bwd" || key === "hatch-bwd" || key === "diag-bwd" || key === "backward" || key === "backslash") {
      return "stripe-bwd";
    }
    if (key === "dots" || key === "dot" || key === "polka") return "dots";
    if (key === "cross" || key === "crosshatch") return "cross";
    return defaults[index % defaults.length];
  }

  function createPatternDef(id, patternType, fillHex) {
    if (patternType === "solid") return null;

    if (patternType === "stripe-fwd" || patternType === "stripe-bwd") {
      const angle = patternType === "stripe-fwd" ? 45 : -45;
      const pat = svgEl("pattern", {
        id,
        width: 7,
        height: 7,
        patternUnits: "userSpaceOnUse",
        patternTransform: `rotate(${angle})`,
      });
      pat.append(svgEl("rect", { width: 7, height: 7, fill: fillHex }));
      pat.append(svgEl("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "#ffffff", "stroke-width": 2.1 }));
      return pat;
    }

    if (patternType === "dots") {
      const pat = svgEl("pattern", {
        id,
        width: 7,
        height: 7,
        patternUnits: "userSpaceOnUse",
      });
      pat.append(svgEl("rect", { width: 7, height: 7, fill: fillHex }));
      pat.append(svgEl("circle", { cx: 1.8, cy: 1.8, r: 1.35, fill: "#ffffff" }));
      pat.append(svgEl("circle", { cx: 5.3, cy: 5.3, r: 1.35, fill: "#ffffff" }));
      return pat;
    }

    if (patternType === "cross") {
      const pat = svgEl("pattern", {
        id,
        width: 7,
        height: 7,
        patternUnits: "userSpaceOnUse",
        patternTransform: "rotate(45)",
      });
      pat.append(svgEl("rect", { width: 7, height: 7, fill: fillHex }));
      pat.append(svgEl("line", { x1: 3.5, y1: 0, x2: 3.5, y2: 7, stroke: "#ffffff", "stroke-width": 1.6 }));
      pat.append(svgEl("line", { x1: 0, y1: 3.5, x2: 7, y2: 3.5, stroke: "#ffffff", "stroke-width": 1.6 }));
      return pat;
    }

    return null;
  }

  function formatDelta(value, decimalsOpt) {
    if (!Number.isFinite(value) || Math.abs(value) < 0.005) return "0.0%";
    const abs = Math.abs(value);
    const decimals =
      decimalsOpt !== undefined ? decimalsOpt : abs > 99.9 && abs < 100 ? 2 : 1;
    const sign = value > 0 ? "+" : "-";
    return `${sign}${abs.toFixed(decimals)}%`;
  }

  function wrapLabel(text, maxUnits) {
    const str = String(text || "").trim();
    if (!str) return [""];

    const charUnits = (ch) => (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1.7 : 1);
    const totalUnits = (s) => [...s].reduce((sum, ch) => sum + charUnits(ch), 0);

    if (totalUnits(str) <= maxUnits) return [str];

    // Prefer splitting cleanly around separators if present
    const sepCandidates = [" / ", " · ", " (", " "];
    for (const sep of sepCandidates) {
      const idx = str.lastIndexOf(sep);
      if (idx > 0) {
        const left = str.slice(0, idx + (sep === " (" ? 0 : sep.trimEnd().length)).trim();
        const right = str.slice(idx + (sep === " (" ? 1 : sep.length)).trim();
        if (left && right && totalUnits(left) <= maxUnits * 1.1 && totalUnits(right) <= maxUnits * 1.1) {
          return [left, right];
        }
      }
    }

    // Fallback: split by units
    let acc = 0;
    let splitAt = str.length;
    const chars = [...str];
    for (let i = 0; i < chars.length; i++) {
      acc += charUnits(chars[i]);
      if (acc >= maxUnits * 0.85) {
        splitAt = i + 1;
        break;
      }
    }
    const line1 = chars.slice(0, splitAt).join("").trim();
    const line2 = chars.slice(splitAt).join("").trim();
    return line2 ? [line1, line2] : [line1];
  }

  function appendWrappedText(parent, pair, x, centerY, maxUnits) {
    const entries = [
      { lang: "zh-CN", text: pair.zh },
      { lang: "en", text: pair.en },
    ];
    for (const entry of entries) {
      const lines = wrapLabel(entry.text, maxUnits);
      const lineHeight = 15;
      const startY = centerY - ((lines.length - 1) * lineHeight) / 2 + 4;
      const textEl = svgEl("text", {
        x,
        y: startY,
        "text-anchor": "end",
        class: "delta-group-label",
        lang: entry.lang,
      });
      if (lines.length === 1) {
        textEl.textContent = lines[0];
      } else {
        lines.forEach((line, idx) => {
          textEl.append(
            svgEl(
              "tspan",
              {
                x,
                dy: idx === 0 ? 0 : lineHeight,
              },
              line
            )
          );
        });
      }
      parent.append(textEl);
    }
  }

  function computeScale(values) {
    const minVal = Math.min(0, ...values);
    const maxVal = Math.max(0, ...values);
    const span = Math.max(10, maxVal - minVal);
    const candidates = [1, 2, 5, 10, 20, 25, 50];
    let step = 20;
    for (const c of candidates) {
      if (span / c <= 6.5) {
        step = c;
        break;
      }
    }

    let domainMin = minVal < 0 ? Math.min(Math.floor(minVal / step) * step, minVal - span * 0.16) : -step * 0.25;
    let domainMax = maxVal > 0 ? Math.max(Math.ceil(maxVal / step) * step, maxVal + span * 0.16) : step * 0.28;

    // Guarantee extra padding around extreme negative labels like -99.99%
    if (minVal < -80) {
      domainMin = Math.min(domainMin, minVal - 16);
    }
    if (maxVal > 80) {
      domainMax = Math.max(domainMax, maxVal + 16);
    }

    const ticks = [];
    const firstTick = Math.ceil((domainMin + 1e-6) / step) * step;
    for (let t = firstTick; t <= domainMax - 1e-6; t += step) {
      ticks.push(Math.round(t));
    }
    if (!ticks.includes(0)) ticks.push(0);
    ticks.sort((a, b) => a - b);

    return { domainMin, domainMax, ticks };
  }

  function renderDeltaFigure(mount, spec) {
    const host = typeof mount === "string" ? document.querySelector(mount) : mount;
    if (!host || !spec || !Array.isArray(spec.groups) || !spec.groups.length) return null;

    figureCounter += 1;
    const uid = `delta-fig-${figureCounter}`;

    const metrics = (spec.metrics || []).map((m, idx) => ({
      key: m.key,
      pair: resolvePair(m.label, m.label_en),
      pattern: normalizePattern(m.pattern, idx),
    }));
    const metricMap = new Map(metrics.map((m) => [m.key, m]));

    const groups = spec.groups.map((g) => ({
      pair: resolvePair(g.label, g.label_en),
      bars: (g.bars || []).filter((b) => Number.isFinite(Number(b.value))),
    }));

    const allValues = groups.flatMap((g) => g.bars.map((b) => Number(b.value)));
    const { domainMin, domainMax, ticks } = computeScale(allValues);

    const W = 740;
    const padL = 172;
    const padR = 24;
    const padT = 8;
    const padB = 48;
    const plotW = W - padL - padR;

    const maxBars = Math.max(1, ...groups.map((g) => g.bars.length));
    const barH = maxBars === 1 ? 22 : maxBars === 2 ? 17 : 13;
    const barGap = maxBars === 1 ? 0 : 4;
    const groupPadY = maxBars === 1 ? 14 : 12;

    const groupLayouts = [];
    let curY = padT;
    for (const g of groups) {
      const count = Math.max(1, g.bars.length);
      const innerH = count * barH + Math.max(0, count - 1) * barGap;
      const rowH = innerH + 2 * groupPadY;
      groupLayouts.push({
        group: g,
        yTop: curY,
        yBottom: curY + rowH,
        yCenter: curY + rowH / 2,
        innerTop: curY + groupPadY,
      });
      curY += rowH;
    }

    const plotH = curY - padT;
    const H = padT + plotH + padB;
    const sx = (v) => padL + ((v - domainMin) / (domainMax - domainMin)) * plotW;
    const zeroX = sx(0);

    const card = document.createElement("div");
    card.className = "delta-figure-card";

    // Top legend
    const legend = document.createElement("div");
    legend.className = "delta-figure-legend";
    legend.setAttribute("role", "list");

    const usedPatterns = new Set();
    for (const m of metrics) {
      usedPatterns.add(m.pattern);
      const item = document.createElement("span");
      item.className = "delta-legend-item";
      item.setAttribute("role", "listitem");

      const sw = svgEl("svg", {
        viewBox: "0 0 28 10",
        class: "delta-legend-swatch",
        "aria-hidden": "true",
      });
      if (m.pattern === "solid") {
        sw.append(svgEl("rect", { x: 0, y: 0, width: 28, height: 10, fill: COLORS.legend }));
      } else {
        const defs = svgEl("defs");
        const patId = `${uid}-leg-${m.pattern}`;
        const patDef = createPatternDef(patId, m.pattern, COLORS.legend);
        if (patDef) defs.append(patDef);
        sw.append(defs);
        sw.append(svgEl("rect", { x: 0, y: 0, width: 28, height: 10, fill: `url(#${patId})` }));
      }

      item.append(sw, biSpan(m.pair));
      legend.append(item);
    }

    // Chart SVG
    const ariaPair = resolvePair(
      spec.ariaLabel || "相对变化水平分组柱状图",
      spec.ariaLabel_en || "Horizontal grouped bar chart of relative changes"
    );
    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "delta-figure-svg",
      role: "img",
      "aria-label": ariaPair.zh,
      "data-aria-label-en": ariaPair.en,
    });

    const defs = svgEl("defs");
    for (const patternType of usedPatterns) {
      if (patternType === "solid") continue;
      for (const tone of ["good", "bad"]) {
        const pat = createPatternDef(`${uid}-${patternType}-${tone}`, patternType, COLORS[tone]);
        if (pat) defs.append(pat);
      }
    }
    svg.append(defs);

    // Vertical gridlines & bottom ticks
    for (const t of ticks) {
      const tx = sx(t);
      svg.append(
        svgEl("line", {
          x1: tx,
          y1: padT,
          x2: tx,
          y2: padT + plotH,
          stroke: t === 0 ? "#cbd5e1" : COLORS.grid,
          "stroke-width": t === 0 ? 1.15 : 0.9,
        })
      );
      svg.append(
        svgEl("line", {
          x1: tx,
          y1: padT + plotH,
          x2: tx,
          y2: padT + plotH + 4,
          stroke: COLORS.spine,
          "stroke-width": 1,
        })
      );
      svg.append(
        svgEl(
          "text",
          {
            x: tx,
            y: padT + plotH + 17,
            "text-anchor": "middle",
            class: "delta-axis-tick",
          },
          `${t}%`
        )
      );
    }

    // Group rows, dashed separators, y-axis ticks, labels, and bars
    groupLayouts.forEach((layout, gIdx) => {
      if (gIdx > 0) {
        svg.append(
          svgEl("line", {
            x1: padL,
            y1: layout.yTop,
            x2: W - padR,
            y2: layout.yTop,
            stroke: COLORS.separator,
            "stroke-width": 1,
            "stroke-dasharray": "4 4",
          })
        );
      }

      // Y-axis tick mark
      svg.append(
        svgEl("line", {
          x1: padL - 4,
          y1: layout.yCenter,
          x2: padL,
          y2: layout.yCenter,
          stroke: COLORS.spine,
          "stroke-width": 1,
        })
      );

      // Bilingual wrapped group label
      appendWrappedText(svg, layout.group.pair, padL - 10, layout.yCenter, 22);

      // Bars inside group
      layout.group.bars.forEach((bar, bIdx) => {
        const val = Number(bar.value);
        const mInfo = metricMap.get(bar.metric);
        const patternType = mInfo ? mInfo.pattern : normalizePattern(null, bIdx);
        const tone = val < 0 ? "good" : val > 0 ? "bad" : "neutral";
        const barY = layout.innerTop + bIdx * (barH + barGap);

        const vx = sx(val);
        const rectX = Math.min(zeroX, vx);
        const rectW = Math.max(Math.abs(vx - zeroX), val === 0 ? 1.5 : 2);
        const fill =
          tone === "neutral" || patternType === "solid"
            ? COLORS[tone]
            : `url(#${uid}-${patternType}-${tone})`;

        const rect = svgEl("rect", {
          x: rectX,
          y: barY,
          width: rectW,
          height: barH,
          fill,
          class: "delta-bar",
        });
        const metricLabel = mInfo ? `${mInfo.pair.zh} / ${mInfo.pair.en}` : bar.metric;
        rect.append(svgEl("title", {}, `${layout.group.pair.zh} · ${metricLabel}: ${formatDelta(val, spec.decimals)}`));
        svg.append(rect);

        const labelText = formatDelta(val, spec.decimals);
        const isNeg = val < 0;
        const labelX = isNeg ? rectX - 6 : rectX + rectW + 6;
        svg.append(
          svgEl(
            "text",
            {
              x: labelX,
              y: barY + barH / 2 + 4,
              "text-anchor": isNeg ? "end" : "start",
              class: `delta-value-label delta-value-label--${tone}`,
            },
            labelText
          )
        );
      });
    });

    // Axis spines (drawn on top of gridlines)
    svg.append(
      svgEl("line", {
        x1: padL,
        y1: padT,
        x2: padL,
        y2: padT + plotH,
        stroke: COLORS.spine,
        "stroke-width": 1.1,
      })
    );
    svg.append(
      svgEl("line", {
        x1: padL,
        y1: padT + plotH,
        x2: W - padR,
        y2: padT + plotH,
        stroke: COLORS.spine,
        "stroke-width": 1.1,
      })
    );

    // X-axis caption
    const captionPair = resolvePair(
      spec.caption || "相对变化 · 负值为改善，正值为退化",
      spec.caption_en || "Relative change · negative = improvement, positive = regression"
    );
    const captionX = padL + plotW / 2;
    const captionY = padT + plotH + 38;
    svg.append(
      svgEl(
        "text",
        {
          x: captionX,
          y: captionY,
          "text-anchor": "middle",
          class: "delta-axis-caption",
          lang: "zh-CN",
        },
        captionPair.zh
      )
    );
    svg.append(
      svgEl(
        "text",
        {
          x: captionX,
          y: captionY,
          "text-anchor": "middle",
          class: "delta-axis-caption",
          lang: "en",
        },
        captionPair.en
      )
    );

    card.append(legend, svg);
    host.replaceChildren(card);
    if (window.MP_I18N && typeof window.MP_I18N.sync === "function") {
      window.MP_I18N.sync();
    }
    return card;
  }

  window.renderDeltaFigure = renderDeltaFigure;
})();
