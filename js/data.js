(function dataModule(){
  "use strict";
  const FZ=window.FZ;
  if(!FZ) throw new Error("FZ core not loaded");
  const {clean,fold,toNum,formatYearMonth,periodValue,periodSortValue,formatPeriod,rowOperator}=FZ.u;
  const state=FZ.state;

  function csvUrl(source){
    const params=new URLSearchParams({
      tqx:"out:csv",
      gid:source.gid,
      headers:"1",
      cb:String(Date.now())
    });
    if(source.range) params.set("range",source.range);
    return "https://docs.google.com/spreadsheets/d/"+FZ.BASE_SHEET_ID+"/gviz/tq?"+params.toString();
  }

  function normalizeThousands(text){
    return text.replace(/\$?-?\d{1,3}(?:\.\d{3})+(?:,\d+)?/g,value=>value.replace(/\./g,""));
  }

  function normalizeTechnology(value){
    const raw=clean(value);
    const normalized=fold(raw);
    if(!normalized) return "Sin validar";

    const hasFtth=/\bftth\b|\bgpon\b/.test(normalized);
    const hasHfc=/\bhfc\b|\bdocsis\b/.test(normalized);
    const hasWireless=/radio|radioenlace|antena|wireless|\bfwa\b|\bwisp\b|inalambr|satelit|\bleo\b|microonda/.test(normalized);
    const hasGenericFiber=/fibra/.test(normalized);

    // If the source names more than one incompatible access technology,
    // the exact technology depends on location and must stay unvalidated.
    if((hasFtth&&hasHfc)||(hasGenericFiber&&hasWireless)) return "Sin validar";
    if(hasFtth) return "FTTH";
    if(hasHfc) return "HFC";
    if(hasWireless) return "Antena/Wireless";
    return "Sin validar";
  }

  function parseCSV(text){
    const rows=[]; let row=[],field="",quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i],next=text[i+1];
      if(c==='"'){
        if(quoted&&next==='"'){field+='"';i++;} else quoted=!quoted;
      }else if(c===","&&!quoted){
        row.push(field); field="";
      }else if((c==="\n"||c==="\r")&&!quoted){
        if(c==="\r"&&next==="\n")i++;
        row.push(field);
        if(row.some(v=>v!=="")) rows.push(row);
        row=[]; field="";
      }else field+=c;
    }
    if(field.length||row.length){row.push(field);rows.push(row);}
    if(!rows.length) return [];
    const headers=rows[0].map(clean);
    return rows.slice(1).map(r=>Object.fromEntries(headers.map((h,i)=>[h,clean(r[i]??"")])));
  }

  async function fetchCsv(source){
    const user=window.firebase?.auth()?.currentUser;
    if(!user) throw new Error("Inicia sesión para consultar las fuentes.");
    const token=await user.getIdToken();
    const key=source.gid+":"+(source.range||"");
    const base="https://fibrazo-forms.vercel.app";
    const res=await fetch(base+"/api/isps?dataset="+encodeURIComponent(key),{cache:"no-store",headers:{Authorization:"Bearer "+token}});
    if(!res.ok) throw new Error(source.label+": HTTP "+res.status);
    const payload=await res.json();
    if(!Array.isArray(payload.values)) throw new Error(source.label+": respuesta inválida.");
    const [header=[],...rows]=payload.values;
    const headers=header.map(clean);
    return rows.filter(row=>row.some(v=>v!==""&&v!=null)).map(row=>Object.fromEntries(headers.map((h,i)=>[h,clean(row[i]??"")])));
  }

  function operatorShownInDashboard(op){
    return fold(op?.Mostrar_Dashboard)!=="no";
  }

  function currentPlanRowAllowed(row,op){
    if(!operatorShownInDashboard(op)&&!(/^DIC26_/u.test(clean(row.ID_Plan_Registro))&&clean(row.Periodo_Corte)==="2026-12")) return false;
    const vigencia=fold(row?.Estado_Vigencia);
    const presencia=fold(row?.Estado_Presencia);
    if(vigencia.includes("inactivo en")) return false;
    if(presencia.includes("no presta servicio")||presencia.includes("sin presencia")) return false;
    return true;
  }

  function coverageRowAllowed(row,op){
    if(!operatorShownInDashboard(op)) return false;
    const presencia=fold(row?.Estado_Presencia);
    if(presencia.includes("no presta servicio")||presencia.includes("sin presencia")||presencia.includes("inactivo")) return false;
    return true;
  }

  function buildPlans(rawPlans,operators){
    const byId=new Map(),byName=new Map();
    operators.forEach(op=>{
      if(clean(op.ID_Operador)) byId.set(clean(op.ID_Operador),op);
      if(clean(op.Operador_Normalizado)) byName.set(fold(op.Operador_Normalizado),op);
    });
    const normalized=rawPlans
      .filter(r=>clean(r.ID_Plan_Registro)||clean(r.Grupo_Operador)||clean(r.Operador_Normalizado))
      .map(r=>{
        const op=byId.get(clean(r.ID_Operador))||byName.get(fold(r.Operador_Normalizado))||{};
        if(!currentPlanRowAllowed(r,op)) return null;
        const regular=toNum(r.Precio_Regular_COP),promo=toNum(r.Precio_Promocional_COP);
        const used=promo!=null&&promo>0?promo:(regular!=null&&regular>0?regular:null);
        return {
          ...r,
          Tecnologia:periodValue(r.Periodo_Corte)==="2026-10"&&["bucaramanga","floridablanca","giron","piedecuesta"].includes(fold(r.Ciudad))?"FTTH":normalizeTechnology(r.Tecnologia),
          Fecha_Mes:formatYearMonth(r.Fecha_Relevamiento),
          Periodo_Corte:periodValue(r.Periodo_Corte),
          Periodo_Label:formatPeriod(r.Periodo_Corte),
          Grupo_Operador:clean(r.ID_Plan_Registro).startsWith("DIC26_")?clean(r.Operador_Normalizado):/red nova/i.test(clean(op.Grupo_Operador)||clean(r.Operador_Normalizado))?"Red Nova":clean(op.Grupo_Operador)||clean(op.Marca_Comercial)||clean(r.Grupo_Operador)||clean(r.Operador_Normalizado),
          Nombre_Plan:/^Ficha Bucaramanga/i.test(clean(r.Nombre_Plan))?[clean(r.Tipo_Servicio)||"Internet",toNum(r.Velocidad_Bajada_Mbps)?toNum(r.Velocidad_Bajada_Mbps)+" Mbps":""].filter(Boolean).join(" "):r.Nombre_Plan,
          Barrio:clean(r.Barrio)||clean(r.Localidad_Comuna_UPZ),
          Precio_Usado_COP:used==null?"":String(used),
          Sitio_Web:clean(op.Sitio_Web),
          Telefono_1:clean(op.Telefono_1),Telefono_2:clean(op.Telefono_2),Telefono_3:clean(op.Telefono_3),
          Telefono_4:clean(op.Telefono_4),Telefono_5:clean(op.Telefono_5),
          Instagram:clean(op.Instagram),Facebook:clean(op.Facebook),TikTok:clean(op.TikTok),
          Imagenes_Folletos:clean(op.Imagenes_Folletos)
        };
      })
      .filter(Boolean);
    // The field import and the October master can describe the same commercial offer.
    // For exact matches in operator, city, service, speed and price, prefer the
    // normalized field offer (FTTH) over the generic October field-card row.
    const identities=new Set(normalized.filter(r=>clean(r.ID_Plan_Registro).startsWith("BUC_FIELD_")).map(r=>
      [fold(r.ID_Operador||r.Grupo_Operador),fold(r.Ciudad),fold(r.Tipo_Servicio),
       toNum(r.Velocidad_Bajada_Mbps),toNum(r.Precio_Usado_COP)].join("|")
    ));
    return normalized.filter(r=>{
      if(clean(r.ID_Plan_Registro).startsWith("BUC_FIELD_"))return true;
      if(!/^Ficha Bucaramanga/i.test(clean(r.Nombre_Plan)))return true;
      const key=[fold(r.ID_Operador||r.Grupo_Operador),fold(r.Ciudad),fold(r.Tipo_Servicio),
        toNum(r.Velocidad_Bajada_Mbps),toNum(r.Precio_Usado_COP)].join("|");
      return !identities.has(key);
    });
  }


  // Bucaramanga field staging, 2026-10. Preserve the original 21/22 tab records.
  // Only rows with a real plan speed and price are promoted to dashboard plans.
  function buildBucaramangaInputs(contacts,offers){
    const operatorRows=contacts.filter(r=>clean(r.ID_Operador)&&clean(r.Operador));
    const contactById=new Map(operatorRows.map(r=>[clean(r.ID_Operador),r]));
    const stagedOperators=operatorRows.map(r=>({
      ID_Operador:clean(r.ID_Operador),Operador_Normalizado:clean(r.Operador),
      Grupo_Operador:/red nova/i.test(clean(r.Operador))?"Red Nova":clean(r.Operador),Marca_Comercial:clean(r.Operador),_BucaramangaCampo:true,
      Telefono_1:clean(r.Tel_1),Telefono_2:clean(r.Tel_2),
      Sitio_Web:clean(r.Web),Instagram:clean(r.Instagram),Facebook:clean(r.Facebook),
      Tecnologia_Principal:"FTTH",Mostrar_Dashboard:"Sí"
    }));
    const stagedPlans=offers.filter(r=>clean(r.ID_Oferta)&&toNum(r.Velocidad_Mbps)>0&&toNum(r.Precio_COP)>0)
      .map(r=>{
        const contact=contactById.get(clean(r.ID_Operador))||{};
        const place=clean(r.Municipio);
        const municipality=/^(bucaramanga|floridablanca|gir[oó]n|piedecuesta)$/i.test(place)?place:"Bucaramanga";
        return {
          ID_Plan_Registro:"BUC_FIELD_"+clean(r.ID_Oferta),
          Fecha_Relevamiento:clean(r.Fecha_Corte)||"2026-10-13",
          Fecha_Inicio_Vigencia:clean(r.Fecha_Corte)||"2026-10-13",
          Periodo_Corte:"2026-10",Departamento:"Santander",Ciudad:municipality,
          Localidad_Comuna_UPZ:municipality!==place?place:"",
          ID_Operador:clean(r.ID_Operador),Operador_Normalizado:clean(r.Operador),
          Segmento:"Hogar",Tipo_Servicio:clean(r.Servicio),TV_Incluida:clean(r.TV),
          Nombre_Plan:clean(r.Servicio)+" "+clean(r.Velocidad_Mbps)+" Mbps",
          Tecnologia:"FTTH",Velocidad_Bajada_Mbps:clean(r.Velocidad_Mbps),
          Precio_Regular_COP:clean(r.Precio_COP),
          Precio_Promocional_COP:clean(r.Precio_Promo_COP),
          Costo_Instalacion_COP:clean(r.Instalacion_COP),
          Permanencia_Meses:clean(r.Permanencia_Meses),
          Fuente:"22_BUC_OFERTAS",Fuente_Detalle:clean(r.Fuente_Pestaña),
          Sitio_Web:clean(contact.Web)
        };
      });
    return {operators:stagedOperators,plans:stagedPlans};
  }

  function buildCoverage(rawCoverage,operators){
    const byId=new Map(),byName=new Map();
    operators.forEach(op=>{
      if(clean(op.ID_Operador)) byId.set(clean(op.ID_Operador),op);
      if(clean(op.Operador_Normalizado)) byName.set(fold(op.Operador_Normalizado),op);
    });
    return rawCoverage
      .filter(r=>clean(r.ID_Cobertura)||clean(r.Grupo_Operador)||clean(r.Operador_Normalizado))
      .map(r=>{
        const op=byId.get(clean(r.ID_Operador))||byName.get(fold(r.Operador_Normalizado))||{};
        if(!coverageRowAllowed(r,op)) return null;
        return {
          ...r,
          Tecnologia:normalizeTechnology(r.Tecnologia),
          Periodo_Corte:periodValue(r.Periodo_Corte),
          Periodo_Label:formatPeriod(r.Periodo_Corte),
          Grupo_Operador:clean(r.ID_Cobertura).startsWith("CVDIC26_")?clean(r.Operador_Normalizado):clean(op.Grupo_Operador)||clean(op.Marca_Comercial)||clean(r.Grupo_Operador)||clean(r.Operador_Normalizado)
        };
      })
      .filter(Boolean);
  }

  function buildOffers(raw){
    return raw.filter(r=>clean(r.ID_Oferta)).map(r=>({
      ...r,
      Velocidad_Mbps:toNum(r.Velocidad_Mbps),
      Precio_COP:toNum(r.Precio_COP),
      Dias:toNum(r.Dias)
    }));
  }

  function buildMarkets(raw){
    return raw
      .filter(r=>clean(r.Ciudad))
      .map(r=>({...r,Orden_Dashboard:toNum(r.Orden_Dashboard)||999}))
      .sort((a,b)=>a.Orden_Dashboard-b.Orden_Dashboard||clean(a.Ciudad).localeCompare(clean(b.Ciudad),"es"));
  }

  function buildMetrics(raw){
    return raw.filter(r=>clean(r.ID_Metrica)).map(r=>{
      const hhpp=toNum(r.HHPP);
      const active=toNum(r.Clientes_Activos);
      return {
        ...r,
        HHPP:hhpp,
        Clientes_Activos:active,
        Penetracion:hhpp!=null&&hhpp>0&&active!=null?active/hhpp:null,
        Filas_Fuente_Consolidadas:toNum(r.Filas_Fuente_Consolidadas)||0,
        HHPP_Estrato_0:toNum(r.HHPP_Estrato_0),
        HHPP_Estrato_1:toNum(r.HHPP_Estrato_1),
        HHPP_Estrato_2:toNum(r.HHPP_Estrato_2),
        HHPP_Estrato_3:toNum(r.HHPP_Estrato_3),
        HHPP_Estrato_4:toNum(r.HHPP_Estrato_4),
        HHPP_Estrato_5:toNum(r.HHPP_Estrato_5),
        HHPP_Estrato_6:toNum(r.HHPP_Estrato_6),
        HHPP_Sin_Estrato:toNum(r.HHPP_Sin_Estrato),
        Total_HHPP_Estratos:toNum(r.Total_HHPP_Estratos)
      };
    });
  }
  function buildImportantPendings(raw){
    return raw
      .filter(r=>clean(r.ID_Pendiente))
      .map(r=>({
        ...r,
        Prioridad:clean(r.Prioridad)||"Media",
        Estado:clean(r.Estado)||"Pendiente",
        Mostrar_Dashboard:clean(r.Mostrar_Dashboard)||"Sí"
      }));
  }

  function buildMobile(raw){
    return raw.filter(r=>clean(r.Periodo_Corte)&&clean(r.Operador)).map((r,index)=>({
      ...r,
      _key:[clean(r.Periodo_Corte),clean(r.Operador),clean(r.Plan_Referencia),index].join("|"),
      Periodo_Corte:periodValue(r.Periodo_Corte),
      Periodo_Label:formatPeriod(r.Periodo_Corte),
      Precio_COP:toNum(r.Precio_COP),
      GB:toNum(r.GB),
      Vigencia_Dias:toNum(r.Vigencia_Dias)
    }));
  }


  function indexRows(rows,keyFn){
    const map=new Map();
    rows.forEach(r=>{
      const key=keyFn(r);
      if(!key) return;
      if(!map.has(key)) map.set(key,[]);
      map.get(key).push(r);
    });
    return map;
  }

  function buildMetricSnapshot(metrics){
    const eligible=metrics.filter(r=>{
      const city=clean(r.Ciudad),trunk=clean(r.Troncal_FIBRAZO);
      if(!city||!trunk||fold(city)===fold(trunk)) return false;
      if(toNum(r.HHPP)===0) return false;
      return true;
    });
    const grouped=indexRows(eligible,r=>clean(r.Ciudad)+"|"+clean(r.Troncal_FIBRAZO));
    const byKey=new Map();
    const rows=[];

    grouped.forEach((history,key)=>{
      const ordered=[...history].sort((a,b)=>periodSortValue(b.Periodo_Corte)-periodSortValue(a.Periodo_Corte));
      const hhppRow=ordered.find(r=>toNum(r.HHPP)!=null||toNum(r.Total_HHPP_Estratos)!=null)||ordered[0];
      if(!hhppRow) return;

      const target=periodSortValue(hhppRow.Periodo_Corte);
      const activityRows=history
        .filter(r=>toNum(r.Clientes_Activos)!=null&&toNum(r.HHPP)>0)
        .sort((a,b)=>{
          const av=periodSortValue(a.Periodo_Corte),bv=periodSortValue(b.Periodo_Corte);
          const ad=Math.abs(av-target),bd=Math.abs(bv-target);
          if(ad!==bd) return ad-bd;
          const aBefore=av<=target,bBefore=bv<=target;
          if(aBefore!==bBefore) return aBefore?-1:1;
          return bv-av;
        });

      const activityRow=activityRows[0]||null;
      const snapshot={
        ...hhppRow,
        Clientes_Activos:activityRow?activityRow.Clientes_Activos:null,
        Penetracion:activityRow?activityRow.Penetracion:null,
        _HHPP_Periodo:clean(hhppRow.Periodo_Corte),
        _Actividad_Periodo:clean(activityRow?.Periodo_Corte),
        _Actividad_HHPP:activityRow?toNum(activityRow.HHPP):null
      };
      byKey.set(key,snapshot);
      rows.push(snapshot);
    });

    return {byKey,rows};
  }

  function buildIndexes(){
    const confirmedOperatorCityPeriod=new Set();

    state.plans.forEach(r=>{
      const period=clean(r.Periodo_Corte),city=clean(r.Ciudad),op=rowOperator(r);
      if(period&&city&&op) confirmedOperatorCityPeriod.add(period+"|"+city+"|"+op);
    });

    state.coverage.forEach(r=>{
      if(FZ.u.isInheritedCoverageRow(r)) return;
      const period=clean(r.Periodo_Corte),city=clean(r.Ciudad),op=rowOperator(r);
      if(period&&city&&op) confirmedOperatorCityPeriod.add(period+"|"+city+"|"+op);
    });

    const metricSnapshot=buildMetricSnapshot(state.metrics);
    state.indexes={
      coverageByCityOperator:indexRows(state.coverage,r=>clean(r.Ciudad)+"|"+(clean(r.ID_Operador)||clean(r.Grupo_Operador)||clean(r.Operador_Normalizado))),
      coverageByCityTrunk:indexRows(state.coverage,r=>clean(r.Ciudad)+"|"+clean(r.Troncal_FIBRAZO)),
      plansByCityOperator:indexRows(state.plans,r=>clean(r.Ciudad)+"|"+(clean(r.Grupo_Operador)||clean(r.Operador_Normalizado))),
      metricHistoryByCityTrunk:indexRows(state.metrics,r=>clean(r.Ciudad)+"|"+clean(r.Troncal_FIBRAZO)),
      metricByCityTrunk:metricSnapshot.byKey,
      metricRowsLatest:metricSnapshot.rows,
      confirmedOperatorCityPeriod
    };
  }

  function healthEntry(source,result){
    return {
      label:source.label,
      ok:result.status==="fulfilled",
      error:result.status==="rejected"?clean(result.reason?.message||result.reason||"Error de carga"):""
    };
  }

  async function load(){
    const S=FZ.SOURCES;
    const entries=[
      ["plans",S.plans],
      ["operators",S.operators],
      ["researchDetails",S.researchDetails],
      ["coverage",S.coverage],
      ["markets",S.markets],
      ["offers",S.offers],
      ["fibrazoMetrics",S.fibrazoMetrics],
      ["mobile",S.mobile],
      ["importantPendings",S.importantPendings],
      ["bucContacts",S.bucContacts],
      ["bucOffers",S.bucOffers]
    ];
    const results=await Promise.allSettled(entries.map(([,source])=>fetchCsv(source)));
    const resultByKey=Object.fromEntries(entries.map(([key],i)=>[key,results[i]]));
    state.sourceHealth=Object.fromEntries(entries.map(([key,source],i)=>[key,healthEntry(source,results[i])]));

    const firstLoad=!state.plans.length&&!state.operators.length&&!state.markets.length;
    const critical=["plans","operators","markets"];
    const failedCritical=critical.filter(key=>resultByKey[key].status!=="fulfilled");
    if(firstLoad&&failedCritical.length){
      const key=failedCritical[0];
      throw new Error(S[key].label+": "+state.sourceHealth[key].error);
    }

    if(resultByKey.operators.status==="fulfilled") state.operators=resultByKey.operators.value.map(r=>({...r,Tecnologia_Principal:normalizeTechnology(r.Tecnologia_Principal)}));
    if(resultByKey.researchDetails?.status==="fulfilled") state.researchDetails=resultByKey.researchDetails.value.filter(r=>clean(r.ID_base)&&clean(r.Ciudad_fuente));
    const operators=state.operators;
    const stagingAvailable=resultByKey.bucContacts.status==="fulfilled"&&resultByKey.bucOffers.status==="fulfilled";
    const staged=stagingAvailable?buildBucaramangaInputs(resultByKey.bucContacts.value,resultByKey.bucOffers.value):{operators:[],plans:[]};
    const knownIds=new Set(operators.map(r=>clean(r.ID_Operador)));
    const completeOperators=[...operators,...staged.operators.filter(r=>!knownIds.has(clean(r.ID_Operador)))];
    if(stagingAvailable){
      // Source rows update contact fields only when the main catalog has no value.
      const byId=new Map(staged.operators.map(r=>[clean(r.ID_Operador),r]));
      for(const op of completeOperators){
        const source=byId.get(clean(op.ID_Operador));if(!source)continue;
        op._BucaramangaCampo=true;
        for(const key of ["Sitio_Web","Telefono_1","Telefono_2","Instagram","Facebook"])
          if(!clean(op[key]))op[key]=clean(source[key]);
      }
    }
    state.operators=completeOperators;

    if(resultByKey.plans.status==="fulfilled"){
      const rawPlans=resultByKey.plans.value;
      state.incumbentReferences=rawPlans.filter(r=>clean(r.ID_Plan_Registro).startsWith("INC_DIC26_"));
      const merged=rawPlans.filter(r=>!clean(r.ID_Plan_Registro).startsWith("INC_DIC26_"));
      const seenIds=new Set(merged.map(r=>clean(r.ID_Plan_Registro)));
      for(const plan of staged.plans)if(!seenIds.has(clean(plan.ID_Plan_Registro)))merged.push(plan);
      state.plans=buildPlans(merged,completeOperators);
      state.plansLoadedAt=Date.now();
    }
    if(resultByKey.coverage.status==="fulfilled") state.coverage=buildCoverage(resultByKey.coverage.value,operators);
    if(resultByKey.markets.status==="fulfilled") state.markets=buildMarkets(resultByKey.markets.value);
    if(resultByKey.offers.status==="fulfilled") state.offers=buildOffers(resultByKey.offers.value);
    if(resultByKey.fibrazoMetrics.status==="fulfilled") state.metrics=buildMetrics(resultByKey.fibrazoMetrics.value);
    if(resultByKey.mobile.status==="fulfilled") state.mobile=buildMobile(resultByKey.mobile.value);
    if(resultByKey.importantPendings.status==="fulfilled") state.importantPendings=buildImportantPendings(resultByKey.importantPendings.value);

    buildIndexes();
    window.dispatchEvent(new CustomEvent("fz:data-loaded",{detail:{
      importantPendings:state.importantPendings.length,
      timestamp:Date.now()
    }}));

    const sourcesOk=Object.values(state.sourceHealth).filter(x=>x.ok).length;
    return {
      mode:firstLoad?"full":"refresh",
      plans:state.plans.length,
      coverage:state.coverage.length,
      metrics:state.metrics.length,
      mobile:state.mobile.length,
      importantPendings:state.importantPendings.length,
      sourcesOk,
      sourcesTotal:entries.length,
      health:state.sourceHealth
    };
  }

  FZ.data={csvUrl,parseCSV,fetchCsv,normalizeTechnology,buildBucaramangaInputs,buildPlans,buildCoverage,buildOffers,buildMarkets,buildMetrics,buildMobile,buildImportantPendings,buildMetricSnapshot,buildIndexes,load};
})();
