(function conditionsQueries(){
  "use strict";

  const FZ=window.FZ;
  const {clean,fold,toNum,formatCOP,formatPeriod,rowOperator}=FZ.u;
  const labels={permanence:"Cláusula de permanencia",install:"Instalación / afiliación",reconnect:"Reconexión"};
  const fields=Object.keys(labels);
  const keys={
    permanence:"Cláusula de permanencia (sí / no)",
    duration:"Duración de permanencia",
    install:"Instalación / afiliación y costo"
  };
  const token=value=>fold(value).replace(/\W+/g," ").trim();
  const contains=(text,value)=>(" "+text+" ").includes(" "+token(value)+" ");
  const has={
    permanence:/\b(?:permanencia|minimo de meses|clausula)\b/,
    install:/\b(?:instalacion|instalar|afiliacion|inscripcion)\b/,
    reconnect:/\b(?:reconexion|reconectar|reconectan|reconecten|reconexiones|reactivacion)\b/
  };
  const recognized={
    no:/\b(?:sin (?:clausula(?: de permanencia)?|permanencia|costo|cobro|cargo)|gratis|gratuit[oa]|no (?:cobra|cobran|tiene|tienen|exige|exigen|aplica))\b/,
    clause:/\b(?:aplica|exige|obligatoria|obligatorio|con clausula|con permanencia|si)(?:\b|$)/,
    money:/\$\s*[1-9]\d*|\b[1-9]\d*(?:[.,]\d+)*\s*(?:cop|pesos|mil)\b/i
  };
  const info=(label,raw)=>{
    const value=FZ.details.commercialValue(label,raw);
    return /^(?:sin informacion|por confirmar|sin confirmar|sin validar|por validar|no (?:se )?(?:informad[oa]|reportad[oa]|especificad[oa]|indica|detalla|registra|confirmad[oa])|sin (?:dato|registro)|pendiente|n a|n d)\b/.test(token(value))?"":value;
  };

  function entries(state){
    return [...state.plans,...state.researchDetails.map(row=>({
      Ciudad:row.Ciudad_fuente,Operador_Normalizado:row.Operador_referencia
    }))];
  }

  function parse(question,context,state){
    const text=token(question);
    if(/\b(?:movil|prepago|pospago)\b/.test(text))return null;
    const requested=fields.filter(key=>has[key].test(text));
    const all=/\b(?:condiciones comerciales|condiciones de contratacion)\b/.test(text);
    const follow=context?.kind==="conditions"&&/^(?:y|tambien|ahora)\b/.test(text)&&
      !/\b(?:megas|mbps|gigas|velocidad|precio mensual|mensualidad|mas barato|mas caro)\b/.test(text);
    if(!requested.length&&!all&&!follow)return null;
    const available=entries(state);
    const scope=FZ.commercialQueries.parse(question,context,available)||FZ.commercialQueries.parse("Planes "+question,context,available);
    if(!scope)return null;
    const names=FZ.commercialQueries.catalog(available).operators;
    const named=names.find(name=>contains(text,name));
    const aliases=names.filter(name=>name.split(/\s*[-/]\s*/).some(part=>part!==name&&token(part).length>=5&&contains(text,part)));
    const generalList=/\b(?:que|cuales) operadores\b/.test(text);
    const operator=named||(aliases.length===1?aliases[0]:"")||(generalList?"":scope.operator||(follow?context.operator:""))||"";
    const plain=operator?(" "+text+" ").replace(" "+token(operator)+" "," ").trim():text;
    const service=/\binternet\s+(?:con\s+|mas\s+)?(?:tv|television)\b|\bcon (?:tv|television)\b/.test(plain)?"bundle":
      /\bsolo internet\b|\binternet sin (?:tv|television)\b/.test(plain)?"internet":follow?context.service:"all";
    const mode={};
    for(const key of requested){
      const noun={permanence:"(?:(?:clausula(?: de permanencia)?|permanencia))",install:"(?:instalacion|afiliacion|inscripcion)",reconnect:"(?:reconexion|reactivacion)"}[key];
      const negative=new RegExp("\\b(?:sin (?:costo (?:de |por )?|cobro (?:de |por )?)?|no (?:cobra[n]?|exige[n]?|tiene[n]?) (?:la )?)"+noun+
        "\\b|\\b"+noun+" (?:gratis|gratuita|sin (?:costo|cargo|clausula))\\b").test(plain);
      const positive=new RegExp("\\b(?:con |(?:cobra[n]?|tiene[n]?|exige[n]?) (?:la |un )?)(?:costo (?:de |por )?|cobro (?:de |por )?)?"+noun+
        "\\b|\\b"+noun+" (?:obligatoria|obligatorio|con costo)\\b").test(plain);
      if(negative)mode[key]="negative";
      else if(positive)mode[key]="positive";
    }
    return {...scope,type:"conditions",kind:"conditions",operator,service,
      requested:all?fields:requested.length?requested:context.requested,
      modes:operator?{}:requested.length?mode:follow?context.modes:{}};
  }

  function cleanAmounts(plans,field,zero,format){
    const values=[...new Set(plans.map(r=>toNum(r[field])).filter(n=>n!=null&&n>=0))].sort((a,b)=>a-b);
    return values.map(value=>value===0?zero:format(value));
  }

  function conditions(records,plans){
    const known=(label,values)=>[...new Set(values.map(value=>info(label,value)).filter(Boolean))].join(" · ");
    const permanence=known(keys.permanence,records.map(r=>[...new Set([info(keys.permanence,r[keys.permanence]),info(keys.duration,r[keys.duration])].filter(Boolean))].join(" · ")));
    const install=known(keys.install,records.map(r=>r[keys.install]));
    const reconnect=known("Reconexión",records.map(r=>clean(r["Beneficios y TV"]).match(/\bReconexi[oó]n(?: por mora)?:\s*([^\r\n]+)/i)?.[1]));
    return {
      permanence:permanence||cleanAmounts(plans,"Permanencia_Meses","Sin cláusula de permanencia",n=>n+" meses").join(" · "),
      install:install||cleanAmounts(plans,"Costo_Instalacion_COP","Sin costo",formatCOP).join(" · "),
      reconnect
    };
  }

  function strength(key,value){
    if(!value)return "";
    const normalized=token(value);
    const negative=recognized.no.test(normalized);
    const positive=key==="permanence"?/\b[1-9]\d*\s*mes(?:es)?\b/.test(normalized)||
      (!negative&&recognized.clause.test(normalized)):recognized.money.test(value)||
      (!negative&&/\b(?:con costo|con cargo|cobra[n]?|se paga)\b/.test(normalized));
    return positive&&negative?"conditional":positive?"positive":negative?"negative":"";
  }

  function analyze(query,state){
    const result={title:"Condiciones comerciales",text:"",tables:[],notes:[],sources:[],mode:"dashboard",
      updatedAt:state.plansLoadedAt||state.lastLoadAt||null};
    if(query.unknownCity)return {...result,text:"No encontré «"+query.unknownCity+"» en las ciudades disponibles."};
    if(!query.cities.length)return {...result,text:"Indica la ciudad para consultar las condiciones comerciales registradas."};
    if(query.cities.length>3)return {...result,text:"Indica hasta tres ciudades por consulta."};
    const notes=[];
    for(const city of query.cities){
      const cityPlans=state.plans.filter(row=>token(row.Ciudad)===token(city)&&FZ.commercialQueries.usable(row));
      const cityRecords=state.researchDetails.filter(row=>token(row.Ciudad_fuente)===token(city));
      const period=query.period||[...cityPlans,...cityRecords].map(r=>clean(r.Periodo_Corte))
        .filter(p=>/^\d{4}-\d{2}$/.test(p)&&(!query.month||p.endsWith("-"+query.month))).sort().at(-1);
      const groups=new Map();
      const add=(name,row,field)=>{
        if(!name||query.operator&&token(name)!==token(query.operator))return;
        const id=token(name);
        if(!groups.has(id))groups.set(id,{name,plans:[],records:[]});
        groups.get(id)[field].push(row);
      };
      cityPlans.filter(r=>r.Periodo_Corte===period&&(query.service==="all"||FZ.commercialQueries.planType(r)===query.service))
        .forEach(r=>add(rowOperator(r),r,"plans"));
      cityRecords.filter(r=>r.Periodo_Corte===period).forEach(r=>{
        if(query.service!=="all"&&!groups.has(token(r.Operador_referencia)))return;
        add(r.Operador_referencia,r,"records");
      });
      const rows=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,"es")).map(group=>({
        name:group.name,values:conditions(group.records,group.plans)
      }));
      const matches=rows.filter(({values})=>query.requested.every(key=>{
        const filter=query.modes[key],qualifier=strength(key,values[key]);
        return !filter||filter===qualifier||filter==="positive"&&qualifier==="conditional";
      }));
      const known=matches.filter(({values})=>query.requested.some(key=>values[key]));
      const shown=query.operator?matches:known;
      const title=[city,period?formatPeriod(period):"",query.service==="bundle"?"Internet + TV":query.service==="internet"?"Solo internet":""].filter(Boolean).join(" · ");
      if(!shown.length){
        notes.push(title+" — No hay condiciones documentadas que coincidan con la consulta.");
        continue;
      }
      const missing=rows.length-rows.filter(({values})=>query.requested.every(key=>values[key])).length;
      if(query.operator)notes.push(title+" — "+shown[0].name+". "+query.requested.map(key=>labels[key]+": "+(shown[0].values[key]||"Por confirmar")).join(". "));
      else notes.push(title+" — "+known.length+" "+(known.length===1?"operador con datos registrados":"operadores con datos registrados")+" para esta consulta."+
        (missing?" "+missing+" "+(missing===1?"operador tiene":"operadores tienen")+" al menos una condición solicitada por confirmar.":"")+
        (shown.length>12?" Se muestran los primeros 12 por orden alfabético.":""));
      result.tables.push({title,columns:["Operador",...query.requested.map(key=>labels[key])],
        rows:shown.slice(0,12).map(r=>[r.name,...query.requested.map(key=>r.values[key]||"Por confirmar")])});
    }
    result.text=notes.join("\n\n");
    result.sources=[
      {label:"Fichas comerciales",url:"https://docs.google.com/spreadsheets/d/"+FZ.BASE_SHEET_ID+"/edit#gid=30011601"},
      {label:"Planes históricos de Competencia",url:"https://docs.google.com/spreadsheets/d/"+FZ.BASE_SHEET_ID+"/edit#gid=1372196091"}
    ];
    result.notes=["Las fichas pueden incluir condiciones por plan, promoción o segmento. «Por confirmar» indica que el cargo o la cláusula no están documentados para ese corte."];
    if(state.sourceHealth?.researchDetails?.ok===false)result.notes.push("La última actualización de las fichas no se completó. Se muestra la información cargada que esté disponible.");
    return result;
  }

  FZ.conditionsQueries={parse,analyze,entries};
})();
