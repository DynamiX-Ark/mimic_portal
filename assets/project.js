"use strict";

const report = window.REPORT;
const benchmark = report.k_branch;
const party = window.PARTYMIMIC_LUMO;
const comparison = party?.status === "complete" ? party : benchmark;
const scores = comparison.overall_scores;
const official = benchmark.official;
const recommended = benchmark.recommended;
const methodColors = { [official]: "#c62828", party_lumo: "#d6a124", [recommended]: "#2864b4" };
const { records } = report;
const nativeMetrics = benchmark.overall_scores[official].metrics;
const recommendedMetrics = benchmark.overall_scores[recommended].metrics;
const repeatPrecision = benchmark.repeat_precision;
const summaryNative = comparison === party ? scores[official].metrics : (repeatPrecision?.means[official] ?? nativeMetrics);
const summaryRecommended = comparison === party ? scores[recommended].metrics : (repeatPrecision?.means[recommended] ?? recommendedMetrics);
const digits = (value, precision = 1) => value.toFixed(precision);
const signed = (value, precision = 1) => (value > 0 ? "+" : "") + digits(value, precision);
const passed = (id) => scores[id].success + "/" + report.n_clips;

function biNode(zh, en) {
  if (window.MP_I18N) return window.MP_I18N.bi(zh, en);
  return document.createTextNode(zh);
}

function pickText(zh, en) {
  return window.MP_I18N ? window.MP_I18N.pick(zh, en) : zh;
}

function relativeChangeBi(before, after, decreaseZh, increaseZh, decreaseEn, increaseEn) {
  const ratio = 100 * (1 - after / before);
  if (ratio === 0) return biNode("持平", "unchanged");
  const absVal = digits(Math.abs(ratio)) + "%";
  const zh = (ratio > 0 ? decreaseZh : increaseZh) + " " + absVal;
  const en = (ratio > 0 ? decreaseEn : increaseEn) + " " + absVal;
  return biNode(zh, en);
}

const statAdvantage = {
  linkImprovement: summaryNative.link_pos_rmse_m - summaryRecommended.link_pos_rmse_m,
  rootImprovement: summaryNative.root_ori_rmse_rad - summaryRecommended.root_ori_rmse_rad,
  trainingReduction: records[official].seconds - records[recommended].seconds,
  rootPositionImprovement: summaryNative.root_pos_rmse_m - summaryRecommended.root_pos_rmse_m,
  gained: benchmark.recommendation.gained,
  lost: -benchmark.recommendation.lost,
};

const statBuilders = {
  linkImprovement: () => relativeChangeBi(summaryNative.link_pos_rmse_m, summaryRecommended.link_pos_rmse_m, "低", "高", "lower by", "higher by"),
  rootImprovement: () => relativeChangeBi(summaryNative.root_ori_rmse_rad, summaryRecommended.root_ori_rmse_rad, "低", "高", "lower by", "higher by"),
  rootPositionImprovement: () => relativeChangeBi(summaryNative.root_pos_rmse_m, summaryRecommended.root_pos_rmse_m, "低", "高", "lower by", "higher by"),
  trainingReduction: () => relativeChangeBi(records[official].seconds, records[recommended].seconds, "缩短", "延长", "faster by", "longer by"),
  gained: () => document.createTextNode(String(benchmark.recommendation.gained)),
  lost: () => document.createTextNode(String(benchmark.recommendation.lost)),
};

const statTone = (advantage) => (advantage > 0 ? "stat-good" : advantage < 0 ? "stat-bad" : "");

for (const item of document.querySelectorAll("[data-stat]")) {
  const key = item.dataset.stat;
  const builder = statBuilders[key];
  if (!builder) continue;
  item.replaceChildren(builder());
  const tone = statTone(statAdvantage[key]);
  if (tone) item.classList.add(tone);
}

