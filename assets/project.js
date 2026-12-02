"use strict";

const report = window.REPORT;
const benchmark = report.k_branch;
const party = window.PARTYMIMIC_LUMO;
const comparison = party?.status === "complete" ? party : benchmark;
const scores = comparison.overall_scores;
const official = benchmark.official;
const recommended = benchmark.recommended;
const methodColors = {[official]:"#c62828",party_lumo:"#d6a124",[recommended]:"#2864b4"};
const {records} = report;
const nativeMetrics = benchmark.overall_scores[official].metrics;
const recommendedMetrics = benchmark.overall_scores[recommended].metrics;
const repeatPrecision = benchmark.repeat_precision;
const summaryNative = comparison === party ? scores[official].metrics : (repeatPrecision?.means[official] ?? nativeMetrics);
const summaryRecommended = comparison === party ? scores[recommended].metrics : (repeatPrecision?.means[recommended] ?? recommendedMetrics);
const digits = (value, precision = 1) => value.toFixed(precision);
const signed = (value, precision = 1) => (value > 0 ? "+" : "") + digits(value, precision);
const passed = (id) => scores[id].success + "/" + report.n_clips;
function relativeChange(before, after, decrease, increase) {
  const ratio = 100 * (1 - after / before);
  if (ratio === 0) return "持平";
  return (ratio > 0 ? decrease : increase) + " " + digits(Math.abs(ratio)) + "%";
}

const improvement = (field) => relativeChange(summaryNative[field], summaryRecommended[field], "低", "高");
const statTone = (advantage) => advantage > 0 ? "stat-good" : advantage < 0 ? "stat-bad" : "";
const timeGain = records[official].seconds - records[recommended].seconds;
const linkGain = summaryNative.link_pos_rmse_m - summaryRecommended.link_pos_rmse_m;
const rootGain = summaryNative.root_ori_rmse_rad - summaryRecommended.root_ori_rmse_rad;

