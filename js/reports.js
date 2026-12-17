(()=>{
  'use strict';
  const host=document.getElementById('report-content');
  let activeKey=(new URLSearchParams(location.search).get('report')==='caribe-202612'?'caribe-202612':'villavicencio'),loadedKey=null,loadingKey=null,requestNumber=0,loadedUser=null,authObserved=false,chart=null,priceChart=null,scatterChart=null;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const p=s=>'<p>'+esc(s)+'</p>';
  function extract(content){
    const lines=String(content).split(/\r?\n|\u000b/).map(x=>x.trim()).filter(Boolean);
    const groups=[];let group={title:'Contexto',lines:[]};
    for(const line of lines){
      if(/^[1-7]\.\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(line)&&line.length<100){if(group.lines.length)groups.push(group);group={title:line,lines:[]};}
      else group.lines.push(line);
    }
    if(group.lines.length)groups.push(group);
    const full=lines.join(' '), sentence=full.match(/Permanencia:\s*(\d+)\s+de\s+(\d+)\s+ISP[^.]*?(\d+)\s+sí[^.]*?(\d+)\s+tiene condiciones mixtas[^.]*?(\d+)\s+no aportan dato/i);
    const start=lines.findIndex((x,i)=>x==='Operador'&&lines[i+1]==='Menor tarifa (COP)'&&lines[i+4]==='Permanencia');
    const end=lines.findIndex((x,i)=>i>start&&x==='Consulta interactiva de cobertura');
    const prices=[];
    if(start>=0&&end>start){const rows=lines.slice(start+5,end);for(let i=0;i+4<rows.length;i+=5){const [name,price,speed,tv,term]=rows.slice(i,i+5);if(/^(\d{1,3}(\.\d{3})+|N\/D)$/.test(price))prices.push({name,price:price==='N/D'?null:Number(price.replace(/\./g,'')),speed,tv,term});}}
    return {groups,full,prices,permanence:sentence?{values:[+sentence[1],+sentence[3],+sentence[4],+sentence[5]],total:+sentence[2],source:sentence[0]}:null};
  }
  function render(data){
    const parsed=extract(data.content),sections=parsed.groups.filter(g=>!/^Contexto$/.test(g.title));
    const find=(name)=>sections.find(s=>new RegExp(name,'i').test(s.title));
    const intro=find('introducci[oó]n'),conclusion=find('conclusi[oó]n');
    const preview=(section)=>section?.lines.filter(x=>x.length>55).slice(0,2).join(' ')||'Consulta el documento completo en el detalle.';
    const stat=parsed.permanence;
    const axisFont={family:'Montserrat, system-ui, sans-serif',size:11};
    const grid={color:'rgba(255,255,255,.10)'};
    const tickColor='#d1d1d1';
    host.innerHTML='<header class="report-heading"><span>RELEVAMIENTOS · VILLAVICENCIO</span><h1>Exploración y competencia</h1><p>Un recorrido por el contexto territorial, la infraestructura y los operadores relevados.</p><div class="report-meta"><b>Borrador para revisión</b><span>Campo: 19–20 oct. 2026</span><span>Fuente actualizada: '+esc(data.modifiedTime?new Date(data.modifiedTime).toLocaleDateString('es-CO'):'sin fecha')+'</span></div></header>'+
      '<section class="report-callout"><span>LECTURA EJECUTIVA</span><h2>Una mirada al territorio</h2>'+p(preview(conclusion))+'</section>'+
      '<section class="report-block"><h2>Hallazgos del relevamiento</h2><div class="report-highlights">'+[['Contexto urbano','contexto urbano'],['Infraestructura','infraestructura de telecomunicaciones'],['Competencia','cobertura y competencia']].map(([title,key])=>'<article><h3>'+esc(title)+'</h3>'+p(preview(find(key)))+'</article>').join('')+'</div></section>'+
      (parsed.prices.length?'<section class="report-block"><h2>Precio × velocidad</h2><p>Ofertas documentadas por operador en el relevamiento: tarifa en COP y velocidad informada. Pasa el puntero o selecciona un punto para ver su información; las condiciones de las ofertas pueden variar.</p><div class="report-chart report-scatter"><canvas id="report-scatter" role="img" aria-label="Precio frente a velocidad por operador"></canvas></div><div id="report-scatter-choices" aria-live="polite"></div><div id="report-operator-detail-slot"></div></section>':'')+
      (parsed.prices.length?'<section class="report-block"><h2>Precios de ISP locales</h2><p>Menor tarifa documentada por operador, por mes. Las velocidades y la inclusión de TV varían; las ofertas no son necesariamente equivalentes.</p><div class="report-chart report-chart-tall"><canvas id="report-prices" role="img" aria-label="Menor tarifa documentada por operador"></canvas></div><details><summary>Ver como tabla</summary><div class="report-table-scroll"><table><thead><tr><th>Operador</th><th>Tarifa</th><th>Velocidad</th><th>TV</th><th>Permanencia</th></tr></thead><tbody>'+parsed.prices.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.price==null?'N/D':'$'+r.price.toLocaleString('es-CO'))+'</td><td>'+esc(r.speed)+'</td><td>'+esc(r.tv)+'</td><td>'+esc(r.term)+'</td></tr>').join('')+'</tbody></table></div></details></section>':'')+
      (stat?'<section class="report-block"><h2>Condiciones de permanencia</h2><p>Distribución de los ISP locales según el informe de origen. Las categorías reflejan lo documentado en el corte.</p><div class="report-chart"><canvas id="report-permanence" role="img" aria-label="Condiciones de permanencia de los ISP"></canvas></div><details><summary>Ver como tabla</summary><table><thead><tr><th>Condición</th><th>ISP</th></tr></thead><tbody>'+['Sin permanencia','Con permanencia','Condiciones mixtas','Sin dato'].map((x,i)=>'<tr><td>'+x+'</td><td>'+stat.values[i]+'</td></tr>').join('')+'</tbody></table></details>'+p(stat.source)+'</section>':'')+
      '<section class="report-block"><h2>Informe de campo</h2><p>Abre cada sección para consultar su contenido. Esta versión se alimenta del documento fuente y puede contener tablas presentadas como texto.</p>'+sections.map(s=>'<details><summary>'+esc(s.title)+'</summary>'+s.lines.map(p).join('')+'</details>').join('')+'</section>'+
      '<section class="report-block report-limit"><h2>Alcance y fuentes</h2><p>El relevamiento corresponde al 19 y 20 de octubre de 2026. Las observaciones puntuales no demuestran cobertura total o ausencia de operadores en un barrio completo. El documento original se consulta como fuente y esta presentación continúa en revisión.</p><a href="'+esc(data.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Abrir documento fuente ↗</a></section>';
    if(parsed.prices.length&&window.Chart){
      if(scatterChart)scatterChart.destroy();
      const offers=parsed.prices.map(r=>{const match=String(r.speed).match(/(\d+(?:[.,]\d+)?)\s*(?:Mbps|Mb)/i);return {...r,mbps:match?Number(match[1].replace(',','.')):null};}).filter(r=>r.price!==null&&r.mbps>0);
      const choices=document.getElementById('report-scatter-choices');
      scatterChart=new Chart(document.getElementById('report-scatter'),{type:'scatter',data:{datasets:[{label:'Ofertas relevadas',data:offers.map(r=>({x:r.mbps,y:r.price,offer:r})),backgroundColor:'#43ffa5',pointRadius:5,pointHoverRadius:8}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'nearest',intersect:true},onHover:(event,hits)=>{event.native.target.style.cursor=hits.length?'pointer':'default';},onClick:(event,hits,instance)=>{if(!hits.length)return;const selected=instance.data.datasets[hits[0].datasetIndex].data[hits[0].index];const same=offers.filter(r=>r.mbps===selected.x&&r.price===selected.y);choices.innerHTML='<p>Selecciona un operador para abrir su detalle:</p>'+same.map((r,i)=>'<button type="button" data-report-offer="'+i+'">'+esc(r.name)+'</button>').join('');choices.querySelectorAll('[data-report-offer]').forEach(button=>button.addEventListener('click',()=>{const r=same[Number(button.dataset.reportOffer)];window.FZ?.details?.open?.({operator:r.name,city:'Villavicencio',mode:'chart',slotId:'report-operator-detail-slot'});}));},plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>{const r=ctx.raw.offer;return [r.name,'Velocidad: '+r.speed,'Tarifa: $'+r.price.toLocaleString('es-CO'),'TV: '+r.tv,'Permanencia: '+r.term];}}}},scales:{x:{title:{display:true,text:'Velocidad (Mbps)',color:tickColor,font:axisFont},grid,ticks:{color:tickColor,font:axisFont}},y:{title:{display:true,text:'Precio ($)',color:tickColor,font:axisFont},grid,ticks:{color:tickColor,font:axisFont,callback:v=>'$'+Number(v).toLocaleString('es-CO')}}}}});
    }
    if(stat&&window.Chart){if(chart)chart.destroy();chart=new Chart(document.getElementById('report-permanence'),{type:'bar',data:{labels:['Sin permanencia','Con permanencia','Mixta','Sin dato'],datasets:[{label:'ISP locales',data:stat.values,backgroundColor:['#16a46f','#4582ce','#e3a24c','#a0aaa5'],borderRadius:6}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{enabled:true}},scales:{x:{beginAtZero:true,grid,ticks:{precision:0,color:tickColor,font:axisFont}},y:{grid:{display:false},ticks:{color:tickColor,font:axisFont,autoSkip:false}}}}});}
    if(parsed.prices.length&&window.Chart){if(priceChart)priceChart.destroy();const offers=parsed.prices.filter(r=>r.price!==null);priceChart=new Chart(document.getElementById('report-prices'),{type:'bar',data:{labels:offers.map(r=>r.name),datasets:[{label:'Menor tarifa',data:offers.map(r=>r.price),backgroundColor:'#16a46f',borderRadius:4}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,grid,ticks:{color:tickColor,font:axisFont,callback:v=>'$'+Number(v).toLocaleString('es-CO')}},y:{grid:{display:false},ticks:{color:tickColor,font:axisFont,autoSkip:false}}}}});}
  }
  function clearCharts(){
    for(const instance of [chart,priceChart,scatterChart])if(instance)instance.destroy();
    chart=priceChart=scatterChart=null;
  }
  function renderCompetition(data){
    const expected=['Nacionales','Barranquilla','Cartagena','Sincelejo','Montería','Turbaco','Santa Marta'];
    const sections=expected.map(name=>(data.sections||[]).find(s=>s.name===name));
    if(sections.some(s=>!s||!Array.isArray(s.rows)||s.rows.length<4))throw Error('REPORT_INCOMPLETE');
    const isNote=r=>['NOTAS','LECTURA','NACIONALES','ESTRATOS','TECNOLOGÍA','INTEGRACIÓN','ALCANCE','FUENTE REGULATORIA','FUENTE OPERADOR'].includes(r[0]);
    const noteMarkup=notes=>'<div class="report-cut-notes">'+notes.map(r=>{
      if(r[0]==='ESTRATOS'){
        const lines=String(r[1]||'').split(/(?<=\.)\s+(?=FTTH\b)/i);
        return '<p style="display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:.4em;align-items:start"><strong>'+esc(r[0])+':</strong><span>'+lines.map(esc).join('<br>')+'</span></p>';
      }
      return '<p><strong>'+esc(r[0])+':</strong> '+esc(r[1]||'')+'</p>';
    }).join('')+'</div>';
    // Hide missing evidence in the executive presentation, retaining it in the source.
    const cleanDetail=value=>String(value||'').replace(/\s*\(fórmula exacta por confirmar\)/gi,'').replace(/\s*Plazo y valor no informados\.?$/i,'').split(/\s*;\s*|\s+·\s+/).map(x=>x.trim()).filter(Boolean).filter(x=>!/(?:\bno informad[oa]s?\b|\bsin valor informado\b)\.?$/i.test(x)).join('; ');
    const detailMarkup=(d,operator)=>{
      const line=String(d||'');
      if(!line.startsWith('Instalación / afiliación: ')){
        const value=line.split(/\s+·\s+/).filter(x=>!/(?:\bno informad[oa]s?\b|\bsin valor informado\b)\.?$/i.test(x.trim())).join(' · ').trim();
        return value?'<p>'+(operator==='B-Group'?value.split(/\s+·\s+/).map(esc).join('<br>'):esc(value))+'</p>':'';
      }
      const fields=line.split(' | ');
      const labels=['Instalación / afiliación','Reconexión','Permanencia'];
      if(fields.length!==3||!fields.every((v,i)=>v.startsWith(labels[i]+': ')))return '';
      const available=fields.map((v,i)=>({label:labels[i],value:cleanDetail(operator==='Intalnet'&&i===0?v.slice(labels[i].length+2).replace(/\s*;\s*cámaras\s+\$20\.000\s*\(suma del combo no confirmada\)/i,''):v.slice(labels[i].length+2))})).filter(f=>f.value&&!(operator==='GigaRed'&&f.label==='Permanencia'));
      return available.length?'<dl class="cut-contract-grid">'+available.map(f=>'<div><dt>'+esc(f.label)+'</dt><dd>'+esc(f.value)+'</dd></div>').join('')+'</dl>':'';
    };
    // Public operator websites, transcribed from the city competition records.
    const operatorSites=Object.freeze({
      "B-Group": "https://bgrouping.net.co/",
      "Cable Éxito": "https://cableexito.com.co/afiliate.php",
      "Super Cable/Hogar Net": "https://www.supercable.com.co/",
      "Conexión Digital": "https://www.conexiondigital.co/",
      "GigaRed": "https://gigaredtelecomunicaciones.com/tarifas",
      "IDB-Fibra SAS": "https://www.idbfibrasas.com/",
      "Konekta": "https://www.konekta.com.co/",
      "TVC": "https://tvcolombiadigital.com/",
      "Balcom": "https://balcom.com.co/internet-hogar/",
      "OVTV": "https://ovtv.top/",
      "TV Cable Social - Monitor Space": "https://monitorspace.net/",
      "CableTelco - ImparTV": "https://impartv.com/sede/",
      "Colombia Más TV": "https://colombiamastv.co/oficinas_monteria/",
      "Intalnet": "https://intalnet.com/",
      "Starnet": "https://www.starnetsas.com/",
      "Pointline": "https://www.pointline.com.co/#/",
      "Cree": "https://www.cree.com.co/",
      "Dialnet": "https://dialnet.net/planes",
      "CaribeTech": "https://caribetech.net.co/",
      "PlusNet": "https://elinternetdefibraoptica.com/",
      "Ventelco": "https://www.ventelco.com/",
      "TVNorte": "https://tvn.com.co/santa-marta/"
    });
    const operatorHeading=name=>{
      const url=Object.prototype.hasOwnProperty.call(operatorSites,name)?operatorSites[name]:(Object.prototype.hasOwnProperty.call(operatorSites,String(name).split(' · ')[0])?operatorSites[String(name).split(' · ')[0]]:'');
      return url?'<a class="cut-operator-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(name+' — abrir sitio web en otra pestaña')+'">'+esc(name)+' <span aria-hidden="true">↗</span></a>':esc(name);
    };
    const sectionLabel=name=>name==='Nacionales'?'Operadores nacionales/incumbentes':name;
    const table=(section)=>{
      const rows=section.rows,header='<section class="report-block competition-cut-section" data-cut-section="'+esc(section.name)+'"'+(section.name==='Nacionales'?'':' hidden')+'><h2>'+esc(sectionLabel(section.name))+'</h2>';
      if(section.name==='Nacionales'){
        const headers=['Operadores','Tecnología',...(rows[2]||[]).slice(1,4).map(h=>String(h).replace(/\s*\/\s*mes$/i,''))];
        const body=rows.slice(3).filter(r=>r[0]&&!isNote(r)).map(r=>{
          const [tech,...names]=String(r[0]).split(' · ');
          const operators=names.join(' · ').replace(/Claro y Tigo \((?:red histórica|antes Movistar)\)/gi,'Claro y Tigo/Movistar');
          return [operators||'—',tech,...r.slice(1,4)];
        });
        const notes=rows.slice(3).filter(r=>r[0]==='ESTRATOS');
        return header+'<div class="report-table-scroll" style="max-height:none"><table class="cut-national-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+headers.map((_,j)=>j===0?'<th scope="row" style="font-weight:600">'+esc(r[j]||'—')+'</th>':'<td style="white-space:pre-line">'+esc(r[j]||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+noteMarkup(notes)+'</section>';
      }
      if(!rows.some(r=>r[7]==='operator')){
        const headers=rows[2]||[],body=rows.slice(3).filter(r=>r[0]&&!isNote(r)),notes=rows.slice(3).filter(r=>r[0]&&isNote(r));
        return header+'<div class="report-table-scroll" style="max-height:none"><table><thead><tr>'+headers.slice(0,4).map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+Array.from({length:4},(_,j)=>j===0?'<th scope="row" style="font-weight:600">'+esc(r[j]||'—')+'</th>':'<td style="white-space:pre-line">'+esc(r[j]||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+noteMarkup(notes)+'</section>';
      }
      const blocks=[],notes=[];let current=null;
      for(const r of rows.slice(2)){
        const tag=r[7];
        if(tag==='operator'){current={name:r[0],headers:[],prices:[],details:[]};blocks.push(current);}
        else if(tag==='header'&&current)current.headers=r.slice(0,7).filter(Boolean).map(h=>h==='Internet · TV sin confirmar'?'Internet':h);
        else if((tag==='price'||tag==='price_alt')&&current)current.prices.push(r.slice(0,current.headers.length));
        else if(tag==='detail'&&current)current.details.push(r[0]);
        else if(tag==='note')notes.push(r);
      }
      if(!blocks.length)throw Error('REPORT_MATRIX_EMPTY');
      if(section.name==='Cartagena'){
        const bg=blocks.findIndex(b=>b.name==='B-Group');
        if(bg>=0&&blocks.some(b=>b.name==='TVC')){
          const [card]=blocks.splice(bg,1);
          blocks.splice(blocks.findIndex(b=>b.name==='TVC')+1,0,card);
        }
      }
      // Orden visual: agrupar matrices estrechas y conservar las anchas a fila completa.
      if(section.name==='Montería'){
        const starnet=blocks.findIndex(b=>b.name==='Starnet');
        if(starnet>=0&&blocks.some(b=>b.name==='CableTelco - ImparTV')){
          const [card]=blocks.splice(starnet,1);
          blocks.splice(blocks.findIndex(b=>b.name==='CableTelco - ImparTV')+1,0,card);
        }
      }
      if(section.name==='Sincelejo'){
        const balcom=blocks.findIndex(b=>b.name==='Balcom');
        if(balcom>=0)blocks.push(blocks.splice(balcom,1)[0]);
      }
      const cards=blocks.map(b=>{const details=b.details.map(d=>detailMarkup(d,b.name)).join('');return '<article class="cut-matrix-card'+(b.headers.length>=4?' cut-matrix-wide':'')+'"><h3>'+operatorHeading(b.name)+'</h3>'+(b.headers.length?'<div class="cut-matrix-scroll"><table class="cut-matrix-table"><thead><tr>'+b.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+b.prices.map(r=>'<tr>'+b.headers.map((_,i)=>i===0?'<th scope="row">'+esc(r[i]||'—')+'</th>':'<td'+(r[i]==='—'?' class="cut-missing"':'')+'>'+esc(r[i]||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'')+(details?'<div class="cut-matrix-footer">'+details+'</div>':'')+'</article>';}).join('');
      const smallISPs=[],otherNotes=[];
      for(const note of notes){
        const value=String(note[1]||'');
        const match=value.match(/ISP (?:pequeños de alcance barrial|de alcance barrial):\s*([^\n]+)\.?$/i);
        if(!match){otherNotes.push(note);continue;}
        for(const name of match[1].replace(/\.$/,'').split(',').map(n=>n.trim()).filter(Boolean)){
          if(!smallISPs.includes(name))smallISPs.push(name);
        }
        const remainder=value.slice(0,match.index).trim();
        if(remainder)otherNotes.push([note[0],remainder]);
      }
      const smallTable=smallISPs.length?'<section class="cut-small-isps"><h3>ISP pequeños identificados ('+smallISPs.length+')</h3><div class="cut-small-isps-scroll"><table><thead><tr><th scope="col">N.º</th><th scope="col">Operador</th></tr></thead><tbody>'+smallISPs.map((name,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(name)+'</td></tr>').join('')+'</tbody></table></div><p class="cut-small-isps-note"><strong>Nota:</strong> Los demás operadores identificados son ISP de pequeña escala, con cobertura acotada a determinados barrios o sectores de la ciudad.</p></section>':'';
      return header+'<div class="cut-matrix-grid">'+cards+'</div>'+smallTable+noteMarkup(otherNotes)+'</section>';
    };
    host.innerHTML='<header class="report-heading cut-report-heading"><span>RELEVAMIENTOS</span><h1>Competencia</h1><p>Planes y precios por ciudad.</p><div class="report-meta"><b>Corte diciembre 2026</b></div></header>'+

      '<nav class="product-nav cut-city-nav" aria-label="Ciudades del informe" style="display:flex;flex-wrap:wrap;gap:6px">'+sections.map((s,i)=>'<button type="button" data-cut-city="'+esc(s.name)+'" aria-pressed="'+String(i===0)+'"'+(i===0?' aria-current="page"':'')+'>'+esc(sectionLabel(s.name))+'</button>').join('')+'</nav>'+
      sections.map(table).join('')+'<section class="report-block report-limit"><h2>Fuente y alcance</h2><p>Relevamiento comercial FIBRAZO; los importes no constituyen cotizaciones vigentes ni garantías de cobertura. Fuente corporativa de diciembre de 2026.</p><a href="https://docs.google.com/spreadsheets/d/19_VYQ8T7hFcEBJXDk1dcCaym0uc4GMWmsdkjH55ALA8/edit" target="_blank" rel="noopener noreferrer">Abrir consolidado corporativo ↗</a></section>';
    const buttons=host.querySelectorAll('[data-cut-city]'),panels=host.querySelectorAll('[data-cut-section]');
    buttons.forEach(button=>button.addEventListener('click',()=>{
      const city=button.dataset.cutCity;
      buttons.forEach(b=>{const selected=b.dataset.cutCity===city;b.setAttribute('aria-pressed',String(selected));if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
      panels.forEach(panel=>panel.hidden=panel.dataset.cutSection!==city);
    }));
  }
  async function show(key=activeKey){
    if(key!=='villavicencio'&&key!=='caribe-202612')key=activeKey;
    const auth=window.firebase?.auth(),user=auth?.currentUser;
    if(!user){host.textContent='Inicia sesión para consultar el informe.';return;}
    if(key==='caribe-202612'&&!String(user.email||'').trim().toLowerCase().endsWith('@fibrazo.com')){clearCharts();host.textContent='Acceso exclusivo para cuentas @fibrazo.com.';return;}
    if(!authObserved){authObserved=true;auth.onAuthStateChanged(next=>{if(!next||loadedUser&&next.uid!==loadedUser){requestNumber++;loadedKey=loadingKey=loadedUser=null;clearCharts();host.textContent='Selecciona un informe para cargarlo.';}});}
    activeKey=key;
    for(const [id,k] of [['report-villavicencio','villavicencio'],['report-caribe-202612','caribe-202612']]){
      const button=document.getElementById(id);
      if(button){const active=k===key;button.classList.toggle('report-active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
    }
    if(loadedKey===key&&loadedUser===user.uid)return;
    if(loadingKey===key&&loadedUser===user.uid)return;
    const seq=++requestNumber;
    clearCharts();loadedKey=null;loadingKey=key;loadedUser=user.uid;
    host.innerHTML='<p role="status">Cargando el informe desde la fuente corporativa…</p>';
    try{
      const token=await user.getIdToken();
      const preview=location.hostname==='fibrazo-competencia-qa-git-feat-vis-4f6fa2-fernandoemacchi-9206.vercel.app';
      const endpoint=(preview&&key==='villavicencio'?'/api/report-preview?report=':'https://fibrazo-forms.vercel.app/api/isps?report=')+encodeURIComponent(key);
      const response=await fetch(endpoint,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
      if(!response.ok)throw Error('REPORT_HTTP_'+response.status);
      const data=await response.json();
      if(seq!==requestNumber||auth.currentUser?.uid!==user.uid)return;
      if(key==='caribe-202612')renderCompetition(data);else render(data);
      loadedKey=key;
    }catch(e){
      if(seq!==requestNumber)return;
      console.warn('REPORT_LOAD_ERROR',e?.message||'unknown');
      const source=key==='caribe-202612'?'https://docs.google.com/spreadsheets/d/19_VYQ8T7hFcEBJXDk1dcCaym0uc4GMWmsdkjH55ALA8/edit':'https://docs.google.com/document/d/1XDJCVQtxBvyWfqKU4Z5IhtQDLJwKQNqwE4vhIHMAo5M/edit';
      host.innerHTML='<h2>Informe no disponible</h2><p>No fue posible consultar la fuente corporativa. Puedes volver a intentar o abrirla directamente.</p><button type="button" id="report-retry">Reintentar</button> <a href="'+source+'" target="_blank" rel="noopener noreferrer">Abrir fuente ↗</a>';
      document.getElementById('report-retry').addEventListener('click',()=>show(key));
    }finally{if(seq===requestNumber)loadingKey=null;}
  }
  const catalogToggle=document.getElementById('report-catalog-toggle'),catalog=document.getElementById('reports-catalog'),layout=document.querySelector('.reports-layout');
  catalogToggle?.addEventListener('click',()=>{const hidden=!catalog.hidden;catalog.hidden=hidden;catalogToggle.setAttribute('aria-expanded',String(!hidden));const label=hidden?'Mostrar listado':'Ocultar listado';catalogToggle.setAttribute('aria-label',label);catalogToggle.title=label;catalogToggle.querySelector('span').textContent=hidden?'›':'‹';layout.classList.toggle('catalog-collapsed',hidden);});
  document.getElementById('report-villavicencio')?.addEventListener('click',()=>show('villavicencio'));
  document.getElementById('report-caribe-202612')?.addEventListener('click',()=>show('caribe-202612'));
  document.getElementById('report-load')?.addEventListener('click',()=>show('villavicencio'));
  window.FibrazoReports={show};
})();