if (comparison === party) {
  const partyRow = document.querySelector("[data-party-comparison]");
  if (partyRow) partyRow.hidden = false;
  const metrics = scores.party_lumo.metrics;
  const changes = {
    linkImprovement: [metrics.link_pos_rmse_m, summaryRecommended.link_pos_rmse_m, "低", "高", "lower by", "higher by"],
    rootPositionImprovement: [metrics.root_pos_rmse_m, summaryRecommended.root_pos_rmse_m, "低", "高", "lower by", "higher by"],
    trainingReduction: [party.party_seconds, records[recommended].seconds, "缩短", "延长", "faster by", "longer by"],
  };
  for (const item of document.querySelectorAll("[data-party-stat]")) {
    const spec = changes[item.dataset.partyStat];
    if (!spec) continue;
    const [before, after, decZh, incZh, decEn, incEn] = spec;
    item.replaceChildren(relativeChangeBi(before, after, decZh, incZh, decEn, incEn));
    const tone = statTone(before - after);
    if (tone) item.classList.add(tone);
  }
}

if (repeatPrecision && comparison !== party) {
  const basis = document.querySelector("[data-repeat-basis]");
  if (basis) {
    basis.replaceChildren(
      biNode(
        `上方误差对比使用 ${repeatPrecision.scope} 条轨迹的 ${repeatPrecision.count} 次 CPU 复评均值。耗时来自各自一次 30k 训练。`,
        `Error comparisons above use the mean of ${repeatPrecision.count} CPU re-evaluations over ${repeatPrecision.scope} clips; training time comes from a single 30k run per model.`
      )
    );
  }
  const dl = document.querySelector("[data-repeat-download]");
  if (dl) dl.hidden = false;
}

function element(tag, value, className) {
  const item = document.createElement(tag);
  item.textContent = value;
  if (className) item.className = className;
  return item;
}

function dataRow(values, rowClass) {
  const row = element("tr", "", rowClass);
  values.forEach((value, index) => {
    const cell = element("td", "", index ? "n" : "");
    cell.append(value);
    row.append(cell);
  });
  return row;
}

function metric(text, advantage, uncertain = false) {
  const value = element("span", text, statTone(advantage));
  if (uncertain) value.classList.add("stat-uncertain");
  return value;
}

const experimentId = (id) => "experiment-" + id.toLowerCase();
const models = new Map([[official, "SuperMimic"]]);
if (comparison === party) {
  models.set("party_lumo", "PartyMimic");
}

for (const el of document.querySelectorAll("[data-benchmark-models]")) {
  el.textContent = Object.keys(scores).length;
}
for (const el of document.querySelectorAll("[data-benchmark-common]")) {
  el.textContent = comparison.overall_scope;
}

const results = document.getElementById("model-results");
const metricFields = ["link_pos_rmse_m", "root_pos_rmse_m", "link_ori_rmse_rad", "root_ori_rmse_rad", "joint_rmse_rad"];
const modelValues = (read) => [...models.keys()].map(read);
models.set(recommended, "DobotMimic");

function compared(text, value, peers, lowerIsBetter) {
  const min = Math.min(...peers);
  const max = Math.max(...peers);
  const direction = value === min ? 1 : value === max ? -1 : 0;
  return metric(text, min === max ? 0 : direction * (lowerIsBetter ? 1 : -1));
}

if (results) {
  for (const [id, label] of models) {
    const { metrics } = scores[id];
    const seconds = id === "party_lumo" ? party.party_seconds : records[id].seconds;
    const timeDelta = 100 * (seconds / records[official].seconds - 1);
    const row = dataRow(
      [
        label,
        metric(id === official ? "—" : signed(timeDelta) + "%", -timeDelta),
        compared(passed(id), scores[id].success, modelValues((key) => scores[key].success), false),
        ...metricFields.map((field) => {
          const position = field.endsWith("_m");
          const value = metrics[field];
          return compared(
            position ? digits(value * 1000) : digits(value, 4),
            value,
            modelValues((key) => scores[key].metrics[field]),
            true
          );
        }),
      ],
      id === recommended ? "ours" : ""
    );
    if (id === official) row.id = experimentId(id);
    row.cells[0].style.color = methodColors[id];
    results.append(row);
  }
}

