(function mobileModule(){
  "use strict";
  const FZ=window.FZ;
  const state=FZ.state;
  const { $,clean,fold,escapeHtml:esc,toNum,formatCOP,formatNum,formatPct,pctVs }=FZ.u;
  const referencePeriod="2026-12", reference=59000;
  const previewLimit=10;

  function modality(value){
    const key=fold(value);
    return key==="postpago"?"Pospago":key==="prepago"?"Prepago":clean(value);
  }

  function values(rows,key){
    return [...new Set(rows.map(r=>clean(r[key])).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
  }

  function periodRows(){
    const periods=values(state.mobile,"Periodo_Corte").reverse();
    const v=state.mobileView;
    if(!periods.includes(v.period)) v.period=periods[0]||"";
    return state.mobile.filter(r=>clean(r.Periodo_Corte)===v.period);
  }

  function filteredRows(){
    const v=state.mobileView, q=fold(v.search);
    return periodRows().filter(r=>(v.operator==="all"||clean(r.Operador)===v.operator)
      &&(v.modality==="all"||modality(r.Modalidad)===v.modality)
      &&(!q||Object.values(r).some(value=>fold(value).includes(q))));
  }

  function periodLabel(period){
    return period==="2026-12"?"Diciembre 2026":FZ.u.formatPeriod(period)||"Sin corte";
  }

  function setOptions(id,choices,current,apply){
    const el=$(id);
    if(!el) return;
    el.replaceChildren(...choices.map(([value,label])=>new Option(label,value,false,value===current)));
    el.onchange=()=>{apply(el.value);render();};
  }

  function renderFilters(){
    const base=periodRows(), v=state.mobileView;
    const ops=values(base,"Operador");
    const mods=[...new Set(base.map(r=>modality(r.Modalidad)).filter(Boolean))];
    if(!ops.includes(v.operator))v.operator="all";
    if(!mods.includes(v.modality))v.modality="all";
    setOptions("mobile-period-filter",values(state.mobile,"Periodo_Corte").reverse().map(p=>[p,periodLabel(p)]),v.period,p=>{
      Object.assign(v,{period:p,operator:"all",modality:"all",search:""});
      v.expanded.clear();
    });
    setOptions("mobile-operator-filter",[["all","Todos los operadores"],...ops.map(o=>[o,o])],v.operator,o=>{v.operator=o;});
    setOptions("mobile-modality-filter",[["all","Todas las modalidades"],...mods.map(m=>[m,m])],v.modality,m=>{v.modality=m;});
    const search=$("mobile-search");
    if(search){
      if(search.value!==v.search)search.value=v.search||"";
      search.oninput=()=>{v.search=search.value;renderResults();};
    }
  }

  function metrics(row,compare){
    const price=toNum(row.Precio_COP), days=toNum(row.Vigencia_Dias), gb=toNum(row.GB);
    const reloads=days>0?Math.ceil(30/days):null;
    const monthly=modality(row.Modalidad)==="Prepago"?(reloads&&price>0?reloads*price:null):price;
    return {price,days,gb,reloads,monthly,totalGB:reloads&&gb!=null?reloads*gb:null,
      delta:compare&&monthly>0?pctVs(reference,monthly):null};
  }

  function dataLabel(row,n){
    return fold(row.Datos_Ilimitados)==="si"?"Ilimitados":n==null?"—":formatNum(n)+" GB";
  }

  function features(row){
    const list=[clean(row.Plan_Referencia),[row.Minutos,row.SMS,row.Apps_Beneficios,row.LDI_Roaming].map(clean).filter(Boolean).join(" · ")].filter(Boolean);
    return list.map(esc).join("<br>");
  }

  function notes(row){
    const list=[["Condiciones",row.Promocion_Condiciones],["Fuente",row.Fuente],["Observaciones",row.Observaciones]]
      .filter(([,v])=>clean(v));
    if(!list.length) return "";
    return '<details class="mobile-evidence"><summary>Fuente y condiciones</summary><dl>'+list.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl></details>';
  }

  function section(name,rows,compare){
    if(!rows.length) return "";
    const isPre=name==="Prepago";
    const title=isPre?"Prepago (recargas) · Paquetes de datos":name==="Pospago"?"Pospago (mensual)":name;
    const columns=isPre?["Operador","Paquete y beneficios","Datos","Vigencia","Precio recarga","Recargas","Datos en 30 días","Gasto en 30 días"]:
      ["N.º","Operador","Plan y beneficios","Datos","Precio mensual"];
    if(compare)columns.push("Fibrazo Hogar","Diferencia");
    const ordered=[...rows].sort((a,b)=>a.Operador.localeCompare(b.Operador,"es")||
      (isPre?(toNum(a.GB)??Infinity)-(toNum(b.GB)??Infinity):0)||toNum(a.Precio_COP)-toNum(b.Precio_COP));
    const sequence=new Map();
    const entries=ordered.map(row=>{
      const m=metrics(row,compare);
      const benefit=clean(row.Plan_Referencia)||clean(row.Apps_Beneficios);
      const gb=fold(row.Datos_Ilimitados)==="si"?Infinity:m.gb;
      const number=(sequence.get(row.Operador)||0)+1;
      sequence.set(row.Operador,number);
      const values=isPre?[row.Operador,benefit,gb,m.days,m.price,m.reloads,m.reloads?gb===Infinity?Infinity:m.totalGB:null,m.monthly]:
        [number,row.Operador,benefit,gb,m.price];
      if(compare) values.push(reference,m.delta);
      return {row,m,number,values};
    });
    const sort=state.mobileView.sorts.get(name);
    if(sort&&columns[sort.key]) entries.sort((a,b)=>FZ.u.compareSortValues(a.values[sort.key],b.values[sort.key],sort.dir));
    const expanded=state.mobileView.expanded.has(name);
    const visible=expanded?entries:entries.slice(0,previewLimit);
    const body=visible.map(({row,m,number})=>{
      const cells=[esc(row.Operador),features(row)+notes(row),esc(dataLabel(row,m.gb))];
      if(isPre)cells.push(m.days?formatNum(m.days)+(m.days===1?" día":" días"):"—",formatCOP(m.price),m.reloads??"—",
        m.reloads?esc(dataLabel(row,m.totalGB)):"—",formatCOP(m.monthly));
      else {
        cells.unshift(number);
        cells.push(formatCOP(m.price));
      }
      if(compare)cells.push(formatCOP(reference),m.delta==null?"—":
        '<span class="mobile-price-delta '+(m.delta<0?"is-lower":m.delta>0?"is-higher":"")+'">'+esc(formatPct(m.delta))+'</span>');
      return '<tr role="row">'+cells.map((value,j)=>{
        const benefit=isPre?j===1:j===2;
        const number=isPre?j>=2:j===0||j>=3;
        return '<td role="cell"'+(benefit?' class="mobile-benefits"':number?' class="mobile-number"':'')+'>'+
          '<span class="mobile-cell-label" aria-hidden="true">'+esc(columns[j])+'</span><div>'+value+'</div></td>';
      }).join("")+"</tr>";
    }).join("");
    const toggle=ordered.length>previewLimit?'<button type="button" data-mobile-expand="'+esc(name)+'" aria-expanded="'+expanded+'">'+(expanded?"Ver menos":"Ver más")+'</button>':"";
    const selected=sort&&columns[sort.key]?sort.key:"";
    const compactSort='<div class="mobile-compact-sort"><label>Ordenar por <select data-mobile-sort-select>'+
      '<option value="">Orden inicial</option>'+columns.map((label,key)=>'<option value="'+key+'"'+
      (String(key)===selected?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select></label>'+
      '<button type="button" class="table-sort-button" data-mobile-sort-direction'+(selected===""?' disabled':'')+
      ' aria-label="Cambiar sentido del orden">'+(selected===""?"↕":sort.dir===1?"↑ Ascendente":"↓ Descendente")+'</button></div>';
    return '<article class="panel mobile-table-panel" data-mobile-group="'+esc(name)+'"><div class="panel-head mobile-table-head"><h3>'+esc(title)+'</h3></div>'+compactSort+
      '<div class="mobile-table-wrap"><table class="mobile-table" role="table" aria-label="'+esc(title)+'"><thead role="rowgroup"><tr role="row">'+
      columns.map((label,j)=>{
        const benefit=isPre?j===1:j===2;
        const number=isPre?j>=2:j===0||j>=3;
        return FZ.u.tableSortHeader(label,String(j),sort,{className:benefit?"mobile-benefits":number?"mobile-number":""});
      }).join("")+'</tr></thead><tbody role="rowgroup">'+body+'</tbody></table></div>'+
      '<div class="mobile-table-pagination"><span>'+visible.length+' de '+ordered.length+'</span>'+toggle+'</div></article>';
  }

  function renderResults(){
    const rows=filteredRows(), compare=state.mobileView.period===referencePeriod;
    const root=$("mobile-results");
    if(!root) return;
    const groups=new Map();
    rows.forEach(row=>{
      const key=modality(row.Modalidad)||"Otras modalidades";
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    });
    const order=["Pospago","Prepago",...[...groups.keys()].filter(x=>x!=="Pospago"&&x!=="Prepago")];
    root.innerHTML=order.map(name=>section(name,groups.get(name)||[],compare)).join("")||
      '<p class="detail-empty">Sin ofertas compatibles con los filtros actuales.</p>';
    const count=$("mobile-result-count");
    if(count)count.textContent=formatNum(rows.length)+(rows.length===1?" registro":" registros");
    $("mobile-method-benchmark")?.classList.toggle("hidden",!compare);
    root.querySelectorAll("[data-mobile-group]").forEach(panel=>{
      const name=panel.dataset.mobileGroup;
      const sorts=state.mobileView.sorts;
      const selector=panel.querySelector("[data-mobile-sort-select]");
      const direction=panel.querySelector("[data-mobile-sort-direction]");
      function apply(sort,target){
        if(sort) sorts.set(name,sort);
        else sorts.delete(name);
        renderResults();
        [...root.querySelectorAll("[data-mobile-group]")].find(item=>item.dataset.mobileGroup===name)
          ?.querySelector(target)?.focus({preventScroll:true});
      }
      selector.onchange=()=>apply(selector.value===""?null:{key:selector.value,dir:1},"[data-mobile-sort-select]");
      direction.onclick=()=>apply(FZ.u.nextTableSort(sorts.get(name),selector.value),"[data-mobile-sort-direction]");
      panel.querySelectorAll("[data-sort-column]").forEach(button=>button.onclick=()=>{
        const key=button.dataset.sortColumn;
        apply(FZ.u.nextTableSort(sorts.get(name),key),'[data-sort-column="'+key+'"]');
      });
    });
    root.querySelectorAll("[data-mobile-expand]").forEach(button=>{
      button.onclick=()=>{
        const name=button.dataset.mobileExpand;
        const expanded=state.mobileView.expanded;
        if(expanded.has(name))expanded.delete(name);
        else expanded.add(name);
        renderResults();
        [...root.querySelectorAll("[data-mobile-expand]")].find(el=>el.dataset.mobileExpand===name)?.focus();
      };
    });
  }

  function render(){renderFilters();renderResults();}
  FZ.mobile={render,filteredRows,clearTransient(){},metrics};
})();
