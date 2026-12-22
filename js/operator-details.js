(function detailsModule(){
  "use strict";
  const FZ=window.FZ;
  if(!FZ) throw new Error("FZ core not loaded");
  const state=FZ.state;
  const {clean,fold,escapeHtml,toNum,formatCOP,formatNum,safeUrl,rowOperator,normalizeTV}=FZ.u;
  const openEntries=[];
  let sequence=0;

  function exactPeriodRows(rows,period){
    if(!period) return rows;
    const exact=rows.filter(r=>clean(r.Periodo_Corte)===period);
    return exact.length?exact:rows;
  }

  function uniq(values){
    return [...new Set(values.map(clean).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
  }

  function detailData(operator,city,planId,periodOverride="",trunkOverride=""){
    const reference=state.plans.find(r=>clean(r.ID_Plan_Registro)===clean(planId))||null;
    const selectedPeriod=FZ.filters.selectedPeriodValue();
    const period=clean(periodOverride)||clean(reference?.Periodo_Corte)||selectedPeriod;

    const planSource=periodOverride?state.plans:state.filtered;
    let plans=planSource.filter(r=>fold(rowOperator(r))===fold(operator)&&(!city||fold(r.Ciudad)===fold(city)));
    if(periodOverride||reference||state.filters.period.size<=1) plans=exactPeriodRows(plans,period);
    plans=[...plans].sort((a,b)=>(toNum(a.Precio_Usado_COP)??Infinity)-(toNum(b.Precio_Usado_COP)??Infinity));

    const opId=clean(reference?.ID_Operador)||clean(plans[0]?.ID_Operador);
    const coverageSource=periodOverride?state.coverage:state.filteredCoverage;
    let coverage=coverageSource.filter(r=>{
      const op=clean(r.Grupo_Operador)||clean(r.Operador_Normalizado);
      if(fold(op)!==fold(operator)) return false;
      if(city&&fold(r.Ciudad)!==fold(city)) return false;
      if(trunkOverride&&clean(r.Troncal_FIBRAZO)!==clean(trunkOverride)) return false;
      return true;
    });
    if(periodOverride||reference||state.filters.period.size<=1) coverage=exactPeriodRows(coverage,period);

    const meta=state.operators.find(o=>opId&&clean(o.ID_Operador)===opId)
      ||state.operators.find(o=>fold(clean(o.Operador_Normalizado)||clean(o.Marca_Comercial))===fold(operator))
      ||{};
    const targetCity=clean(city)||clean(reference?.Ciudad)||clean(plans[0]?.Ciudad);
    const records=(state.researchDetails||[]).filter(r=>fold(r.Ciudad_fuente)===fold(targetCity)&&
      (clean(r.ID_base)===opId||clean(r.ID_maestro_encontrado)===opId||fold(r.Operador_referencia)===fold(operator)));
    const research=records.find(r=>clean(r.Periodo_Corte)===period)
      ||records.filter(r=>!period||!/^\d{4}-\d{2}$/.test(clean(r.Periodo_Corte))||clean(r.Periodo_Corte)<=period)
        .sort((a,b)=>clean(b.Periodo_Corte).localeCompare(clean(a.Periodo_Corte)))[0]||null;
    return {reference,period,plans,coverage,meta,research};
  }

  function removeEntry(entry){
    if(!entry) return;
    if(entry.trigger?.isConnected){
      entry.trigger.classList.remove("expanded");
      entry.trigger.setAttribute("aria-expanded","false");
    }
    const slot=entry.slot||entry.el?.parentElement||null;
    entry.el?.remove();
    const index=openEntries.indexOf(entry);
    if(index>=0) openEntries.splice(index,1);
    if(slot&&!slot.children.length) slot.classList.remove("open");
  }

  function clear(){
    [...openEntries].forEach(removeEntry);
    document.querySelectorAll(".operator-detail-slot").forEach(slot=>{
      slot.innerHTML="";
      slot.classList.remove("open");
    });
  }

  function pruneTableEntries(){
    [...openEntries].filter(entry=>entry.mode==="table").forEach(removeEntry);
  }

  function clearSlot(slotId){
    const slot=document.getElementById(slotId);
    [...openEntries].filter(entry=>entry.slot===slot||entry.slot?.id===slotId).forEach(removeEntry);
    if(slot){
      slot.innerHTML="";
      slot.classList.remove("open");
    }
  }

  function detailKey(operator,city,period="",instanceKey=""){
    return fold(operator)+"|"+fold(city||"*")+"|"+fold(period||"*")+"|"+fold(instanceKey||"*");
  }

  function isOpen({operator,city="",period="",instanceKey=""}={}){
    const key=detailKey(operator,city,period,instanceKey);
    return openEntries.some(entry=>entry.key===key);
  }

  const tvMediaFields=[
    ["Coaxial", /\b(?:coaxial|hfc)\b/],
    ["WiFi", /\bwi[\s\p{Pd}]*fi\b/u],
    ["App", /\b(?:apps?|aplicaciones|aplicacion)\b/],
    ["IPTV", /\biptv\b/],
    ["TDT", /\btdt\b/],
    ["Fibra", /\b(?:fibra|ftth|gpon)\b/],
    ["Satelital", /\bsatelit(?:al|e)\b/]
  ];

  function explicitTVMedia(...sources){
    const clauses=sources.flatMap(source=>fold(source).split(/[.;·,]/))
      .filter(clause=>!/\b(?:criterio|por confirmar|pendiente|no confirmad[oa]|no verificad[oa])\b/.test(clause));
    const media=tvMediaFields.filter(([,pattern])=>clauses.some(clause=>{
      const match=pattern.exec(clause);
      return match&&!/\b(?:no|sin)(?:\s+(?:es|hay|tiene|usa|incluye|ofrece|por|via|tv))*\s*$/.test(clause.slice(0,match.index));
    })).map(([name])=>name);
    return media.includes("WiFi")||media.includes("App")?media.filter(name=>name!=="IPTV"):media;
  }

  function planHasTV(plan){
    const included=fold(normalizeTV(plan.TV_Incluida));
    if(included==="no"||/^sin (?:tv|television)\b/.test(included)) return false;
    return /^(?:si|opcional)\b/.test(included)||
      [included,fold(plan.Tipo_Servicio),fold(plan.Tipo_TV)].some(value=>/\b(?:tv|television)\b/.test(value))||
      explicitTVMedia(plan.Tipo_TV,plan.Tecnologia_TV).length>0;
  }

  function planTVMedia(plan,research){
    if(!planHasTV(plan)) return [];
    const planMedia=explicitTVMedia(plan.Tipo_TV,plan.Tecnologia_TV,plan.TV_Incluida);
    if(planMedia.length) return planMedia;
    const operatorMedia=explicitTVMedia(research?.["Tipo de televisión y medio de transmisión"]);
    return operatorMedia.length?operatorMedia:["Coaxial"];
  }

  function tvTechnologyLabel(plan,research){
    const media=planTVMedia(plan,research);
    return media.length?media.join(" · "):normalizeTV(plan.TV_Incluida);
  }

  function planRowsHtml(plans,research){
    if(!plans.length) return '<tr><td colspan="9" class="detail-empty">Sin planes normalizados para este corte y filtros.</td></tr>';
    return plans.map(r=>{
      const used=toNum(r.Precio_Usado_COP),promo=toNum(r.Precio_Promocional_COP);
      return "<tr>"+
        "<td>"+escapeHtml((clean(r.Nombre_Plan)&&!/^Ficha Bucaramanga/i.test(clean(r.Nombre_Plan)))?clean(r.Nombre_Plan):([clean(r.Tipo_Servicio)||"Internet",toNum(r.Velocidad_Bajada_Mbps)?formatNum(toNum(r.Velocidad_Bajada_Mbps))+" Mbps":""].filter(Boolean).join(" ")))+"</td>"+
        "<td>"+escapeHtml(clean(r.Tipo_Servicio)||"—")+"</td>"+
        "<td>"+escapeHtml(clean(r.Tecnologia)||"No informado")+"</td>"+
        "<td>"+escapeHtml(toNum(r.Velocidad_Bajada_Mbps)==null?"—":formatNum(toNum(r.Velocidad_Bajada_Mbps))+" Mbps")+"</td>"+
        "<td><strong>"+escapeHtml(formatCOP(used))+"</strong></td>"+
        "<td>"+escapeHtml(formatCOP(promo))+"</td>"+
        "<td>"+escapeHtml(clean(r.Modalidad)||"—")+"</td>"+
        "<td>"+escapeHtml(tvTechnologyLabel(r,research))+"</td>"+
        "<td>"+escapeHtml(clean(r.Permanencia_Meses)||"—")+"</td>"+
      "</tr>";
    }).join("");
  }

  function trunkChipsHtml(values){
    if(!values?.length) return '<span class="operator-trunk-empty">Sin troncales</span>';
    return '<div class="operator-trunk-chips">'+values.map(value=>'<span>'+escapeHtml(value)+'</span>').join("")+'</div>';
  }

  function trunkPresenceHtml(trunks,trunkCompare){
    if(!trunks.length){
      return '<div class="operator-trunk-disclosure empty"><span>TRONCALES</span><b>Sin troncal identificada</b></div>';
    }

    let html='<details class="operator-trunk-disclosure">'+
      '<summary><span>TRONCALES</span><b>Presencia en '+formatNum(trunks.length)+' troncal'+(trunks.length===1?"":"es")+'</b><i>Ver nombres</i></summary>'+
      '<div class="operator-trunk-list">'+trunkChipsHtml(trunks)+'</div>'+
    '</details>';

    const shared=uniq(trunkCompare?.shared||[]);
    const only=uniq(trunkCompare?.only||[]);
    const missing=uniq(trunkCompare?.missing||[]);
    if(shared.length||only.length||missing.length){
      html+='<div class="operator-trunk-compare">'+
        '<div class="operator-trunk-compare-head"><span>COMPARACIÓN TERRITORIAL</span><small>Troncales compartidas y diferenciales frente al otro ámbito/corte visible.</small></div>'+
        '<div class="operator-trunk-compare-grid">';
      if(shared.length) html+='<div class="shared"><span>Compartidas</span><b>'+formatNum(shared.length)+'</b>'+trunkChipsHtml(shared)+'</div>';
      if(only.length) html+='<div class="only"><span>Solo aquí</span><b>'+formatNum(only.length)+'</b>'+trunkChipsHtml(only)+'</div>';
      if(missing.length) html+='<div class="missing"><span>En la otra comparación</span><b>'+formatNum(missing.length)+'</b>'+trunkChipsHtml(missing)+'</div>';
      html+='</div></div>';
    }
    return html;
  }

  // Show normalized research as supplemental operator detail, without invented values.
  // General view: preserve raw source; suppress editorial instructions in display only.
  function commercialValue(label,raw){
    let v=clean(raw);
    if(!v||/^(n\/?d|n\/?a|sin dato|no informado|no documentado|pendiente)[. ]*$/i.test(v))return "Sin información";
    if(/^(ver|consultar|revisar) (la |el )?(imagen|archivo|fuente|ficha|evidencia)/i.test(v))return "Sin información";
    if(/^(a |según |por )?criterio (de )?edu\b/i.test(v))return "Sin información";
    if(label==="Costo mensual adicional de TV (COP)"&&/^La TV está contemplada en el precio mensual/i.test(v))return "Incluida en el precio del combo";
    if(label==="Cláusula de permanencia (sí / no)"&&/^Instalación:/i.test(v)){
      const m=v.match(/Permanencia:\s*([^.;]+)/i);if(m)v=m[1].trim();else return "Sin información";
    }
    if(label==="Instalación / afiliación y costo"&&/^Instalación:/i.test(v)&&/\. Permanencia:/i.test(v)){
      const detail=v.match(/Detalle:\s*(.+)$/i);
      // Keep substantive qualifications; do not turn a conditional installation into a free one.
      v=v.split(/\. Permanencia:/i)[0]+(detail&&!/^(Condiciones no informadas|sin permanencia\.?$)/i.test(detail[1])?" · "+detail[1]:"");
    }
    v=v.replace(/\s*;\s*sin suponer inclusión\b/gi,"").replace(/\s*;\s*verificar vigencia\b/gi,"").replace(/\s*\(mensaje E\d+\)/gi,"").replace(/\s*\(E\d+\)/gi,"").replace(/\s+según mensaje E\d+/gi,"").replace(/\s*;?\s*a criterio de Edu\b[^.;]*/gi,"").trim();
    return !v||/^(N\/?D|No documentado para esta cotización\.?|Condiciones no informadas en fuente\.?|No informado\.?|Por confirmar\.?)$/i.test(v)?"Sin información":v;
  }
  function commercialSummary({plans,research}){
    const field=(name)=>commercialValue(name,research?.[name]);
    const known=(value)=>value!=="Sin información";
    const explicitTv=field("TV ofrecida / incluida");
    const includesTv=plans.some(planHasTV);
    const excludesTv=plans.length&&plans.every(r=>fold(normalizeTV(r.TV_Incluida))==="no");
    const tv=/^(si|opcional|sin tv|no)(?:$|\s|:)/.test(fold(explicitTv))?explicitTv:includesTv?"Sí":excludesTv?"Sin TV en los planes relevados":"Por confirmar";
    const permanence=field("Cláusula de permanencia (sí / no)");
    const duration=field("Duración de permanencia");
    const months=uniq(plans.map(r=>r.Permanencia_Meses).filter(v=>toNum(v)!=null));
    const install=field("Instalación / afiliación y costo");
    const reconnection=clean(research?.["Beneficios y TV"]).match(/\bReconexión(?: por mora)?:\s*([^\n]+)/i)?.[1]?.trim()||"Sin información";
    const operatorMedia=explicitTVMedia(research?.["Tipo de televisión y medio de transmisión"]);
    const availableTv=includesTv||/^(?:si|opcional)\b/.test(fold(explicitTv));
    const types=[...new Set([...operatorMedia,...plans.flatMap(plan=>planTVMedia(plan,research))])];
    const costs=uniq(plans.map(r=>r.Costo_Instalacion_COP).filter(v=>toNum(v)!=null));
    const values=[
      ["Televisión",tv],
      ["Tipo de TV",types.join(" · ")||(availableTv?"Coaxial":"—")],
      ["Instalación / afiliación",known(install)?install:costs.length?costs.map(v=>toNum(v)===0?"Sin costo":formatCOP(toNum(v))).join(" · "):"Por confirmar"],
      ["Reconexión",known(reconnection)?reconnection:"Por confirmar"],
      ["Permanencia",known(duration)?duration:known(permanence)?permanence:
        months.length?months.map(v=>toNum(v)===0?"Sin cláusula de permanencia":v+" meses").join(" · "):"Por confirmar"]
    ];
    return '<dl class="operator-commercial-summary" aria-label="Resumen comercial">'+values.map(([k,v])=>
      '<div><dt>'+escapeHtml(k)+'</dt><dd>'+escapeHtml(v)+'</dd></div>').join("")+'</dl>';
  }

  function panelHtml(operator,city,planId,periodOverride="",trunkOverride="",trunkCompare=null){
    const d=detailData(operator,city,planId,periodOverride,trunkOverride);
    const prices=d.plans.map(r=>toNum(r.Precio_Usado_COP)).filter(n=>n>0);
    const speeds=d.plans.map(r=>toNum(r.Velocidad_Bajada_Mbps)).filter(n=>n>0);
    const trunks=uniq(d.coverage.map(r=>r.Troncal_FIBRAZO));
    const services=uniq(d.plans.map(r=>r.Tipo_Servicio));
    const technologies=uniq(d.plans.map(r=>r.Tecnologia));
    const cities=uniq(d.plans.map(r=>r.Ciudad));
    const periodLabel=clean(d.reference?.Periodo_Label)||(state.filters.period.size===2?"Cortes seleccionados":clean(d.period)||"Corte actual");
    const locationLabel=city||(
      cities.length<=3?cities.join(" · "):
      cities.length+" ciudades del filtro"
    )||"Ámbito filtrado";
    const phones=uniq([d.meta.Telefono_1,d.meta.Telefono_2,d.meta.Telefono_3,d.meta.Telefono_4,d.meta.Telefono_5]);
    const web=safeUrl(d.meta.Sitio_Web,"Sitio_Web");
    const benchmark=d.period===FZ.reportComparison?.period?FZ.reportComparison.tables(d.plans):"";

    let html='<article class="operator-detail-card panel">';
    html+='<div class="operator-detail-head"><div><span>DETALLE DEL OPERADOR</span><h3>'+escapeHtml(operator)+'</h3><p>'+escapeHtml(locationLabel)+' · '+escapeHtml(periodLabel)+'</p></div><button type="button" class="operator-detail-close" aria-label="Cerrar detalle">×</button></div>';
    html+='<div class="operator-detail-kpis">';
    html+='<div><span>Planes</span><b>'+formatNum(d.plans.length)+'</b></div>';
    html+='<div><span>Precio mín. – máx.</span><b>'+(prices.length?escapeHtml(formatCOP(Math.min(...prices))+" – "+formatCOP(Math.max(...prices))):"—")+'</b></div>';
    html+='<div><span>Velocidad mín. – máx.</span><b>'+(speeds.length?escapeHtml(formatNum(Math.min(...speeds))+" – "+formatNum(Math.max(...speeds))+" Mbps"):"—")+'</b></div>';
    html+='<div><span>Presencia</span><b>'+(trunks.length?formatNum(trunks.length)+' troncal'+(trunks.length===1?"":"es"):"Sin dato")+'</b></div>';
    html+='</div>';
    html+='<div class="operator-detail-tags">';
    html+='<span><b>Servicio:</b> '+escapeHtml(services.join(" · ")||"—")+'</span>';
    html+='<span><b>Tecnología:</b> '+escapeHtml(technologies.join(" · ")||"No informado")+'</span>';
    html+='</div>';
    html+='<section class="operator-detail-section"><h4>Condiciones comerciales</h4>'+commercialSummary(d)+'</section>';
    if(benchmark)html+='<section class="operator-detail-section operator-benchmark"><h4>Comparación con FIBRAZO</h4>'+FZ.reportComparison.method+benchmark+'</section>';
    html+=trunkPresenceHtml(trunks,trunkCompare);
    html+='<details class="operator-plans"'+(benchmark?'':' open')+'><summary>Ver planes y condiciones por plan</summary>';
    html+='<div class="detail-table-tools"><input type="search" class="detail-table-search" placeholder="Buscar en la tabla…" autocomplete="off"></div>';
    html+='<div class="operator-detail-table-wrap"><table class="operator-detail-table" data-rendered-sort><thead><tr>'+
      ["Plan","Servicio","Tecnología","Velocidad","Precio","Promo","Modalidad","TV","Permanencia"].map((label,index)=>
        FZ.u.tableSortHeader(label,String(index),null,{numeric:[3,4,5,8].includes(index)})).join("")+
      '</tr></thead><tbody>'+planRowsHtml(d.plans,d.research)+'</tbody></table></div>';
    html+='</details>';
    html+='<div class="operator-detail-footer"><div class="operator-detail-contact">';
    if(phones.length) html+='<span>Tel. '+phones.map(escapeHtml).join(" · ")+'</span>';
    if(web) html+='<a href="'+escapeHtml(web)+'" target="_blank" rel="noopener noreferrer">Web ↗</a>';
    html+='</div><button type="button" class="btn primary detail-compare-btn">Comparar con FIBRAZO →</button></div>';
    html+='</article>';
    return html;
  }

  function bindPanel(root,operator,city,entry){
    root.querySelector(".operator-detail-close")?.addEventListener("click",()=>{
      removeEntry(entry);
      entry.trigger?.focus();
    });
    root.querySelector(".detail-table-search")?.addEventListener("input",event=>{
      const q=(event.target.value||"").trim().toLowerCase();
      root.querySelectorAll(".operator-detail-table tbody tr").forEach(tr=>{
        tr.style.display=!q||tr.textContent.toLowerCase().includes(q)?"":"none";
      });
    });
    root.querySelector(".detail-compare-btn")?.addEventListener("click",()=>{
      clear();
      if(city) FZ.app?.compareWithFibrazo?.(operator,city);
    });
  }

  function enforceLimit(){
    while(openEntries.length>=2) removeEntry(openEntries[0]);
  }

  function open({operator,city="",planId="",period="",trunk="",mode="chart",row=null,trigger=null,slotId="chart-operator-detail-slot",instanceKey="",trunkCompare=null}){
    if(!operator) return;
    const key=detailKey(operator,city,period,instanceKey);
    const existing=openEntries.find(entry=>entry.key===key);
    if(existing){
      if(mode==="table"&&existing.mode==="table"){
        removeEntry(existing);
        return;
      }
      if(existing.mode===mode){
        existing.el?.scrollIntoView({behavior:"smooth",block:"nearest"});
        return;
      }
      removeEntry(existing);
    }

    enforceLimit();
    const html=panelHtml(operator,city,planId,period,trunk,trunkCompare);
    let entry;
    const recordsSlot=mode==="table"&&row?.closest("#table-body")?document.getElementById("records-operator-detail-slot"):null;

    if(mode==="table"&&row&&!recordsSlot){
      const detailRow=document.createElement("tr");
      detailRow.className="operator-detail-row";
      detailRow.dataset.detailKey=key;
      const td=document.createElement("td");
      td.colSpan=row?.children?.length||document.querySelectorAll("#table-head th").length||12;
      td.innerHTML=html;
      detailRow.appendChild(td);
      row.after(detailRow);
      const tableTrigger=trigger||row.querySelector(".operator-detail-trigger");
      if(tableTrigger){
        tableTrigger.classList.add("expanded");
        tableTrigger.setAttribute("aria-expanded","true");
      }
      entry={id:++sequence,key,mode,operator,city,el:detailRow,trigger:tableTrigger};
      openEntries.push(entry);
      bindPanel(detailRow,operator,city,entry);
      detailRow.scrollIntoView({behavior:"smooth",block:"nearest"});
      return entry;
    }

    const slot=recordsSlot||document.getElementById(slotId);
    if(!slot) return;
    const host=document.createElement("div");
    host.className="operator-detail-instance";
    host.dataset.detailKey=key;
    host.innerHTML=html;
    slot.appendChild(host);
    slot.classList.add("open");
    if(recordsSlot&&trigger){
      trigger.classList.add("expanded");
      trigger.setAttribute("aria-expanded","true");
      trigger.setAttribute("aria-controls",slot.id);
    }
    entry={id:++sequence,key,mode,operator,city,el:host,trigger,slot};
    openEntries.push(entry);
    bindPanel(host,operator,city,entry);
    if(recordsSlot)host.querySelector(".operator-detail-close")?.focus({preventScroll:true});
    host.scrollIntoView({behavior:"smooth",block:recordsSlot?"start":"nearest"});
    return entry;
  }

  function chooser(candidates){
    if(!candidates?.length) return;
    if(candidates.length===1){
      const p=candidates[0];
      open({operator:p.operator,city:p.city,planId:p.planId,mode:"chart"});
      return;
    }
    const slot=document.getElementById("chart-operator-detail-slot");
    if(!slot) return;
    const chooser=document.createElement("div");
    chooser.className="operator-detail-instance operator-chooser-instance";
    let html='<article class="operator-detail-card panel operator-chooser"><div class="operator-detail-head"><div><span>PUNTO COMPARTIDO</span><h3>Selecciona el operador</h3><p>Hay varios operadores con la misma combinación de precio y velocidad.</p></div><button type="button" class="operator-detail-close">×</button></div><div class="operator-choice-list">';
    candidates.forEach((p,i)=>{html+='<button type="button" data-choice="'+i+'"><b>'+escapeHtml(p.operator)+'</b><span>'+escapeHtml(p.city)+'</span></button>';});
    html+='</div></article>';
    chooser.innerHTML=html;
    slot.appendChild(chooser);
    slot.classList.add("open");
    chooser.querySelector(".operator-detail-close")?.addEventListener("click",()=>chooser.remove());
    chooser.querySelectorAll("[data-choice]").forEach(btn=>btn.addEventListener("click",()=>{
      const p=candidates[Number(btn.dataset.choice)];
      chooser.remove();
      open({operator:p.operator,city:p.city,planId:p.planId,mode:"chart"});
    }));
    chooser.scrollIntoView({behavior:"smooth",block:"nearest"});
  }

  function init(){
    if(document.documentElement.dataset.operatorDetailsBound==="1") return;
    document.documentElement.dataset.operatorDetailsBound="1";

    document.addEventListener("click",event=>{
      const trigger=event.target.closest?.(".operator-detail-trigger");
      if(!trigger) return;
      event.preventDefault();
      event.stopPropagation();
      const row=trigger.closest("tr");
      open({
        operator:clean(trigger.dataset.operator),
        city:clean(trigger.dataset.city),
        planId:clean(trigger.dataset.planId),
        period:clean(trigger.dataset.period),
        mode:"table",
        row,
        trigger
      });
    });

    window.addEventListener("fibrazo:operator-chart-select",event=>{
      const operator=clean(event.detail?.operator);
      const city=clean(event.detail?.city);
      if(operator) open({operator,city,mode:"chart"});
    });

    window.addEventListener("fibrazo:scatter-select",event=>{
      const candidates=event.detail?.candidates||[];
      chooser(candidates);
    });
  }

  FZ.details={init,open,clear,clearSlot,chooser,isOpen,pruneTableEntries,commercialValue};
})();
