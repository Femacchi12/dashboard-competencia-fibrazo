(() => {
  "use strict";

  const preferredOrder = ["Periodo_Label", "Grupo_Operador", "Ciudad", "Tecnologia", "Precio_Min_COP", "Precio_Max_COP", "Velocidad_Min_Mbps", "Velocidad_Max_Mbps"];
  const stickyKeys = ["Periodo_Label", "Grupo_Operador", "Ciudad"];
  let scheduled = false;

  function reorderTable() {
    const headRow = document.querySelector("#table-head tr");
    if (!headRow) return;

    const headers = [...headRow.children];
    const currentKeys = headers.map(th => th.dataset.key).filter(Boolean);
    if (!currentKeys.length) return;

    const desiredKeys = [
      ...preferredOrder.filter(key => currentKeys.includes(key)),
      ...currentKeys.filter(key => !preferredOrder.includes(key))
    ];

    const changed = desiredKeys.some((key, index) => currentKeys[index] !== key);
    const headerMap = new Map(headers.map(th => [th.dataset.key, th]));

    if (changed) {
      const rows = [...document.querySelectorAll("#table-body tr:not(.operator-detail-row)")];
      rows.forEach(row => {
        const cells = [...row.children];
        const cellMap = new Map(currentKeys.map((key, index) => [key, cells[index]]));
        desiredKeys.forEach(key => {
          const cell = cellMap.get(key);
          if (cell) row.appendChild(cell);
        });
      });
      desiredKeys.forEach(key => {
        const th = headerMap.get(key);
        if (th) headRow.appendChild(th);
      });
    }

    const finalHeaders = [...headRow.children];
    const finalKeys = finalHeaders.map(th => th.dataset.key);
    document.querySelectorAll("#table-body tr:not(.operator-detail-row)").forEach(row => {
      [...row.children].forEach((td, index) => {
        if (finalKeys[index]) td.dataset.key = finalKeys[index];
      });
    });
  }

  function reorderColumnPicker() {
    const menu = document.getElementById("columns-menu");
    if (!menu || !menu.children.length) return;

    const items = [...menu.children];
    const itemMap = new Map(items.map(item => {
      const input = item.querySelector("input[data-key]");
      return [input?.dataset.key, item];
    }).filter(([key]) => key));

    const currentKeys = [...itemMap.keys()];
    const desiredKeys = [
      ...preferredOrder.filter(key => currentKeys.includes(key)),
      ...currentKeys.filter(key => !preferredOrder.includes(key))
    ];

    desiredKeys.forEach(key => {
      const item = itemMap.get(key);
      if (item) menu.appendChild(item);
    });
  }

  function applyStickyColumns() {
    const headRow = document.querySelector("#table-head tr");
    if (!headRow) return;

    let left = 0;
    stickyKeys.forEach((key, stickyIndex) => {
      const th = headRow.querySelector(`th[data-key="${key}"]`);
      if (!th) return;

      const width = Math.ceil(th.getBoundingClientRect().width);
      const cells = [th, ...document.querySelectorAll(`#table-body tr:not(.operator-detail-row) td[data-key="${key}"]`)];
      cells.forEach(cell => {
        cell.style.left = `${left}px`;
        cell.dataset.stickyColumn = String(stickyIndex + 1);
      });
      left += width;
    });
  }

  function enhance() {
    reorderTable();
    reorderColumnPicker();
    applyStickyColumns();
  }

  function scheduleEnhance() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      enhance();
    });
  }

  const style = document.createElement("style");
  style.id = "table-enhancement-styles";
  style.textContent = `
    #table-head th[data-sticky-column],
    #table-body td[data-sticky-column]{
      position:sticky!important;
      background:#0B110F!important;
      background-clip:padding-box!important;
    }
    #table-head th[data-sticky-column]{
      top:0!important;
      z-index:14!important;
      background:#0d1512!important;
    }
    #table-body td[data-sticky-column]{z-index:7!important;}
    #table-head th[data-sticky-column="3"],
    #table-body td[data-sticky-column="3"]{
      box-shadow:9px 0 14px -13px rgba(0,242,154,.9);
      border-right:1px solid #1B3028!important;
    }
    #table-body tr:hover td[data-sticky-column]{background:#0d1713!important;}
    @media (max-width:600px){
      #more-btn{width:100%;}
    }
  `;
  document.head.appendChild(style);

  function renderedValue(cell,numeric){
    const text=cell.querySelector("[data-operator]")?.dataset.operator||cell.textContent.trim();
    if(!numeric) return text;
    if(text.startsWith("=")) return 0;
    const match=text.match(/^\s*(?:desde\s+)?([+-]?)\s*\$?\s*(\d+(?:[.,]\d+)*)/i);
    return match?window.FZ.u.toNum(match[1]+match[2]):null;
  }

  function sortRenderedTable(table,header){
    const headers=[...header.parentElement.cells];
    const column=header.cellIndex;
    const numeric=header.querySelector("button").hasAttribute("data-sort-number");
    const dir=header.getAttribute("aria-sort")==="descending"?-1:1;
    const benchmark=table.closest(".benchmark-group");
    const expanded=benchmark?.querySelector(".benchmark-more")?.getAttribute("aria-expanded")==="true";

    for(const body of table.tBodies){
      const records=[...body.rows].filter(row=>row.cells.length===headers.length).map(row=>({
        row,value:renderedValue(row.cells[column],numeric),
        detail:row.nextElementSibling?.classList.contains("operator-detail-row")?row.nextElementSibling:null
      }));
      records.sort((a,b)=>window.FZ.u.compareSortValues(a.value,b.value,dir));
      records.forEach(({row,detail},index)=>{
        if(benchmark){
          row.classList.toggle("benchmark-extra",index>=10);
          row.classList.toggle("hidden",index>=10&&!expanded);
        }
        body.append(row);
        if(detail)body.append(detail);
      });
    }
  }

  document.addEventListener("click",event=>{
    const button=event.target.closest?.(".table-sort-button");
    const table=button?.closest("table[data-rendered-sort]");
    if(!table) return;
    const header=button.closest("th");
    const dir=header.getAttribute("aria-sort")==="ascending"?-1:1;
    for(const cell of header.parentElement.cells){
      cell.removeAttribute("aria-sort");
      cell.querySelector(".table-sort-icon").textContent="↕";
    }
    header.setAttribute("aria-sort",dir===1?"ascending":"descending");
    button.querySelector(".table-sort-icon").textContent=dir===1?"↑":"↓";
    sortRenderedTable(table,header);
  });

  window.addEventListener("fibrazo:comparison-table-rendered",event=>{
    const table=event.detail;
    const header=table?.tHead?.querySelector("[aria-sort]");
    if(header) sortRenderedTable(table,header);
  });

  window.addEventListener("fibrazo:table-rendered", scheduleEnhance);
  window.addEventListener("fibrazo:columns-rendered", scheduleEnhance);
  window.addEventListener("resize", scheduleEnhance);
  document.addEventListener("DOMContentLoaded", scheduleEnhance);
  scheduleEnhance();
})();