const stats = {
  linkImprovement: improvement("link_pos_rmse_m"),
  rootImprovement: improvement("root_ori_rmse_rad"),
  rootPositionImprovement: improvement("root_pos_rmse_m"),
  trainingReduction: relativeChange(records[official].seconds, records[recommended].seconds, "缩短", "延长"),
  gained: benchmark.recommendation.gained,
  lost: benchmark.recommendation.lost,
};
const statAdvantage = {
  linkImprovement: linkGain, rootImprovement: rootGain, trainingReduction: timeGain,
  rootPositionImprovement: summaryNative.root_pos_rmse_m - summaryRecommended.root_pos_rmse_m,
  gained: benchmark.recommendation.gained, lost: -benchmark.recommendation.lost,
};
for (const item of document.querySelectorAll("[data-stat]")) {
  const key = item.dataset.stat;
  item.textContent = stats[key];
  const tone = statTone(statAdvantage[key]);
  if (tone) item.classList.add(tone);
}
if (comparison === party) {
  document.querySelector("[data-party-comparison]").hidden = false;
  const metrics = scores.party_lumo.metrics;
  const changes = {
    linkImprovement: [metrics.link_pos_rmse_m, summaryRecommended.link_pos_rmse_m, "低", "高"],
    rootPositionImprovement: [metrics.root_pos_rmse_m, summaryRecommended.root_pos_rmse_m, "低", "高"],
    trainingReduction: [party.party_seconds, records[recommended].seconds, "缩短", "延长"],
  };
  for (const item of document.querySelectorAll("[data-party-stat]")) {
    const [before, after, decrease, increase] = changes[item.dataset.partyStat];
    item.textContent = relativeChange(before, after, decrease, increase);
    const tone = statTone(before - after);
    if (tone) item.classList.add(tone);
  }
}
if (repeatPrecision && comparison !== party) {
  document.querySelector("[data-repeat-basis]").textContent =
    `上方误差对比使用 ${repeatPrecision.scope} 条轨迹的 ${repeatPrecision.count} 次 CPU 复评均值。耗时来自各自一次 30k 训练。`;
  document.querySelector("[data-repeat-download]").hidden = false;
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

function coverageChange(gained, lost, verbose = false) {
  const values = document.createDocumentFragment();
  if (verbose && !gained && !lost) {
    values.append("通过动作相同");
  } else {
    values.append(metric(verbose ? `新增 ${gained} 条` : `+${gained}`, gained),
      verbose ? "，" : " / ", metric(verbose ? `丢失 ${lost} 条` : `−${lost}`, -lost));
  }
  return values;
}

const experimentId = (id) => "experiment-" + id.toLowerCase();
const models = new Map([
  [official, "SuperMimic"],
]);
if (comparison === party) {
  models.set("party_lumo", "PartyMimic");
}
document.querySelector("[data-benchmark-models]").textContent = Object.keys(scores).length;
document.querySelector("[data-benchmark-common]").textContent = comparison.overall_scope;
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
for (const [id, label] of models) {
  const {metrics} = scores[id];
  const seconds = id === "party_lumo" ? party.party_seconds : records[id].seconds;
  const timeDelta = 100 * (seconds / records[official].seconds - 1);
  const row = dataRow([label,
    metric(id === official ? "—" : signed(timeDelta) + "%", -timeDelta),
    compared(passed(id), scores[id].success, modelValues((key) => scores[key].success), false),
    ...metricFields.map((field) => {
      const position = field.endsWith("_m");
      const value = metrics[field];
      return compared(position ? digits(value * 1000) : digits(value, 4), value,
        modelValues((key) => scores[key].metrics[field]), true);
    })],
    id === recommended ? "ours" : "");
  if (id === official) row.id = experimentId(id);
  row.cells[0].style.color=methodColors[id];
  results.append(row);
}

function linkedExperiment(hash) {
  if (!hash.startsWith("#experiment-")) return null;
  const target = document.getElementById(hash.slice(1));
  const appendix = target?.closest("details");
  if (appendix) appendix.open = true;
  return target;
}

document.querySelector("main").addEventListener("click", (event) => {
  const reference = event.target.closest("a.experiment-ref");
  if (reference) linkedExperiment(reference.hash);
});
window.addEventListener("hashchange", () => linkedExperiment(location.hash)?.scrollIntoView());
linkedExperiment(location.hash)?.scrollIntoView();

const nav = document.querySelector("nav.toc");
// Keep the contents aligned with generated report sections and their actual titles.
const contentsBrand = nav.querySelector(".brand").cloneNode(true);
nav.replaceChildren(contentsBrand);
const overviewLink = element("a", "概览");
overviewLink.href = "#top";
nav.append(overviewLink);
let contentsSection = "section";
let contentsChapter = 0;
let contentsSubsection = 0;
for (const heading of document.querySelectorAll("main h2, main h3")) {
  if (heading.closest(".comparison-summary-row")) continue;
  const topLevel = heading.tagName === "H2";
  let targetId = heading.id;
  if (topLevel) {
    contentsChapter += 1;
    targetId ||= heading.closest("section[id]")?.id;
    contentsSection = targetId || `section-${nav.children.length}`;
    contentsSubsection = 0;
  } else {
    contentsSubsection += 1;
  }
  if (!targetId) {
    targetId = topLevel ? contentsSection : `${contentsSection}-sub-${contentsSubsection}`;
    heading.id = targetId;
  }
  const number = topLevel ? `${contentsChapter}.` : `${contentsChapter}.${contentsSubsection}`;
  heading.querySelector(":scope > .section-number")?.remove();
  heading.prepend(element("span", `${number} `, "section-number"));
  const link = element("a", heading.textContent.replace(/\s*[·・]?\s*\d+\s*项\s*$/u, "").replace(/\s+/g, " ").trim(), topLevel ? "" : "sub");
  const label = link.textContent.slice(number.length).trim();
  link.replaceChildren(element("span", number, "toc-number"), element("span", label, "toc-label"));
  link.href = `#${targetId}`;
  nav.append(link);
}

const links = Array.from(nav.querySelectorAll("a[href^='#']"));
const targets = links.map((link) => document.getElementById(link.hash.slice(1)));
const compact = matchMedia("(max-width: 1179px)");
let last = -1;

function updateContents() {
  let active = 0;
  targets.forEach((target, index) => {
    if (target.getBoundingClientRect().top < 140) active = index;
  });
  if (compact.matches) {
    while (active > 0 && links[active].classList.contains("sub")) active--;
  }
  if (active === last) return;
  links.forEach((link, index) => {
    link.classList.toggle("on", index === active);
    if (index === active && !link.classList.contains("brand")) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  if (compact.matches) {
    const link = links[active];
    nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
  }
  last = active;
}

compact.addEventListener("change", () => { last = -1; updateContents(); });
window.addEventListener("scroll", updateContents, {passive: true});
updateContents();

function revealExperimentTarget(){
 const target = document.getElementById(location.hash.slice(1));
 if (!target) return;
 for (let parent = target.parentElement; parent; parent = parent.parentElement) {
  if (parent.tagName === "DETAILS") parent.open = true;
 }
}
window.addEventListener("hashchange", revealExperimentTarget);
revealExperimentTarget();
