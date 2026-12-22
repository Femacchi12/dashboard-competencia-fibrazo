const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const realm={window:{},Intl};
for(const name of ["core","operator-details","competition-queries","competition-conditions"]){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","js",name+".js"),"utf8"),realm);
}
const {FZ}=realm.window;
const state={plans:[],researchDetails:[],plansLoadedAt:1};
const plan=(city,operator,extra={})=>({
  Ciudad:city,Operador_Normalizado:operator,Periodo_Corte:"2026-12",
  Modalidad:"Mensual",Tipo_Servicio:"Internet",...extra
});
const ficha=(city,operator,fields={})=>({Ciudad_fuente:city,Operador_referencia:operator,Periodo_Corte:"2026-12",...fields});
state.plans.push(
  plan("Montería","Colombia Más TV"),plan("Montería","Intalnet",{Costo_Instalacion_COP:50000,Permanencia_Meses:0}),
  plan("Montería","CableTelco - ImparTV",{Tipo_Servicio:"Internet + TV"}),
  plan("Cartagena","Sin evidencia"),plan("Cartagena","Fibra y Más",{Costo_Instalacion_COP:0}),
  plan("Sincelejo","TV Cable Social - Monitor Space"),plan("Sincelejo","OVTV")
);
state.researchDetails.push(
  ficha("Montería","Colombia Más TV",{
    "Cláusula de permanencia (sí / no)":"12 meses",
    "Instalación / afiliación y costo":"Sin costo de inscripción ni instalación",
    "Beneficios y TV":"Reconexión: $10.000 para internet · $10.000 para TV (por mora)"
  }),
  ficha("Montería","CableTelco - ImparTV",{"Instalación / afiliación y costo":"Afiliación gratis en promoción de fin de año"}),
  ficha("Sincelejo","TV Cable Social - Monitor Space",{"Instalación / afiliación y costo":"Gratis o aprox. $45.000, según historial crediticio"}),
  ficha("Sincelejo","OVTV",{"Instalación / afiliación y costo":"Sin costo"}),
  ficha("Cartagena","Sin evidencia",{"Instalación / afiliación y costo":"Por confirmar · valores contractuales sin validar"}),
  ficha("Cartagena","Sin evidencia",{Periodo_Corte:"2026-08","Instalación / afiliación y costo":"$100.000"})
);
const ask=(question,context={})=>{
  const query=FZ.conditionsQueries.parse(question,context,state);
  assert.ok(query,question);
  return {query,...FZ.conditionsQueries.analyze(query,state)};
};
const combined=ask("¿Qué cláusula de permanencia, costo de instalación y reconexión tiene Colombia Más TV en Montería?");
assert.match(combined.text,/12 meses/);
assert.match(combined.text,/Sin costo de inscripción/);
assert.match(combined.text,/\$10\.000.*por mora/);
assert.equal(combined.query.service,"all");
const fees=ask("¿Qué operadores tienen costo de instalación en Montería?");
assert.deepEqual(Array.from(fees.tables[0].rows,r=>r[0]),["Intalnet"]);
assert.match(fees.tables[0].rows[0][1],/50\.000/);
const clause=ask("¿Qué operadores tienen cláusula de permanencia en Montería?");
assert.deepEqual(Array.from(clause.tables[0].rows,r=>r[0]),["Colombia Más TV"]);
const conditional=ask("¿Cuáles operadores cobran instalación en Sincelejo?");
assert.match(conditional.tables[0].rows[0][1],/historial crediticio/);
assert.deepEqual(Array.from(ask("¿Qué operadores tienen instalación gratis en Sincelejo?").tables[0].rows,r=>r[0]),["OVTV"]);
assert.match(ask("¿Cuánto cuesta la instalación de Sin evidencia en Cartagena?").text,/Por confirmar/);
assert.match(ask("¿Y la instalación?",combined.query).text,/Colombia Más TV.*Sin costo/);
assert.match(ask("¿Cuánto cuesta la instalación de CableTelco en Montería?").text,/promoción de fin de año/);
assert.match(ask("¿Costo de instalación de Sin evidencia en Cartagena en agosto de 2026?").text,/100\.000/);
assert.equal(FZ.conditionsQueries.parse("¿Precio de Internet + TV más barato en Montería?",combined.query,state),null);
console.log("PASS: permanencia, instalación, reconexión, filtros y datos faltantes por corte.");
