const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const sandbox={window:{},Intl};
vm.runInNewContext(read("js/core.js"),sandbox);
vm.runInNewContext(read("js/competition-queries.js"),sandbox);
const {parse,analyze}=sandbox.window.FZ.commercialQueries;
const plan=(operator,speed,price,extra={})=>({
  Ciudad:"Cartagena",Periodo_Corte:"2026-12",Operador_Normalizado:operator,
  Tipo_Servicio:"Internet",Velocidad_Bajada_Mbps:speed,Velocidad_Subida_Mbps:speed/2,
  Tecnologia:"FTTH",Precio_Regular_COP:price,Modalidad:"Mensual",Segmento:"Hogar",...extra
});
const plans=[
  plan("Conexión Digital",50,50000),plan("GigaRed",900,90000),
  plan("Plan Premium",600,146900),plan("GigaRed",400,70000),
  plan("Malla TV",200,null,{Tipo_Servicio:"Internet + TV",Precio_Promocional_COP:65000}),
  plan("Tendido TV",350,80000,{Tipo_Servicio:"Internet + TV"}),
  plan("Empresa",5000,200000,{Segmento:"Corporativo"}),
  plan("Descartado",2000,300000,{Estado_Vigencia:"Inactivo"}),
  plan("Fibrazo",400,59000),plan("Diario",1100,1000,{Modalidad:"Diario"}),
  plan("Norte",700,81000,{Ciudad:"Barranquilla",Periodo_Corte:"2026-11"}),
  plan("Histórico",1000,82000,{Periodo_Corte:"2026-06"})
];
const state={plans,plansLoadedAt:1797895000000,sourceHealth:{plans:{ok:true}}};
const ask=(question,context={})=>{
  const query=parse(question,context,plans);
  assert.ok(query,question);
  return {query,...analyze(query,state)};
};
const both=ask("¿Cuáles son los valores y los megas más altos en Cartagena?");
assert.equal(both.tables.length,2);
assert.match(both.text,/Mayor precio.*146\.900.*Plan Premium/);
assert.match(both.text,/Mayor velocidad de bajada.*900 Mbps.*GigaRed/);
assert.doesNotMatch(both.text,/Empresa|Descartado|Histórico|Diario/);
const fastest=ask("¿Cuál es el operador con más megas en Cartagena y cuánto cuesta su plan?");
assert.equal(fastest.tables.length,1);
assert.match(fastest.text,/GigaRed.*90\.000 al mes/);
assert.match(ask("¿Y en Barranquilla?",fastest.query).text,/Barranquilla · 2026-nov.*Norte/s);
assert.match(ask("¿Y con televisión?",fastest.query).text,/Internet \+ TV.*350 Mbps.*Tendido TV/s);
assert.match(ask("¿Y cuánto cuesta?",fastest.query).text,/GigaRed.*90\.000/);
assert.match(ask("¿Precio promocional más barato de Internet + TV en Cartagena?").text,/65\.000.*Malla TV/);
const budget=ask("Planes de Cartagena hasta $80.000 con al menos 300 megas");
assert.equal(budget.query.budget.value,80000);
assert.match(budget.text,/400 Mbps.*GigaRed/);
assert.doesNotMatch(budget.text,/900 Mbps|Conexión Digital/);
assert.match(ask("¿El mayor precio de GigaRed en Cartagena?").text,/90\.000/);
assert.match(ask("¿Mayor velocidad en Cartagena en junio de 2026?").text,/2026-jun.*Histórico/s);
assert.match(ask("¿Más megas en Ciudad Inventada?",fastest.query).text,/No encontré.*ciudad inventada/);
assert.equal(ask("Rango de precios y velocidades en Cartagena").tables[0].rows.length,4);
assert.match(ask("Mayor velocidad de subida en Cartagena").text,/450 Mbps/);
assert.equal(parse("Operadores por estrato 2 en Cartagena",fastest.query,plans),null);
assert.doesNotMatch(read("js/app.js"),/visibilitychange|setInterval|AUTO_REFRESH_MS/);
console.log("PASS: extremos independientes, filtros comerciales, conversaciones, historial y carga manual.");
