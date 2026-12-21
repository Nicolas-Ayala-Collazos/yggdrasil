# Conversaciones largas sobre un caso fijo

## Preparar la simulación

Lee el perfil en Documentos/Yggdrasil. Registra en el caso solo los hechos pertinentes. Pregunta primero qué habría querido explorar una persona que lleva mucho tiempo revisando el problema. Incluye una primera propuesta, dudas que la contradigan, preguntas sobre riesgos y sobre el plan alternativo. Usa como mínimo dos salidas accionables si hay una incógnita externa. No pidas al usuario contestar cada pregunta. Escribe nuevas preguntas donde cambien la recomendación, no reformulaciones para aumentar la cifra.

Prepara un TOML UTF-8 en Documentos/Yggdrasil. El siguiente ejemplo completo abre dos universos y conserva una alternativa sin pagar. Los valores son ilustrativos.

```toml
meta = "¿Cómo organizaríamos una jornada de lectura?"
caso_fijo = "Una tarde de dos horas, 7 de mayo de 2027. Diez personas."
inicio = "2026-12-20"
contexto = "Precios hipotéticos de un ejercicio."
moneda = "COP"
margen = 10
unidad = 10000

[[consulta]]
periodo = "Mes 1"
titulo = "Duración"
pregunta = "¿Me alcanzan dos horas para leer y debatir?"
respuesta = "Sí, con un texto breve enviado de antemano."
recomendacion = "Dejar una hora para debate y media hora para el cierre."

[[consulta]]
periodo = "Año 1"
titulo = "Cupo"
pregunta = "¿Tendremos la sala para diez personas?"
respuesta = "El precio indicativo aún no garantiza capacidad."
tipo = "verificar"
clave = "sala"
limite = "El chat no ve el inventario privado del organizador."
comprobar = "Solicitar confirmación para diez con el horario exacto."
si = "Usar la sala solo después de confirmar capacidad y condiciones."
no = "Preparar la sesión virtual sin alquiler."

[[consulta]]
periodo = "Década 1"
titulo = "Alternativas"
pregunta = "¿Cuánto me cuesta cambiar de lugar?"
respuesta = "El catálogo calcula los cambios sin mover la fecha de la jornada."
recomendacion = "Revisar la diferencia con el margen."
revisar = "lugar"

[[consulta]]
periodo = "Siglo 1"
titulo = "Costes completos"
pregunta = "¿Con cuánto cubrimos cada alternativa?"
respuesta = "El presupuesto incluye un diez por ciento de margen."
recomendacion = "Evitar comprometer el importe si falta el cupo."
revisar = "total"

[[consulta]]
periodo = "Milenio 2"
titulo = "Balance"
pregunta = "¿Qué conservaría si cambia el lugar?"
respuesta = "El objetivo, el grupo, la fecha y el texto."
recomendacion = "Guardar una copia del texto accesible desde ambos lugares."

[[grupo]]
id = "lugar"
nombre = "Lugar"

[[grupo.opcion]]
id = "virtual"
nombre = "Virtual"
detalle = "Con herramientas ya disponibles."
importe = 0

[[grupo.opcion]]
id = "presencial"
nombre = "Sala"
detalle = "Alquiler total."
importe = 50000
requiere = ["sala"]
equilibrio = 7
comodidad = 8
```

```powershell
$s = "$HOME\.codex\skills\yggdrasil\scripts"
$d = "$HOME\Documents\Yggdrasil"
python "$s\consultas.py" "$d\mi-consulta.toml"
```

## Campos y alcance

