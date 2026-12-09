"use strict";

(() => {
  function currentLang() {
    return window.MP_I18N ? window.MP_I18N.lang() : "zh";
  }

  function visibleText(el) {
    if (!el) return "";
    const lang = currentLang();
    const hiddenSel = lang === "en" ? '[lang="zh-CN"]' : '[lang="en"]';
    if (!el.querySelector(hiddenSel)) {
      return (el.innerText || el.textContent || "").trim();
    }
    const clone = el.cloneNode(true);
    clone.querySelectorAll(hiddenSel).forEach((node) => node.remove());
    return (clone.textContent || "").trim();
  }

  for (const table of document.querySelectorAll("main table")) {
    const headings = [...(table.tHead?.rows[0]?.cells || [])];
    if (!headings.length) continue;

    let original = [...table.tBodies].map((body) => ({ body, rows: [...body.rows] }));
    let sortedColumn = null;

    const ensureSnapshot = () => {
      if (sortedColumn === null) {
        const changed =
          original.some(({ body, rows }) => rows.length !== body.rows.length || rows.some((r, i) => r !== body.rows[i]));
        if (changed) {
          original = [...table.tBodies].map((body) => ({ body, rows: [...body.rows] }));
        }
        return;
      }
      // Only re-snapshot while sorted if an external script completely replaced tbody rows.
      const replaced = original.some(
        ({ body, rows }) => rows.length > 0 && rows.every((r) => r.parentNode !== body) && body.rows.length > 0
      );
      if (replaced) {
        original = [...table.tBodies].map((body) => ({ body, rows: [...body.rows] }));
        sortedColumn = null;
      }
    };

    const restore = () => {
      ensureSnapshot();
      original.forEach(({ body, rows }) => body.replaceChildren(...rows));
    };

    function cellValue(cell) {
      const explicit = cell?.dataset.sortValue;
      const raw = explicit ?? visibleText(cell);
      const text = raw.trim().replace(/,/g, "").replace(/[−–]/g, "-");
      if (!text || /^(?:—|未记录|暂无|待评估|N\/A|-)$/i.test(text)) return null;
      const fraction = text.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
      if (fraction) return +fraction[2] ? +fraction[1] / +fraction[2] : null;
      const number = text.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)/);
      return number ? Number(number[0]) : text;
    }

    function sort(column) {
      restore();
      headings.forEach((heading) => {
        heading.setAttribute("aria-sort", "none");
        delete heading.dataset.sortActive;
      });
      if (sortedColumn === column) {
        sortedColumn = null;
        return;
      }
      const heading = headings[column];
      const hText = visibleText(heading);
      const largerBetter =
        /轨迹|通过|空翻|跟踪全段|成功率|clips?|success|pass|somersault|full/i.test(hText) &&
        !/误差|RMSE|Δ|变化|耗时|error|delta|change|time|duration/i.test(hText);

      const locale = currentLang() === "en" ? "en" : "zh-CN";
      original.forEach(({ body, rows }) => {
        const dataRows = rows.filter(
          (row) => !row.classList.contains("ablation-subgroup") && row.cells.length === headings.length
        );
        if (!dataRows.length) return;
        const decorated = dataRows.map((row, index) => ({
          row,
          index,
          value: cellValue(row.cells[column]),
        }));
        decorated.sort((a, b) => {
          if (a.value === null) return b.value === null ? a.index - b.index : 1;
          if (b.value === null) return -1;
          const comparison =
            typeof a.value === "number" && typeof b.value === "number"
              ? (a.value - b.value) * (largerBetter ? -1 : 1)
              : String(a.value).localeCompare(String(b.value), locale, { numeric: true });
          return comparison || a.index - b.index;
        });
        body.replaceChildren(...decorated.map((item) => item.row));
      });
      sortedColumn = column;
      heading.setAttribute("aria-sort", largerBetter ? "descending" : "ascending");
      heading.dataset.sortActive = "true";
    }

    headings.forEach((heading, column) => {
      heading.tabIndex = 0;
      heading.classList.add("sortable-heading");
      heading.setAttribute("aria-sort", "none");
      heading.title = "点击按本列排序，再次点击恢复原顺序";
      heading.setAttribute("data-title-en", "Click to sort by this column; click again to restore");
      heading.addEventListener("click", () => sort(column));
      heading.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          sort(column);
        }
      });
    });
  }

  window.MP_I18N?.sync?.();
})();
