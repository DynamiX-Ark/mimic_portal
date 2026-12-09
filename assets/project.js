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

// Sticky Top Navbar Builder (top-level sections only, no numbering, visible-language labels)
const nav = document.querySelector("nav.toc");
const navLinksHost = nav?.querySelector(".nav-links");
let navLinks = [];
let navTargets = [];
let lastActive = -1;

function visibleHeadingLabel(heading) {
  const lang = window.MP_I18N ? window.MP_I18N.lang() : "zh";
  const spanSel = lang === "en" ? ':scope > [lang="en"]' : ':scope > [lang="zh-CN"]';
  const span = heading.querySelector(spanSel);
  let text = "";
  if (span) {
    text = span.textContent;
  } else if (lang === "en" && heading.dataset.navEn) {
    text = heading.dataset.navEn;
  } else {
    text = heading.innerText || heading.textContent;
  }
  return text.replace(/\s*[·・]?\s*\d+\s*(?:项|items?)\s*$/iu, "").replace(/\s+/g, " ").trim();
}

function buildTopNavbar() {
  if (!nav || !navLinksHost) return;
  const items = [];
  for (const heading of document.querySelectorAll("main > section > h2, main > h2")) {
    if (heading.closest(".comparison-summary-row")) continue;
    const section = heading.closest("section[id]");
    const targetId = heading.id && !section ? heading.id : section?.id || heading.id;
    if (!targetId) continue;
    const label = visibleHeadingLabel(heading);
    const link = element("a", label);
    link.href = `#${targetId}`;
    items.push(link);
  }
  navLinksHost.replaceChildren(...items);
  navLinksHost.classList.toggle("is-scrollable", navLinksHost.scrollWidth > navLinksHost.clientWidth + 1);
  navLinks = items;
  navTargets = navLinks.map((link) => document.getElementById(link.hash.slice(1)));
  lastActive = -1;
  updateScrollspy();
}

function updateScrollspy() {
  if (!navLinks.length) return;
  if (navLinksHost) {
    navLinksHost.classList.toggle("is-scrollable", navLinksHost.scrollWidth > navLinksHost.clientWidth + 1);
  }
  let active = 0;
  navTargets.forEach((target, index) => {
    if (target && target.getBoundingClientRect().top < 140) active = index;
  });
  if (active === lastActive) return;
  navLinks.forEach((link, index) => {
    const isCurrent = index === active;
    link.classList.toggle("on", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  if (navLinksHost) {
    const activeLink = navLinks[active];
    const targetLeft = activeLink.offsetLeft - (navLinksHost.clientWidth - activeLink.offsetWidth) / 2;
    if (navLinksHost.scrollWidth > navLinksHost.clientWidth) {
      navLinksHost.scrollLeft = Math.max(0, targetLeft);
    }
  }
  lastActive = active;
}

buildTopNavbar();
window.addEventListener("scroll", updateScrollspy, { passive: true });
window.addEventListener("resize", () => {
  lastActive = -1;
  updateScrollspy();
});
document.addEventListener("langchange", buildTopNavbar);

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
