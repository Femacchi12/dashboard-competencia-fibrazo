(function competitionQueries(){
  "use strict";

  const FZ=window.FZ;
  const {clean,fold,toNum,formatCOP,formatNum,formatPeriod,rowOperator}=FZ.u;
  const words=value=>fold(value).replace(/[^a-z0-9]+/g," ").trim();
  const contains=(text,value)=>(" "+text+" ").includes(" "+words(value)+" ");
  const list=values=>[...new Set(values.filter(Boolean))];
  const spanish=new Intl.ListFormat("es-CO",{style:"long",type:"conjunction"});
  const sources=[
    {label:"Planes históricos de Competencia",url:"https://docs.google.com/spreadsheets/d/"+FZ.BASE_SHEET_ID+"/edit#gid=1372196091"}
  ];
  const stages={internet:"Solo internet",bundle:"Internet + TV",all:"Solo internet e internet + TV"};
  const months="enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");

  function catalog(entries){
    return {
      cities:list(entries.map(row=>clean(row.Ciudad)).filter(city=>words(city)!=="nacional")).sort((a,b)=>a.localeCompare(b,"es")),
      operators:list(entries.map(rowOperator)).sort((a,b)=>b.length-a.length)
    };
  }

  function parse(question,context,entries){
    const text=words(question);
    if(!text||/\b(?:estratos?|cobertura|abonados|hogares|movil|prepago|pospago|prediccion)\b/.test(text)) return null;

    const names=catalog(entries);
    const input=text.replace(/\bcartagena de indias\b/g,"cartagena");
    const named=names.cities.filter(city=>contains(input,city))
      .sort((a,b)=>input.indexOf(words(a))-input.indexOf(words(b)));
    const operatorNames=names.operators.filter(name=>contains(input,name));
    const operator=operatorNames.find(name=>!operatorNames.some(other=>other!==name&&contains(words(other),name)))
      ||(contains(input,"TBC")?names.operators.find(name=>contains(words(name),"TV Colombia Digital")):"")||"";
    const month=months.findIndex(name=>contains(input,name))+1;
    const monthPrefix=month?String(month).padStart(2,"0"):"";
    const explicitPeriod=fold(question).match(/\b20\d{2}-(?:0[1-9]|1[0-2])\b/)?.[0];
    const year=input.match(/\b20\d{2}\b/)?.[0];

    const priceWords=/\b(?:precios?|valores?|costos?|cuesta|cuestan|tarifas?|barat[oa]s?|car[oa]s?|economico[s]?|economica[s]?|paga[nr]?|mensualidad)\b/.test(input);
    const speedWords=/\b(?:gigas?|gbps|mbps|megas?|velocidades?|velocidad|rapid[oa]s?|lent[oa]s?|subida|bajada)\b/.test(input);
    const fastest=/\b(?:mas (?:rapido|rapida|veloz|megas|velocidad)|(?:mayor|maxima|maximo) (?:velocidad|megas)|mejor velocidad)\b/.test(input);
    const asksWinnerPrice=/\b(?:cuanto (?:cuesta|vale)|a que precio|y su precio|y el precio|cuanto se paga)\b/.test(input);
    const associatedPrice=asksWinnerPrice&&(fastest||context?.type==="speed"&&/^(?:y )?(?:cuanto (?:cuesta|vale)|su precio)$/.test(input));
    const planWords=/\b(?:planes?|ofertas?|paquetes?|ranking|top)\b/.test(input);
    const tv=/\b(?:tv|television|combo|paquete)\b/.test(input);
    const service=/\b(?:todos los servicios|ambas modalidades|cualquier modalidad)\b/.test(input)?"all":tv?"bundle":
      /\binternet\b/.test(input)?"internet":"";
    const fit=/\b(?:rango|rangos|minimos y maximos|minimo y maximo|mas alto y mas bajo|desde cuanto hasta cuanto|de cuanto a cuanto)\b/.test(input);
    const low=/\b(?:menor|baj[oa]s?|minim[oa]s?|barat[oa]s?|economic[oa]s?|lent[oa]s?|menos megas|menos velocidad)\b/.test(input);
    const high=fastest||/\b(?:mayor(?:es)?|alt[oa]s?|maxim[oa]s?|car[oa]s?|rapido|superior(?:es)?)\b/.test(input);
    const quickFollowup=/^(?:y |tambien |ahora )/.test(input)||(!priceWords&&!speedWords&&!planWords&&named.length>0);
    const follows=!!context?.type&&(named.length||operator||service||low||high||explicitPeriod||month||quickFollowup||associatedPrice);
    if(/\b(?:resumen|presencia|relevamiento)\b/.test(input)&&!priceWords&&!speedWords&&!planWords)return null;
    if(!priceWords&&!speedWords&&!planWords&&!(operator&&tv)&&!follows) return null;

    const type=associatedPrice?"speed":priceWords&&speedWords?"both":priceWords?"price":speedWords?"speed":
      (follows?context.type:"both");
    const order=fit?"range":low?"lowest":high?"highest":(follows?context.order:"")||(type==="price"?"lowest":type==="speed"?"highest":"range");
    const priceKind=/\b(?:promociones?|promocional(?:es)?|descuentos?)\b/.test(input)?"promotion":
      /\b(?:precio (?:regular|de lista)|sin (?:promocion|descuento))\b/.test(input)?"regular":
      follows?context.priceKind||"listed":"listed";
    const speedField=/\b(?:subida|carga)\b/.test(input)?"Velocidad_Subida_Mbps":
      /\b(?:bajada|descarga)\b/.test(input)?"Velocidad_Bajada_Mbps":
      (follows&&context.speedField)||"Velocidad_Bajada_Mbps";
    const top=input.match(/\b(?:top|primeros?|primeras?|los|las)\s+(\d{1,2})\s*(?:operadores?|planes?|ofertas?|mas\b|mejores?\b|$)/);
    const limit=top?Math.max(1,Math.min(Number(top[1]),10)):follows?context.limit||5:5;
    const ranked=fold(question).match(/\b(?:menos de|por debajo de|hasta|maximo de|presupuesto de)\s*(?:cop\s*)?\$?\s*(\d{1,3}(?:\.\d{3})+|\d{1,7})(?:\s*(mil|k|pesos|cop))?\b/);
    const ceiling=ranked&&(ranked[2]||toNum(ranked[1])>=1000)?toNum(ranked[1])*(["mil","k"].includes(ranked[2])?1000:1):null;
    const minSpeed=input.match(/\b(?:al menos|desde|minimo de|mas de)\s+(\d{1,5})\s*(megas?|mbps|gigas?|gbps)\b/);
    const minimum=minSpeed?{value:Number(minSpeed[1])*(minSpeed[2].startsWith("g")?1000:1),exclusive:minSpeed[0].startsWith("mas de")}:null;
    const allowedBudget=ceiling==null?null:{value:ceiling,exclusive:/menos de|por debajo/.test(ranked[0])};
    const unknownCity=!named.length&&input.match(/\ben (?!la |el |los |las |cualquier |una |solo |internet |tv |fibra |tecnologia |estrato |promocion |todos |ambas |orden |formato |enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|20\d{2})([a-z][a-z ]{2,42})(?=$|\bcon\b|\bpor\b)/)?.[1]?.trim();
    const usesContext=!!context?.type;
    return {
      type,order,priceKind,speedField,limit,unknownCity:unknownCity||"",
      cities:named.length?named:context?.cities||[],
      service:service||(usesContext&&follows?context.service:"")||"all",
      operator:operator||(follows&&(!named.length||quickFollowup)?context.operator:"")||"",
      period:explicitPeriod||(year&&monthPrefix?year+"-"+monthPrefix:"")||(!month&&context?.period)||"",
      month:!explicitPeriod&&!year?monthPrefix||context?.month||"":"",
      budget:allowedBudget||(follows&&quickFollowup?context.budget:null)||null,
      minimum:minimum??(follows&&quickFollowup?context.minimum:null),
      byOperator:/\boperadores\b/.test(input)||!!(top&&follows&&context.byOperator)
    };
  }

  function planType(row){
    const service=words(row.Tipo_Servicio);
    if(!contains(service,"internet")&&!/^(?:duo|combo)/.test(service)) return "";
    const tv=fold(row.TV_Incluida);
    return /\b(?:tv|television|iptv|streaming)\b/.test(service)||tv==="si"?"bundle":"internet";
  }

  function usable(row){
    const status=words(row.Estado_Vigencia);
    const segment=words(row.Segmento);
    return words(row.Modalidad)==="mensual"&&planType(row)&&!row._benchmarkExcluded&&words(rowOperator(row))!=="fibrazo"&&
      !/\b(?:corporativ\w*|empresari\w*|pyme\w*|negocios?)\b/.test(segment)&&
      !/vencid|inactiv|descartad|subsid/.test(status)&&!/\b(?:subsid\w*|no presta servicio)\b/.test(words(row.Nombre_Plan)+" "+words(row.Estado_Presencia));
  }

  function priceFor(row,kind){
    const regular=toNum(row.Precio_Regular_COP),promotion=toNum(row.Precio_Promocional_COP);
    if(kind!=="promotion"&&regular>0)return {value:regular,label:"Regular"};
    if(kind!=="regular"&&promotion>0)return {value:promotion,label:"Promocional"};
    return {value:null,label:""};
  }

  function ranked(rows,field,descending,byOperator){
    const sorted=rows.filter(row=>row[field]>0).sort((a,b)=>(descending?b[field]-a[field]:a[field]-b[field])||
      (field==="speed"?(a.value??Infinity)-(b.value??Infinity):(b.speed||0)-(a.speed||0))||
      a.operator.localeCompare(b.operator,"es"));
    if(!byOperator)return sorted;
    const seen=new Set();
    return sorted.filter(row=>{const name=words(row.operator);if(seen.has(name))return false;seen.add(name);return true;});
  }

  function analyze(query,state){
    const result={title:"Consulta comercial",text:"",tables:[],notes:[],sources:[],mode:"dashboard",updatedAt:state.plansLoadedAt||state.lastLoadAt||null};
    if(query.unknownCity) return {...result,text:"No encontré «"+query.unknownCity+"» entre las ciudades con datos en el Dash. Selecciona una ciudad o escribe su nombre completo."};
    if(query.cities.length>3) return {...result,text:"Indica hasta tres ciudades por consulta."};
    if(!query.cities.length) return {...result,text:"¿De qué ciudad quieres consultar los datos? Puedes seleccionarla arriba o escribirla en tu pregunta."};
    if(!state.plansLoadedAt&&!state.plans.length) return {...result,text:"Los planes todavía no están cargados. Usa «Actualizar» en el Dash y vuelve a consultar."};
    result.sources=sources;
    if(state.sourceHealth?.plans?.ok===false) result.notes.push("La última lectura falló. La consulta usa el último corte que se pudo cargar.");

    const heading=query.speedField==="Velocidad_Subida_Mbps"?"Subida":"Bajada";
    const parts=[];
    for(const city of query.cities){
      const cityRows=state.plans.filter(row=>words(row.Ciudad)===words(city)&&usable(row));
      const period=query.period||list(cityRows.map(r=>clean(r.Periodo_Corte))).filter(p=>/^\d{4}-\d{2}$/.test(p)&&(!query.month||p.endsWith("-"+query.month))).sort().at(-1);
      const rows=cityRows.filter(row=>row.Periodo_Corte===period&&
        (query.service==="all"||planType(row)===query.service)&&(!query.operator||words(rowOperator(row))===words(query.operator)))
        .map(row=>({...priceFor(row,query.priceKind),operator:rowOperator(row),speed:toNum(row[query.speedField]),service:stages[planType(row)],tech:clean(row.Tecnologia)||"—"}))
        .filter(row=>(!query.budget||(row.value>0&&(query.budget.exclusive?row.value<query.budget.value:row.value<=query.budget.value)))&&
          (!query.minimum||(row.speed>0&&(query.minimum.exclusive?row.speed>query.minimum.value:row.speed>=query.minimum.value)))&&
          (query.priceKind==="listed"||row.value>0));
      const scope=[city,period?formatPeriod(period):"",stages[query.service],query.operator,
        query.priceKind==="promotion"?"Precios promocionales":query.priceKind==="regular"?"Precios regulares":"",
        query.budget?(query.budget.exclusive?"Menos de ":"Hasta ")+formatCOP(query.budget.value):"",
        query.minimum?(query.minimum.exclusive?"Más de ":"Desde ")+formatNum(query.minimum.value)+" Mbps":""].filter(Boolean).join(" · ");
      const comparable=rows.filter(row=>query.type==="price"?row.value>0:query.type==="speed"?row.speed>0:row.value>0||row.speed>0);
      if(!period||!comparable.length){
        parts.push(scope+"\nNo hay planes comparables con los filtros indicados en los datos cargados.");
        continue;
      }

      const orders=query.order==="range"?[false,true]:[query.order==="highest"];
      const results=[];
      const extremes=[];
      const columns=["Operador","Precio al mes",heading+" (Mbps)","Servicio","Tecnología"];
      const cells=p=>[p.operator,p.value>0?formatCOP(p.value)+(p.label==="Promocional"?" (promo)":""):"—",
        p.speed>0?formatNum(p.speed):"—",p.service,p.tech];
      for(const [field,titles] of [["value",["Menor precio","Mayor precio"]],["speed",["Menor velocidad de "+heading.toLowerCase(),"Mayor velocidad de "+heading.toLowerCase()]]]){
        if(field==="value"&&query.type==="speed"||field==="speed"&&query.type==="price")continue;
        for(const descending of orders){
          const matches=ranked(comparable,field,descending,query.byOperator);
          if(!matches.length)continue;
          const winners=matches.filter(p=>p[field]===matches[0][field]);
          const leaders=spanish.format(list(winners.map(p=>p.operator)));
          const amount=field==="value"?formatCOP(matches[0].value):formatNum(matches[0].speed)+" Mbps";
          const details=field==="speed"&&winners.length===1&&winners[0].value>0?
            " ("+formatCOP(winners[0].value)+" al mes"+(winners[0].label==="Promocional"?", promocional":"")+")":"";
          const title=titles[Number(descending)];
          results.push(title+" — "+amount+", "+leaders+details+".");
          if(query.order==="range")extremes.push([title,...cells(winners[0])]);
          else result.tables.push({title:city+" · "+title,columns,rows:matches.slice(0,query.limit).map(cells)});
        }
      }
      if(extremes.length)result.tables.push({title:city+" · Rangos registrados",columns:["Extremo",...columns],rows:extremes});
      parts.push(scope+"\n"+results.join("\n")+"\n"+formatNum(comparable.length)+" "+(comparable.length===1?"plan mensual comparable":"planes mensuales comparables")+".");
    }
    result.text=parts.join("\n\n");
    result.notes.push("La consulta usa los planes registrados en el corte indicado. Los precios son mensuales y las promociones aparecen identificadas.");
    return result;
  }

  FZ.commercialQueries={catalog,parse,analyze,usable,planType};
})();
