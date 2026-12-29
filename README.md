# Dashboard de Competencia FIBRAZO

Dashboard interno de Growth e Inteligencia Competitiva.

## Arquitectura activa

La aplicación está separada por responsabilidad:

- `js/core.js`: estado compartido, fuentes y utilidades.
- `js/data.js`: carga, normalización y salud de fuentes desde Google Sheets.
- `js/filters.js`: alcance por ciudad, corte, operador, tecnología y troncal.
- `js/charts.js`: KPIs y gráficos de mercado.
- `js/table.js`: tabla consolidada de planes y competencia.
- `js/table-enhancements.js`: orden, columnas sticky y mejoras visuales de tabla.
- `js/operator-details.js`: detalle interactivo de operadores.
- `js/territory.js`: métricas y detalle operativo FIBRAZO por troncal.
- `js/comparison.js`: Vs. FIBRAZO y Comparador.
- `js/mobile.js`: competencia móvil y filtros propios.
- `js/app.js`: orquestación, navegación, actualización manual y estado de fuentes.
- `js/competition-chat.js` y `js/competition-queries.js`: consultas comerciales sobre los planes cargados y consultas complementarias al servicio de relevamiento.

La vista antigua **Territorio** y la comparación histórica duplicada de la vista general fueron retiradas. La comparación entre cortes se concentra en **Comparador**.

## Fuente maestra

El dashboard consume únicamente **Base General Competencia FIBRAZO**.

Tablas activas:

- `01_OPERADORES`: maestro, contactos y canales.
- `02_PLANES_HISTORICO`: planes hogar por corte.
- `03_PRESENCIA`: presencia competitiva y troncales.
- `07_CONFIG`: mercados y oferta FIBRAZO. El catálogo territorial queda en la base para trazabilidad, pero no se carga en runtime.
- `10_FIBRAZO_METRICAS`: HHPP, activos, penetración y estratos.
- `12_COMPETENCIA_MOVIL`: histórico y corte actual de competencia móvil.

Las hojas de investigación web de hogar y móvil funcionan como staging; la información debe consolidarse en Base General antes de impactar el dashboard.

## Reglas vigentes

- Los encabezados de las tablas interactivas de Internet Hogar y Móvil alternan entre orden ascendente y descendente. Los indicadores numéricos se ordenan por su valor, los textos por orden alfabético en español y las celdas sin dato quedan al final. El orden se aplica antes de limitar las filas iniciales. En móvil con pantalla angosta, el control «Ordenar por» reemplaza los encabezados visibles.

- En el Dash, FTTH es la tecnología predeterminada cuando el registro de acceso fijo no especifica una tecnología inequívoca. HFC se muestra cuando el registro identifica HFC o DOCSIS. Se conservan los accesos inalámbricos identificados explícitamente. La regla se aplica al cargar planes, cobertura y operadores desde la Base General.
- Cuando un plan incluye TV y el medio de transmisión no está especificado, el Dash muestra Coaxial. WiFi y App se muestran cuando están indicados. Si la fuente identifica varios medios, se conservan en el detalle comercial. La clasificación se aplica a la vista del Dash sin escribir en la Base General.

- Corte general: selección única.
- Comparador: uno o dos cortes.
- Presencia 2026 heredada desde 2025 solo cuenta como competencia actual si el operador fue revalidado en 2026 para esa ciudad.
- Los operadores tradicionales se priorizan visualmente en el orden Tigo → Claro → Movistar, sin ocultar al resto.
- Precio se representa con amarillo; velocidad con azul; presencia/FIBRAZO con verde.
- Las troncales del Comparador solo se muestran cuando tienen HHPP > 0.
- En Vs. FIBRAZO, cuando hay varias ciudades, la referencia comercial seleccionada se busca en cada ciudad; si no existe, se usa la oferta base local.

## Cortes actuales

- Competencia histórica: **2025-06**.
- Competencia comercial Caribe: **2026-12**. Cartagena, Barranquilla, Santa Marta, Turbaco, Sincelejo y Montería.
- Competencia móvil: **2026-12** por defecto, con acceso a los cortes anteriores desde el filtro.
- Competencia web actual: **2026-09**.
- Operación FIBRAZO / HHPP: **2026-06**.
- Zona horaria de Base General: **America/Bogota**.

### Informe ejecutivo de diciembre de 2026

