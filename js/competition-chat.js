(function competitionChat(){
  "use strict";

  const FZ=window.FZ;
  const forms="https://fibrazo-forms.vercel.app";
  const endpoint=forms+"/api/access?chat=1&scope=competition";
  const make=(tag,className,text)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=text;
    return node;
  };
  const button=(className,text)=>Object.assign(make("button",className,text),{type:"button"});
  const trigger=button("fbz-chat-launch","Consultar datos");
  const overlay=make("div","fbz-chat-overlay");
  const panel=make("section","fbz-chat-panel");
  const title=make("h2","","Asistente de competencia");
  const close=button("fbz-chat-close","Cerrar ×");
  const intro=make("p","fbz-chat-intro","Consulta precios, velocidades y condiciones de los operadores por ciudad. Puedes seguir preguntando sobre el mismo corte o cambiar la ciudad.");
  const label=make("label","","Ciudad de contexto");
  const city=make("select");
  const shortcuts=make("div","fbz-chat-shortcuts");
  const log=make("div","fbz-chat-log");
  const form=make("form","fbz-chat-form");
  const input=make("textarea");
  const send=Object.assign(make("button","","Consultar"),{type:"submit"});
  const status=make("p","fbz-chat-status");
  const header=make("header","fbz-chat-header");
  const controls=make("div","fbz-chat-context");
  const style=make("link");

  style.rel="stylesheet";
  style.href=forms+"/dashboard-chat.css?v=107";
  document.head.append(style);
  trigger.hidden=true;
  trigger.setAttribute("aria-haspopup","dialog");
  trigger.setAttribute("aria-controls","fbz-competition-dialog");
  trigger.setAttribute("aria-expanded","false");
  overlay.hidden=true;
  title.id="fbz-chat-title";
  panel.id="fbz-competition-dialog";
  panel.setAttribute("role","dialog");
  panel.setAttribute("aria-modal","true");
  panel.setAttribute("aria-labelledby",title.id);
  city.id="fbz-chat-city";
  label.htmlFor=city.id;
  log.setAttribute("role","log");
  log.setAttribute("aria-label","Conversación");
  log.setAttribute("aria-live","polite");
  input.rows=2;
  input.maxLength=1200;
  input.placeholder="Ej.: ¿Qué operador ofrece más megas en Cartagena y cuánto cuesta?";
  input.setAttribute("aria-label","Tu pregunta");
  status.setAttribute("role","status");

  header.append(title,close);
  controls.append(label,city);
  form.append(input,send);
  panel.append(header,intro,controls,shortcuts,log,form,status);
  overlay.append(panel);
  (document.querySelector('#app .hero-header') || document.body).append(trigger);
  document.body.append(overlay);

  let sessionUid="",permission=null,busy=false,epoch=0,controller,lastQuery=null,opener=null;
  function user(){return window.firebase.auth().currentUser;}

  async function request(body){
    const current=user();
    if(!current||current.uid!==sessionUid)throw Error("Inicia sesión para consultar.");
    controller=new AbortController();
    const active=controller;
    const timeout=setTimeout(()=>active.abort(),32000);
    try{
      const token=await current.getIdToken();
      if(active.signal.aborted||user()?.uid!==current.uid)throw Error("La sesión cambió.");
      const response=await fetch(endpoint,{method:body?"POST":"GET",headers:{
        Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})
      },...(body?{body:JSON.stringify({...body,scope:"competition"})}:{}),signal:active.signal,cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||"No fue posible consultar.");
      return result;
    }catch(error){
      if(error.name==="AbortError")throw Error("La consulta tardó demasiado. Intenta nuevamente.");
      throw error;
    }finally{clearTimeout(timeout);}
  }

  function answer(result){
    const card=make("article","fbz-chat-answer");
    card.append(make("h3","",result.title),make("p","fbz-chat-text",result.text));
    for(const table of result.tables||[]){
      const wrap=make("div","fbz-chat-table-wrap");
      wrap.tabIndex=0;
      wrap.setAttribute("role","region");
      wrap.setAttribute("aria-label",table.title);
      const grid=make("table"),head=make("thead"),headerRow=make("tr"),body=make("tbody");
      for(const column of table.columns){
        const th=make("th","",column);
        th.scope="col";
        headerRow.append(th);
      }
      head.append(headerRow);
      for(const values of table.rows){
        const row=make("tr");
        for(const value of values)row.append(make("td","",String(value??"")));
        body.append(row);
      }
      grid.append(head,body);
      wrap.append(grid);
      card.append(make("h4","",table.title),wrap);
    }
    if(result.notes?.length){
      const notes=make("ul","fbz-chat-notes");
      for(const note of result.notes)notes.append(make("li","",note));
      card.append(notes);
    }
    const sources=make("div","fbz-chat-sources");
    for(const source of result.sources||[]){
      try{
        const url=new URL(source.url);
        if(url.protocol!=="https:"||url.hostname!=="docs.google.com")continue;
        const link=make("a","",source.label+" ↗");
        Object.assign(link,{href:url.href,target:"_blank",rel:"noopener noreferrer"});
        sources.append(link);
      }catch(_){}
    }
    card.append(sources);
    if(result.updatedAt){
      const date=new Date(result.updatedAt).toLocaleString("es-CO",{timeZone:"America/Bogota"});
      const origin=result.mode==="dashboard"?"Datos cargados en el Dash":result.mode==="ai"?"Consulta interpretada con IA":"Consulta de relevamiento";
      card.append(make("p","fbz-chat-meta",origin+" · "+date));
    }
    if(result.notice)card.append(make("p","fbz-chat-notice",result.notice));
    log.append(card);
    card.previousElementSibling?.scrollIntoView({block:"nearest"});
    while(log.children.length>16)log.firstChild.remove();
  }

  function inheritedContext(){
    return lastQuery||{cities:city.value?[city.value]:[],period:""};
  }

  async function ask(question){
    if(!permission||busy||!user()||user().uid!==sessionUid)return;
    const run=epoch;
    busy=true;
    send.disabled=true;
    status.textContent="Consultando los datos…";
    log.append(make("p","fbz-chat-question",question));
    try{
      const context=inheritedContext();
      const conditions=FZ.conditionsQueries.parse(question,context,FZ.state);
      const query=conditions||FZ.commercialQueries.parse(question,context,FZ.state.plans);
      const result=conditions?FZ.conditionsQueries.analyze(conditions,FZ.state):query?FZ.commercialQueries.analyze(query,FZ.state):
        await request({question,context:{cities:context.cities,period:context.period}});
      if(run!==epoch)return;
      answer(result);
      const next=query||result.query;
      if(next?.cities?.length&&next.cities.length<=3&&!next.unknownCity){
        lastQuery=next;
        city.value=next.cities.length===1?next.cities[0]:"";
      }
      status.textContent="";
      input.value="";
    }catch(error){
      if(run===epoch){log.append(make("p","fbz-chat-error",error.message));status.textContent="";}
    }finally{
      if(run===epoch){busy=false;send.disabled=false;}
    }
  }

  for(const [labelText,question] of [
    ["Mayor velocidad","¿Cuál es el operador con más megas y cuánto cuesta su plan?"],
    ["Precios y velocidades","¿Cuál es el rango de precios y velocidades?"],
    ["Internet + TV más económico","¿Cuál es el menor precio de Internet + TV?"],
    ["Condiciones comerciales","¿Qué condiciones comerciales tienen los operadores?"]
  ]){
    const chip=button("",labelText);
    chip.onclick=()=>ask(question);
    shortcuts.append(chip);
  }
  form.onsubmit=event=>{event.preventDefault();const question=input.value.trim();if(question)ask(question);};
  city.onchange=()=>{lastQuery=null;};
  function hide(){
    overlay.hidden=true;
    trigger.setAttribute("aria-expanded","false");
    opener?.focus();
  }
  close.onclick=hide;
  overlay.onclick=event=>{if(event.target===overlay)hide();};
  panel.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();hide();}
    if(event.key!=="Tab")return;
    const items=[...panel.querySelectorAll("button,select,textarea,a,[tabindex='0']")].filter(node=>!node.disabled&&!node.hidden);
    const first=items[0],last=items.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });

  trigger.onclick=async()=>{
    opener=document.activeElement;
    overlay.hidden=false;
    trigger.setAttribute("aria-expanded","true");
    close.focus();
    if(permission||busy)return;
    const run=epoch;
    busy=true;
    send.disabled=true;
    status.textContent="Cargando ciudades…";
    try{
      const catalog=await request();
      if(run!==epoch)return;
      const available=[...new Set([...(catalog.cities||[]),...FZ.commercialQueries.catalog(FZ.conditionsQueries.entries(FZ.state)).cities])]
        .filter(name=>FZ.u.fold(name)!=="nacional").sort((a,b)=>a.localeCompare(b,"es"));
      city.replaceChildren(new Option("Indica una ciudad en tu pregunta",""),...available.map(name=>new Option(name,name)));
      const selected=FZ.filters.selectedSingleCity();
      if(available.includes(selected))city.value=selected;
      permission=catalog;
      status.textContent="Puedes comparar hasta tres ciudades. Si no indicas un corte, se usa el último disponible de cada ciudad.";
    }catch(error){if(run===epoch)status.textContent=error.message;}
    finally{if(run===epoch){busy=false;send.disabled=false;}}
  };

  window.firebase.auth().onAuthStateChanged(current=>{
    epoch++;
    controller?.abort();
    sessionUid=current?.uid||"";
    permission=null;
    lastQuery=null;
    busy=false;
    log.replaceChildren();
    city.replaceChildren();
    input.value="";
    status.textContent="";
    send.disabled=false;
    trigger.hidden=!current;
    trigger.setAttribute("aria-expanded","false");
    overlay.hidden=true;
  });
})();
