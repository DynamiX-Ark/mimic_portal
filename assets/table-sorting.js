'use strict';
for (const table of document.querySelectorAll('main table')) {
 const headings = [...(table.tHead?.rows[0]?.cells || [])];
 if (!headings.length) continue;
 const original = [...table.tBodies].map(body => ({body, rows: [...body.rows]}));
 let sortedColumn = null;
 const restore = () => original.forEach(({body, rows}) => body.replaceChildren(...rows));
 function value(cell) {
  const explicit = cell?.dataset.sortValue;
  const text = (explicit ?? cell?.textContent ?? '').trim().replace(/,/g, '').replace(/[−–]/g, '-');
  if (!text || /^(?:—|未记录|暂无|待评估)/.test(text)) return null;
  const fraction = text.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (fraction) return +fraction[2] ? +fraction[1] / +fraction[2] : null;
  const number = text.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)/);
  return number ? Number(number[0]) : text;
 }
 function sort(column) {
  restore();
  headings.forEach(heading => { heading.setAttribute('aria-sort', 'none'); delete heading.dataset.sortActive; });
  if (sortedColumn === column) { sortedColumn = null; return; }
  const heading = headings[column];
  const largerBetter = /轨迹|通过|空翻|跟踪全段|成功率/.test(heading.textContent) && !/误差|RMSE|Δ|变化|耗时/.test(heading.textContent);
  original.forEach(({body, rows}) => {
   const dataRows = rows.filter(row => !row.classList.contains('ablation-subgroup') && row.cells.length === headings.length);
   if (!dataRows.length) return;
   const decorated = dataRows.map((row, index) => ({row, index, value: value(row.cells[column])}));
   decorated.sort((a, b) => {
    if (a.value === null) return b.value === null ? a.index - b.index : 1;
    if (b.value === null) return -1;
    const comparison = typeof a.value === 'number' && typeof b.value === 'number'
     ? (a.value - b.value) * (largerBetter ? -1 : 1)
     : String(a.value).localeCompare(String(b.value), 'zh-CN', {numeric: true});
    return comparison || a.index - b.index;
   });
   body.replaceChildren(...decorated.map(item => item.row));
  });
  sortedColumn = column;
  heading.setAttribute('aria-sort', largerBetter ? 'descending' : 'ascending');
  heading.dataset.sortActive = 'true';
 }
 headings.forEach((heading, column) => {
  heading.tabIndex = 0;
  heading.classList.add('sortable-heading');
  heading.setAttribute('aria-sort', 'none');
  heading.title = '点击按本列排序，再次点击恢复原顺序';
  heading.addEventListener('click', () => sort(column));
  heading.addEventListener('keydown', event => {
   if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); sort(column); }
  });
 });
}