- `02_PLANES_HISTORICO` reúne las tarifas por ciudad, tecnología, modalidad y segmento del informe. Los registros `INC_DIC26_` forman una referencia conjunta de incumbentes para Barranquilla, Cartagena, Sincelejo y Montería. Se muestran aparte y se excluyen de los indicadores y promedios de operadores.
- `03_PRESENCIA` incluye ISP pequeños identificados a nivel municipal. Estos registros aparecen sin precio y sin relación atribuida a una troncal.
- `30_CONSOL_FICHAS` vincula las condiciones comerciales a ciudad, operador y corte. El detalle muestra televisión, tipo de TV, instalación o afiliación, reconexión y permanencia. Las condiciones pendientes de verificación aparecen como «Por confirmar».
- `12_COMPETENCIA_MOVIL` presenta pospago mensual y recargas por separado. El gasto en prepago usa el número entero de recargas necesarias para cubrir 30 días. La diferencia en diciembre compara solo el precio con FIBRAZO Hogar de 400 Mbps a $59.000 por 30 días, con el precio del operador como base.

### Comparación fija y resumen por ciudad

- La ficha del operador, la referencia conjunta de incumbentes y **Vs. FIBRAZO** comparten la comparación fija del corte de diciembre. En solo internet se usa la velocidad FIBRAZO más cercana entre 400 Mbps a $59.000 y 600 Mbps a $69.000. Internet con TV se compara con 400 Mbps y las referencias de TV Básica Digital (add-on) a $64.000 y TV Básica con 1 Box a $72.000. Son tarifas de 30 días del informe. Cada porcentaje toma como base el precio o la velocidad del operador. Las tarifas de partida y las promociones mantienen su identificación.
- **Ver resumen** calcula una lectura comercial al seleccionar una ciudad. Cuenta operadores con al menos un plan más barato por modalidad y cruces de velocidad a partir de las filas filtradas. Las comparaciones conjuntas de incumbentes quedan en su propio panel. El resumen territorial conserva sus indicadores y su detalle por troncal.
- Los gráficos de rangos desplazan únicamente las filas de operadores; la leyenda y el eje horizontal permanecen fuera del área desplazable. Las marcas del eje se derivan de las escalas reales de Chart.js y se recalculan al filtrar, redimensionar o alternar las series. Las fichas de la base detallada se muestran debajo de la tabla. Las superficies, los controles y los estados del Dash se definen en `competencia-layout.css`.
- Vista general: fondo negro `#000000`, tarjetas `#141414`, títulos de mercado/rangos y las bases de competencia en verde FIBRAZO `#43FFA5`. «Base competencia incumbentes» identifica las referencias conjuntas; «Base competencia ISPs» conserva la tabla detallada y sus filtros, incluyendo registros históricos individuales si corresponden. No se modifican fuentes ni reglas de cálculo.

## Actualización

El Dash carga las fuentes al abrir o recargar la página y cuando se pulsa **Actualizar**. Cambiar de pestaña o volver al Dash no reconsulta las fuentes. La cabecera muestra el estado de la última lectura.

### Consultar datos

El botón usa la autorización del asistente de Exploración Territorial. Precios, velocidades y rankings se calculan sobre la última carga de planes del Dash. Las respuestas indican ciudad, corte, modalidad, precio mensual, Mbps y fuente. Las consultas comerciales admiten hasta tres ciudades, operador, Internet o Internet + TV, promociones y seguimientos como «¿Y con televisión?». Si la pregunta no indica un corte, se usa el más reciente con planes de cada ciudad. Las consultas de presencia y estratos conservan la ruta del asistente de relevamiento.

Para cláusula de permanencia, instalación, afiliación y reconexión, **Consultar datos** lee las fichas comerciales del corte y los campos documentados de los planes. Las consultas admiten ciudad, operador y condiciones con o sin cobro o cláusula. Los valores ausentes figuran como «Por confirmar» en una consulta puntual. Los importes condicionales y promocionales conservan su descripción original.

## Publicación

GitHub Pages:

https://femacchi12.github.io/dashboard-competencia-fibrazo/


## QA 2026-10-15 — Bucaramanga y estilo de Competencia (en curso)
- Rama aislada: `feat/competencia-bucaramanga-qa-20261015`. No fusionar a `main` ni publicar en Pages sin verificación.
- Estilo aprobado: superficies negro/gris neutro, verde corporativo `#43FFA5` solo como acento.
- Se conserva la fila principal de ciudades FIBRAZO y se agrega fila «EXPLORACIÓN»: Bucaramanga, Cali, Bogotá y menú «+ Más». En Bucaramanga el alcance textual es Bucaramanga + Floridablanca + Girón + Piedecuesta.
- Todas las ciudades de exploración continúan en estado «En proceso» hasta conciliar datos y probar el dashboard. **No declarar Bucaramanga actualizada solo por existir staging.**
- Fuente original de campo: `Bucaramanga_competencia_ En campo Edu` (Google Sheets ID `1S1Xce89czOQIsKLWle29eiC1NBU_or94YTAN3-q6h0Y`).
- Base General: `1v2sBVe_w-bTl438b8qWFmvw0gT66bj8TskcXbnY-gbU`, pestañas 21 a 26 de Bucaramanga. Comprobadas 43 filas de ofertas en `22_BUC_OFERTAS` y 10 operadores en `25_BUC_DASH_VISTA`.
- **Implementado en rama QA:** el runtime consulta también `21_BUC_CONTACTOS` y `22_BUC_OFERTAS` y consolida sin duplicar por ID 40 ofertas con precio y velocidad, con tecnología `FTTH` (corte `2026-10`); las otras 3 ofertas tienen precio sin velocidad y quedan pendientes de completar. La tecnología histórica de otros mercados no se altera. **Pendiente prioritario:** prueba autenticada del runtime, reconciliación de condiciones/parrillas TV y cobertura/presencia para declarar la carga exhaustivamente validada.
- Validar que las opciones no FIBRAZO no muestren indicadores de «actualizado» mientras no existan datos comprobados, y verificar que los filtros sobre área metropolitana funcionen con sesión autorizada.