- Usa Python 3.11+, NumPy y PyArrow. El lote es determinista. Codex redacta el diálogo principal con base en la investigación. Python deriva preguntas comparativas, restricciones, costes, respuestas y recomendaciones. No se llama a un modelo por combinación.
- `inicio` es el origen del reloj ficticio en formato ISO entre comillas. `caso_fijo` es la realidad que se analiza. Para fechas reales y presupuesto usa siempre este último. El reloj se mide desde el mismo origen. Etiquetas válidas incluyen Inicio, Semana 1, Mes 3, Año 10, Década 2, Siglo 1 y Milenio 2. Máximo de 128 hitos principales en orden creciente, con fecha ISO máxima 9999-12-31. Los turnos derivados se distribuyen dentro del periodo que va al siguiente hito. En el último, comparten su fecha. Varias consultas pueden caer el mismo día y se distinguen por su número.
- Cada consulta requiere periodo, titulo, pregunta y respuesta. Sin bloqueo usa recomendacion. Para una incertidumbre relevante usa clave única, tipo (ver, verificar o hacer), limite, comprobar, si y no. No uses una decisión de gusto como carencia del asistente. Si el dato ya está resuelto, no inventes una incógnita. Un sí condicional no cambia permisos, seguridad, consentimiento ni hechos.
- Cada clave pendiente binaria abre dos ramas entre todas las hipótesis del caso, hasta 24 claves. Reutiliza la clave en todos los planes que dependan de ella. Modela las preguntas como factores independientes. Si dos condiciones dependen lógicamente una de otra, combínalas en una sola condición o separa familias. Cuando una respuesta sea irrelevante en una familia, no la cuentes como otro plan. Un universo es una combinación de respuestas externas. Un plan es una combinación de opciones internas. No multipliques ambos como si todos fueran realizables ni interpretes sus frecuencias como probabilidades.
- Se permite `descartar = ["sala"]` en la cabecera para excluir inicialmente supuestos desfavorables según la evidencia sin eliminar la exploración del sí. En los demás casos el cuaderno abre «?». La referencia del mapa aplica los descartes de partida y supone favorables los demás límites. Un «?» deja alternativas sin cerrar. Una pregunta puede llevar efecto_si y efecto_no para describir sus consecuencias concretas.
- El catálogo de planes es opcional. Con él, usa una o varias tablas `[[grupo]]` y una opción por alternativa. Incluye `id` único en minúscula ASCII con guiones bajos, `nombre`, `detalle` e `importe` entero no negativo. La opción puede requerir claves afirmativas (`requiere`), otras opciones (`junto`) o excluir otras opciones (`excluye`). Son listas de identificadores. Marca incompatibilidades, gastos duplicados y conflictos horarios. Modela cantidades completas. Las tablas opcionales `[[base]]` llevan nombre e importe para costes comunes. Usa `[[fuente]]` con nombre y url HTTPS para referencias y fecha real de revisión en contexto.
- Con `revisar = "lugar"` se añade una pregunta por cada cambio frente a la opción compatible de menor costo de ese grupo, manteniendo fijas las demás. Con `revisar = "total"` se añade una consulta por plan. Cada grupo se revisa una vez. Son comparaciones definidas por plantilla, agrupadas bajo preguntas principales. Hasta 32 grupos, 200.000 combinaciones brutas y un máximo preventivo de 350.000 revisiones potenciales. Divide familias mayores y deduplica antes de contar.
- `margen` es un porcentaje entero 0–100. Para cada perfil se escoge el mínimo de coste total menos `unidad` por punto del perfil (equilibrio o comodidad, 0–1000 puntos por opción). Ahorro ordena únicamente por coste. Los desempates favorecen menor coste y luego menor identificador. Explica qué significa cada punto en `criterio`. Solo el coste total es dinero. No supongas preferencias del usuario.

## Corregir y continuar

Para incorporar evidencia real utiliza un archivo aparte, por ejemplo `respuestas.toml`.

```toml
[sala]
valor = false
fuente = "Ejemplo ficticio. En el caso real indicar quién confirmó, cuándo y para qué fecha."
```

```powershell
python "$s\consultas.py" "$d\mi-consulta.toml" --respuestas "$d\respuestas.toml"
```

Solo una respuesta con fuente cierra esa bifurcación. Guarda todas las respuestas reales acumuladas. Comprueba su vigencia antes de usarlas. No conviertas «Dar feedback» o selecciones de prueba en hechos. Si llega una nota del mapa, valida la corrida, universo e hito con `tiempo.get_feedback`. Usa el archivo consultas.toml de esa carpeta y conserva el alcance de la corrección. Añade las nuevas preguntas al caso copiado con periodos crecientes. Para reanudar un punto anterior, parte de su prefijo y vuelve a revisar las dependencias de opciones. Regenera en otra carpeta y compara el cambio. Los identificadores son locales a cada corrida.

Para seguir preguntando sin perder el caso, crea un TOML que solo contenga nuevas tablas `[[consulta]]` posteriores al último periodo. Ejecuta `python "$s\consultas.py" "$d\ID\consultas.toml" --ampliar "$d\nuevas.toml"`. Se conserva el historial previo y se crea otra corrida. Se hereda respuestas.toml si existe en la carpeta de origen, salvo si proporcionas una nueva lista completa. Los números de universo pueden cambiar al añadir preguntas. Si una comparación quedaba en el último hito, su distribución temporal puede expandirse hasta el nuevo hito.

## Revisar la entrega

Abre consultas.html. El control de arriba avanza por temas. El segundo recorre todas las preguntas. Busca por texto o por número. Usa «Cambiar una opción» para comparar una alternativa a la vez. Los botones Sí, No y ? filtran planes sin hacer reservas. «Hasta este hito» usa la evidencia de partida y solo las respuestas ya alcanzadas. «Todas las respuestas» compara el final. El mapa conserva el universo elegido y permite volver al cuaderno. Las estrellas son locales al navegador. Descarga Markdown para mantener la recomendación con los importes editados. Los datos de la corrida conservan los valores originales. Para validar ejecuta `python tests/verificar_consultas.py RUTA_DE_CORRIDA` desde la raíz de la skill. Para comprobar el movimiento del árbol usa `python tests/verificar_espacio.py RUTA_DE_CORRIDA --browser chromium --cpu`.

- `preguntas.parquet` contiene todos los turnos y su reloj. `recomendaciones.parquet` describe las respuestas principales por alternativa. `planes.parquet` contiene los desgloses por identificador. Para reconstruir una ruta combina su código binario con las opciones de cada pregunta en orden, de izquierda a derecha, 0 = sí y 1 = no.
- `universos.parquet` guarda por universo cuántos planes encajan y los identificadores sugeridos por perfil. Un identificador 0 indica que no hay plan. `evolucion.parquet` registra las recomendaciones por prefijo de cada bifurcación, mediante rangos inclusivos de universos. La ausencia de límites implica una sola línea sin índice de bifurcaciones.
- `recomendaciones.md` y `memoria.md` conservan la síntesis, ambas respuestas y la auditoría. Los datos tabulares se comprimen en Zstandard. Comprueba que no se anuncien fechas, cupos o permisos ficticios como hechos. Entrega la carpeta completa para mantener los enlaces del visor.
