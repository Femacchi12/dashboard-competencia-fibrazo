(function reportComparisonModule(){
  "use strict";

  const FZ=window.FZ;
  const {clean,escapeHtml,fold,formatCOP,formatNum,formatPct,pctVs,toNum,rowOperator}=FZ.u;
  const period="2026-12";
  const internet=[[400,59000],[600,69000]];
  const television=[64000,72000];

  function compare(row){
    const id=clean(row.ID_Plan_Registro);
    if(clean(row.Periodo_Corte)!==period||!/^(?:INC_)?DIC26_/.test(id)) return null;
    const speed=toNum(row.Velocidad_Bajada_Mbps);
    const regular=toNum(row.Precio_Regular_COP),promotion=toNum(row.Precio_Promocional_COP);
    const promotional=promotion>0&&!(regular>0);
    const price=promotional?promotion:regular;
    if(!(speed>0&&price>0)) return null;
    const tv=fold(row.Tipo_Servicio)==="internet + tv";
    const reference=tv?[400,...television]:internet.reduce((near,offer)=>
      Math.abs(offer[0]-speed)<Math.abs(near[0]-speed)?offer:near);
    const [fiberSpeed,...fiberPrices]=reference;
    return {row,speed,price,promotional,tv,fiberSpeed,fiberPrices,speedDelta:pctVs(fiberSpeed,speed),priceDeltas:fiberPrices.map(value=>pctVs(value,price))};
  }

  function delta(value,lowerIsBetter){
    const tone=value===0?"equal":(lowerIsBetter?value<0:value>0)?"advantage":"disadvantage";
    return ' <span class="benchmark-delta '+tone+'">'+escapeHtml(formatPct(value))+'</span>';
  }

  function table(entries,tv,{identify=false,reference=false}={}){
    if(!entries.length) return "";
    const title=tv?"Internet + televisión":"Solo internet";
    const columns=[...(identify?["Operador / ciudad"]:[]),"Tecnología","Mbps operador",reference?"Precio desde":"Precio operador","Mbps FIBRAZO",...(tv?["TV Básica Digital (add-on)","TV Básica con 1 Box"]:["Precio FIBRAZO"])];
    const firstFibrazoColumn=columns.length-(tv?3:2);
    const cableTelco=entries.every(item=>clean(item.row.ID_Plan_Registro).startsWith("DIC26_MONTERIA_CABLETELCO_"));
    const hfc=item=>Number(clean(item.row.Tecnologia)==="HFC");
    const sorted=[...entries].sort((a,b)=>(cableTelco?hfc(b)-hfc(a):0)||a.speed-b.speed||a.price-b.price);
    const rows=sorted.map((entry,index)=>{
      const {row,speed,price,promotional,fiberSpeed,fiberPrices,speedDelta,priceDeltas}=entry;
      const segment=clean(row.Segmento).match(/estratos?\s+(.+)/i)?.[1];
      const technology=escapeHtml(clean(row.Tecnologia)||"—")+(segment?'<small>Estratos '+escapeHtml(segment)+'</small>':"");
      const name=identify?['<strong>'+escapeHtml(rowOperator(row))+'</strong><small>'+escapeHtml(row.Ciudad)+'</small>']:[];
      const speedPrefix=reference&&clean(row.Tecnologia)==="HFC"?"Desde ":"";
      const priceLabel=formatCOP(price)+(promotional?'<small>Promoción</small>':'');
      const values=[...name,technology,speedPrefix+formatNum(speed),priceLabel,formatNum(fiberSpeed)+delta(speedDelta,false),
        ...fiberPrices.map((value,i)=>formatCOP(value)+delta(priceDeltas[i],true))];
      return '<tr'+(index>=10?' class="benchmark-extra hidden"':'')+'>'+values.map(value=>'<td>'+value+'</td>').join("")+'</tr>';
    }).join("");
    const item=reference?(sorted.length===1?"referencia":"referencias"):(sorted.length===1?"plan":"planes");
    return '<section class="benchmark-group"><div class="benchmark-group-head"><h4>'+title+'</h4><span>'+formatNum(sorted.length)+' '+item+'</span></div>'+
      '<div class="benchmark-table-wrap" role="region" tabindex="0" aria-label="Comparación de '+title.toLowerCase()+'"><table class="benchmark-table" data-rendered-sort><thead><tr>'+
      columns.map((label,index)=>FZ.u.tableSortHeader(label,String(index),null,
        {className:index>=firstFibrazoColumn?"benchmark-fibrazo-column":"",numeric:index>(identify?1:0)})).join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
      (sorted.length>10?'<button type="button" class="btn small benchmark-more" aria-expanded="false">Ver más planes</button>':'')+'</section>';
  }

  function tables(rows,options){
    const entries=rows.map(compare).filter(Boolean);
    return table(entries.filter(r=>!r.tv),false,options)+table(entries.filter(r=>r.tv),true,options);
  }

  const method='<details class="benchmark-method"><summary>Cómo se calcula la diferencia</summary><p>Precios de lista del informe de diciembre por 30 días. Para solo internet se usa la velocidad FIBRAZO más cercana, 400 o 600 Mbps. Para televisión se comparan ambas versiones de 400 Mbps. La diferencia toma al operador como base. Verde indica menor precio o mayor velocidad de FIBRAZO y rojo indica una desventaja.</p></details>';

  function renderView(){
    const host=document.getElementById("report-fibrazo-comparison");
    if(!host) return;
    const content=FZ.filters.selectedPeriodValue()===period?tables(FZ.state.filtered,{identify:true}):"";
    host.classList.toggle("hidden",!content);
    host.innerHTML=content?'<div class="benchmark-title"><h3>Comparación del informe de diciembre</h3><p>Tarifas FIBRAZO por 30 días</p></div>'+method+content:"";
  }

  document.addEventListener("click",event=>{
    const button=event.target.closest?.(".benchmark-more");
    if(!button) return;
    const open=button.getAttribute("aria-expanded")==="true";
    button.closest(".benchmark-group").querySelectorAll(".benchmark-extra").forEach(row=>row.classList.toggle("hidden",open));
    button.setAttribute("aria-expanded",String(!open));
    button.textContent=open?"Ver más planes":"Ver menos planes";
  });

  FZ.reportComparison={period,compare,tables,method,renderView};
})();