## Ajuste Bucaramanga · 2026-10-15 · operadores y servicios
- Fuente de campo inspeccionada: 10 fichas de operadores en «Bucaramanga_competencia_ En campo Edu» (TVC, Alpinet, Aysatec, Digitel, Red Nova, Telco, Vitelnet, SM Telecomunicaciones, InfinityPlay y Movistar). En Base General, `21_BUC_CONTACTOS` contiene los 10 y `22_BUC_OFERTAS` contiene 43 ofertas para 9 operadores.
- De las 43 ofertas, 40 tienen precio y velocidad; 3 no tienen velocidad informada. No se inventan velocidades. Aysatec no tiene oferta con precio y velocidad en `22_BUC_OFERTAS`; el dashboard puede presentarlo como operador relevado sin tarifa.
- La integración de runtime incluye todos los operadores de campo y preserva las fuentes originales. El resumen del corte Bucaramanga se identifica como «Bucaramanga» tanto en mercado como en municipio observado; no implica borrar el municipio real de cada registro.
- Red Nova se muestra sin el sufijo «(Móvil)»; los registros de campo de Bucaramanga del corte octubre se clasifican como FTTH por indicación expresa del usuario, sin cambiar otros mercados.
- La respuesta sobre TV se conserva por plan con `TV_Incluida` desde el campo `TV` de `22_BUC_OFERTAS`; se elimina únicamente la columna TV redundante del resumen.
- Pendiente: prueba autenticada de GitHub Pages y conciliación detallada de parrillas/condiciones, confirmación de 10 operadores mostrados. Código actualizado no equivale a validación E2E.


## Corte comercial Neiva y Villavicencio · 2026-11-06

- Fuente maestra del dashboard: `Base General-Dash_Competencia` (`1v2sBVe_w-bTl438b8qWFmvw0gT66bj8TskcXbnY-gbU`).
- `02_PLANES_HISTORICO`: se retiraron **233 filas comerciales anteriores** de Neiva y Villavicencio y se incorporaron **182 ofertas con precio** del corte noviembre/2026 (**131 Villavicencio; 51 Neiva**). RedyDatos conserva ficha sin inventar plan/precio.
- `01_OPERADORES`: 40 fichas de operador ciudad actualizadas; Claro, Movistar y Conextel Colombia reutilizan su identidad global; diez identidades históricas relacionadas con puntos de campo se conservaron sin presencia comercial en el dashboard.
- `30_CONSOL_FICHAS` y `31_CONSOL_OFERTAS`: 43 fichas detalladas y 183 registros de investigación (incluye RedyDatos provisional). Sección ampliada del detalle de operador: televisión, permanencia, penalidades, instalación, requisitos, facturación y beneficios.
- En **EXPLORACIÓN**, accesos rápidos a **Neiva** y **Villavicencio** seleccionan automáticamente corte **2026-11**. No implica cobertura FIBRAZO en esas ciudades.
- Respaldos reversibles (ocultos): `BK_20261106_NVA_VVC_PLANES` y `BK_20261106_NVA_VVC_OPS`. Otras ciudades y registros georreferenciados de `03_PRESENCIA` preservados.
- Los vínculos `IMPORTRANGE` de `33`–`36` requieren autorización de Google. Las tablas activas `01`/`02` y la fotografía `30` **no sincronizan automáticamente** cambios futuros hasta implementar y verificar un refresco. Próxima revisión comercial de las bases: mayo/2027.
- Revisión: conteos y claves reconciliadas, sintaxis de `core.js`, `data.js`, `filters.js` y `operator-details.js` validada. **La publicación en Pages no sustituye una prueba E2E autenticada**.


## Registro de cambios · 2026-12-29
- Vista general: ejes horizontales y leyendas fijas para precio y velocidad, iconos en cada gráfico, cabeceras y notas de ambas bases homologadas. Negro puro en el lienzo y tarjetas neutras conforme al mockup aprobado. Sin modificaciones de datos, accesos, filtros ni cálculos.