function linkedExperiment(hash) {
  if (!hash || !hash.startsWith("#experiment-")) return null;
  const target = document.getElementById(hash.slice(1));
  const appendix = target?.closest("details");
  if (appendix) appendix.open = true;
  return target;
}

document.querySelector("main")?.addEventListener("click", (event) => {
  const reference = event.target.closest("a.experiment-ref");
  if (reference) linkedExperiment(reference.hash);
});
window.addEventListener("hashchange", () => linkedExperiment(location.hash)?.scrollIntoView());
linkedExperiment(location.hash)?.scrollIntoView();

// Dual-Sidebar Chapter Index + Always-Populated Contextual "On this page" TOC
const nav = document.querySelector("nav.toc");
const navLinksHost = nav?.querySelector(".nav-links");
const pageToc = document.querySelector("aside.page-toc");
const pageTocInner = pageToc?.querySelector(".page-toc-inner");
const pageTocChapter = pageToc?.querySelector(".page-toc-chapter");
const pageTocNav = pageToc?.querySelector(".page-toc-nav");

let chapterEntries = [];
let chapterLinks = [];
let activeChapterIndex = -1;
let subLinks = [];
let subTargets = [];
let activeSubIndex = -1;

function visibleLabelFromEl(el) {
  if (!el) return "";
  const lang = window.MP_I18N ? window.MP_I18N.lang() : "zh";
  const hiddenSel = lang === "en" ? '[lang="zh-CN"]' : '[lang="en"]';
  const clone = el.cloneNode(true);
  clone.querySelectorAll(hiddenSel).forEach((n) => n.remove());
  clone.querySelectorAll("small").forEach((n) => n.remove());
  return (clone.textContent || "")
    .replace(/\s*[·・]?\s*\d+\s*(?:项|items?|clips?|motions?)\s*$/iu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function chapterHeadingLabel(id) {
  if (id === "top") return pickText("概览", "Overview");
  const el = document.getElementById(id);
  if (!el) return "";
  const heading = el.matches("h2") ? el : el.querySelector(":scope > h2");
  if (!heading) return "";
  const lang = window.MP_I18N ? window.MP_I18N.lang() : "zh";
  if (lang === "en" && !heading.querySelector('[lang="en"]') && heading.dataset.navEn) {
    return heading.dataset.navEn.trim();
  }
  return visibleLabelFromEl(heading);
}

function collectSubItems(chapterId) {
  if (chapterId === "top" || chapterId === "highlights") {
    return [
      { id: "top", level: 1, label: pickText("项目概览", "Overview") },
      { id: "hero-video", level: 2, label: pickText("同步回放演示", "Teaser Replay") },
      { id: "highlights", level: 1, label: pickText("核心结论 (TL;DR)", "Highlights (TL;DR)") },
      { id: "highlights-cards", level: 2, label: pickText("关键指标速览", "Key Metrics") },
    ].filter((item) => document.getElementById(item.id));
  }
  if (chapterId === "method") {
    return [
      { id: "dataset", level: 1, label: visibleLabelFromEl(document.getElementById("dataset-title")) },
      { id: "dataset-distribution", level: 2, label: visibleLabelFromEl(document.getElementById("dataset-distribution")) },
      { id: "dataset-categories", level: 2, label: visibleLabelFromEl(document.getElementById("dataset-categories")) },
      { id: "framework", level: 1, label: visibleLabelFromEl(document.getElementById("framework-title")) },
      { id: "framework-modules", level: 2, label: visibleLabelFromEl(document.getElementById("framework-modules")) },
      { id: "framework-training", level: 2, label: visibleLabelFromEl(document.getElementById("framework-training")) },
    ].filter((item) => item.label && document.getElementById(item.id));
  }
  if (chapterId === "results") {
    return [
      { id: "lumo-benchmark", level: 1, label: visibleLabelFromEl(document.getElementById("lumo-benchmark")) },
      { id: "sonic-comparison", level: 1, label: visibleLabelFromEl(document.getElementById("sonic-comparison")) },
      { id: "sonic-accuracy", level: 2, label: visibleLabelFromEl(document.querySelector("#sonic-accuracy > h4")) },
      { id: "sonic-replays", level: 2, label: visibleLabelFromEl(document.querySelector("#sonic-replays > h4")) },
      { id: "sonic-budget", level: 2, label: visibleLabelFromEl(document.querySelector("#sonic-budget > h4")) },
      { id: "sonic-protocol", level: 2, label: pickText("评测口径与参考来源", "Protocol & References") },
    ].filter((item) => item.label && document.getElementById(item.id));
  }
  if (chapterId === "videos") {
    return [
      { id: "videos-simple", level: 1, label: visibleLabelFromEl(document.getElementById("videos-simple")) },
      { id: "videos-basic", level: 1, label: visibleLabelFromEl(document.getElementById("videos-basic")) },
      { id: "videos-sonic-heading", level: 1, label: visibleLabelFromEl(document.getElementById("videos-sonic-heading")) },
      { id: "flip-specialists", level: 1, label: visibleLabelFromEl(document.getElementById("flip-specialists")) },
    ].filter((item) => item.label && document.getElementById(item.id));
  }
  if (chapterId === "supermimic") {
    const items = [];
    if (document.getElementById("ablation-explorer")) {
      items.push({ id: "ablation-explorer", level: 1, label: pickText("消融实验全景图", "Ablation Explorer") });
    }
    for (const h3 of document.querySelectorAll("section.ablation-study:not(.comparison-study) > h3[id]")) {
      items.push({ id: h3.id, level: 1, label: visibleLabelFromEl(h3) });
    }
    return items;
  }
  if (chapterId === "recipe") {
    return [...document.querySelectorAll("#recipe .direction-card[id]")].map((card) => ({
      id: card.id,
      level: 1,
      label: visibleLabelFromEl(card.querySelector('strong[id^="direction-title-"]')),
    })).filter((item) => item.label);
  }
  if (chapterId === "robustness") {
    return [
      { id: "robustness-motion", level: 1, label: visibleLabelFromEl(document.getElementById("robustness-motion")) },
      { id: "robustness-push", level: 1, label: visibleLabelFromEl(document.getElementById("robustness-push")) },
    ].filter((item) => item.label && document.getElementById(item.id));
  }
  if (chapterId === "use") {
    return [
      { id: "use-references", level: 1, label: pickText("开源基座与对照基准", "Baselines & Benchmarks") },
      { id: "use-scope", level: 1, label: pickText("实验边界与声明", "Scope & Disclaimer") },
    ].filter((item) => document.getElementById(item.id));
  }
  return [];
}

const CHAPTER_GROUPS = [
  {
    zh: "概览与评测",
    en: "Overview & Results",
    ids: ["top", "highlights", "method", "results", "videos"],
  },
  {
    zh: "系统消融与拓展",
    en: "Ablations & Extensions",
    ids: ["supermimic", "recipe", "robustness", "use"],
  },
];

function keepVisibleInScroller(scroller, child) {
  if (!scroller || !child) return;
  const scRect = scroller.getBoundingClientRect();
  const chRect = child.getBoundingClientRect();
  if (chRect.top < scRect.top + 36) {
    scroller.scrollTop += chRect.top - scRect.top - 48;
  } else if (chRect.bottom > scRect.bottom - 16) {
    scroller.scrollTop += chRect.bottom - scRect.bottom + 24;
  }
}

function renderRightToc(chapter) {
  if (!pageToc || !pageTocInner || !pageTocChapter || !pageTocNav) return;
  if (!chapter) {
    pageTocInner.hidden = true;
    pageTocNav.replaceChildren();
    subLinks = [];
    subTargets = [];
    activeSubIndex = -1;
    return;
  }
  const items = chapter.subItems;
  pageTocChapter.textContent = chapter.id === "top" || chapter.id === "highlights"
    ? pickText("概览与核心结论", "Overview & Highlights")
    : chapter.label;
  if (!items.length) {
    pageTocInner.hidden = true;
    pageTocNav.replaceChildren();
    subLinks = [];
    subTargets = [];
    activeSubIndex = -1;
    return;
  }
  const nodes = items.map((item) => {
    const a = element("a", item.label, item.level === 2 ? "toc-l2" : "toc-l1");
    a.href = `#${item.id}`;
    return a;
  });
  pageTocNav.replaceChildren(...nodes);
  pageTocInner.hidden = false;
  subLinks = nodes;
  subTargets = items.map((item) => document.getElementById(item.id));
  activeSubIndex = -1;
}

function updateRightScrollspy() {
  if (!subLinks.length || !pageToc) return;
  let active = 0;
  subTargets.forEach((target, idx) => {
    if (target && target.getBoundingClientRect().top < 150) active = idx;
  });
  if (active === activeSubIndex) return;
  subLinks.forEach((link, idx) => {
    const isCurrent = idx === active;
    link.classList.toggle("on", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  keepVisibleInScroller(pageToc, subLinks[active]);
  activeSubIndex = active;
}

function buildNavigation() {
  if (!nav || !navLinksHost) return;
  const nodes = [];
  chapterEntries = [];
  chapterLinks = [];

  for (const group of CHAPTER_GROUPS) {
    const groupLabel = element("div", pickText(group.zh, group.en), "toc-group-label");
    nodes.push(groupLabel);
    for (const id of group.ids) {
      const target = document.getElementById(id);
      if (!target) continue;
      const label = chapterHeadingLabel(id);
      const link = element("a", label);
      link.href = `#${id}`;
      nodes.push(link);
      chapterLinks.push(link);
      chapterEntries.push({
        id,
        label,
        target,
        subItems: collectSubItems(id),
      });
    }
  }

  navLinksHost.replaceChildren(...nodes);
  activeChapterIndex = -1;
  updateScrollspy(true);
}

const mobileLayout = matchMedia("(max-width: 959px)");

function updateScrollspy(forceRenderRight = false) {
  if (!chapterLinks.length) return;
  if (navLinksHost) {
    navLinksHost.classList.toggle(
      "is-scrollable",
      mobileLayout.matches && navLinksHost.scrollWidth > navLinksHost.clientWidth + 1
    );
  }
  const threshold = mobileLayout.matches ? 140 : 150;
  let active = 0;
  chapterEntries.forEach((entry, index) => {
    if (entry.target.getBoundingClientRect().top < threshold) active = index;
  });

  if (active !== activeChapterIndex || forceRenderRight) {
    chapterLinks.forEach((link, index) => {
      const isCurrent = index === active;
      link.classList.toggle("on", isCurrent);
      if (isCurrent) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    if (mobileLayout.matches && navLinksHost && navLinksHost.scrollWidth > navLinksHost.clientWidth) {
      const activeLink = chapterLinks[active];
      const targetLeft = activeLink.offsetLeft - (navLinksHost.clientWidth - activeLink.offsetWidth) / 2;
      navLinksHost.scrollLeft = Math.max(0, targetLeft);
    } else if (!mobileLayout.matches) {
      keepVisibleInScroller(nav, chapterLinks[active]);
    }
    const prevId = chapterEntries[activeChapterIndex]?.id;
    const nextId = chapterEntries[active]?.id;
    const sameLandingGroup = (prevId === "top" || prevId === "highlights") && (nextId === "top" || nextId === "highlights");
    activeChapterIndex = active;
    if (forceRenderRight || !sameLandingGroup) {
      renderRightToc(chapterEntries[active]);
    }
  }
  updateRightScrollspy();
}

buildNavigation();
window.addEventListener("scroll", () => updateScrollspy(false), { passive: true });
window.addEventListener("resize", () => updateScrollspy(true));
mobileLayout.addEventListener("change", () => updateScrollspy(true));
document.addEventListener("langchange", buildNavigation);

function revealExperimentTarget() {
  const id = location.hash.slice(1);
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;
  for (let parent = target.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === "DETAILS") parent.open = true;
  }
}
window.addEventListener("hashchange", revealExperimentTarget);
revealExperimentTarget();
