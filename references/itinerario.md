# Línea de tiempo de un viaje

El cuaderno conserva el reloj de las preguntas. El itinerario presenta los días del viaje, en orden, y recalcula planes enteros entre los que satisfacen los supuestos. La plantilla actual contempla dos viajeros, vuelos excluidos y precios en COP.

## Crear una vista

1. Conserva la corrida original. En un caso de consultas con catálogo, añade una tabla `[viaje]` como la de [San Andrés](../examples/san-andres.toml). Su fecha de inicio controla el primer día real. Usa una fecha ficticia solo en ejemplos y rotúlala. Indica el corte de precios y resume la conversación sin inventar preferencias.
2. Distribuye cada grupo del catálogo una sola vez entre `generales` y las listas `grupos` de cada `[[viaje.dia]]`. Cada grupo del día requiere una franja. Añade notas de horario y dependencias sin dar por confirmadas las reservas.
3. Define intereses con nombre, consulta en lenguaje natural (`texto`), grupos y números de hitos asociados. Marca `activo` solo como punto de partida explícito. Una pregunta sobre un riesgo no implica que la persona quiera asumirlo. Se pueden añadir descripciones semánticas en `[viaje.rasgos]`, etiquetas cortas en `[viaje.etiquetas]` y advertencias por condición en `[viaje.alertas]`.
4. Ejecuta `python scripts/consultas.py caso.toml` y después `python scripts/itinerario.py CARPETA_DE_LA_CORRIDA`. Con el paquete instalado, el segundo paso es `yggdrasil itinerario CARPETA_DE_LA_CORRIDA`. Si se usa `--foto archivo.jpg`, especifica autor, crédito con URL HTTPS, licencia y URL de licencia en la tabla de viaje. El archivo se incrusta en el HTML. Usa una foto autorizada.
5. Abre `viaje.html`. Conserva juntos el cuaderno, árbol, informe y archivos de evidencia. Puedes añadir preguntas con `consultas --ampliar`, registrar hechos respaldados con `--respuestas` y generar la nueva ruta en la corrida resultante.

## Datos y límites

La demo empaquetada incluye los vectores de los textos públicos exactos y funciona sin conexión. El generador de nuevos vectores usa el modelo local `nomic-embed-text:latest` en Ollama. Para textos nuevos necesita el modelo previamente instalado y el servidor local activo. La vista generada funciona sin servidor. Los textos que forman el caso y sus vectores se guardan en la carpeta de la corrida. No incluyas corridas personales en un paquete público.

- `embeddings.parquet` guarda vectores normalizados. `afinidades.parquet` conserva similitudes y aportes por grupo. Se reutiliza el texto con igual identificador de modelo en la misma corrida.
- `puntuacion_viaje.parquet` guarda la puntuación inicial. `rutas_viaje.parquet` identifica el plan ganador de cada criterio por universo. Cero indica que no hay plan compatible. `itinerario.toml` registra los pesos, planes de referencia y segundos del cálculo secundario.
- Mejor precio compara totales con margen. Experiencia combina 80 % de equilibrio y 20 % de comodidad. Para ustedes añade hasta 14 puntos por grupo según similitud coseno y descuenta el costo usando la unidad del caso. Los intereses combinan 75 % del tema y 25 % del resumen. Una pregunta priorizada usa su vector. La cobertura es un recuento de combinaciones.
- El visor permite buscar preguntas ya simuladas, priorizar temas, fijar elecciones, probar un no, actualizar importes y comparar rutas guardadas. Explorar todo incluye hipótesis inicialmente descartadas. Los cambios interactivos permanecen en ese navegador y no actualizan las tablas de origen. Descarga el plan en Markdown para conservarlo fuera del navegador.
- Verifica las condiciones de cada finalista. Las puntuaciones reflejan supuestos de diseño. Los embeddings no prueban hechos, disponibilidad, salud ni intención de compra.

## Ejemplo incluido

Desde un clon, genera la corrida con `python scripts/consultas.py examples/san-andres.toml --salida resultados`. Con la ruta concreta que imprime, usa `python scripts/itinerario.py RUTA --foto examples/san-andres.jpg`. Con el paquete instalado basta ejecutar `yggdrasil demo --abrir`.

La caché `examples/san-andres-embeddings.parquet` contiene 93 vectores de 768 dimensiones. Cada entrada se asocia al texto exacto y al nombre del modelo. Para renovar la caché en desarrollo, usa una carpeta de prueba vacía y mueve la caché anterior a un respaldo. Genera de nuevo el caso público, revisa que las entradas solo contengan los textos del ejemplo y copia su `embeddings.parquet` con el nombre indicado. El generador de distribución falla si falta algún vector. Nunca uses datos de una corrida personal.

## Guía opcional con lugares concretos

En `viaje.guia` de [San Andrés](../examples/san-andres.toml) está el ejemplo completo. Si el caso carece de guía, el visor mantiene el itinerario habitual. Para adaptarlo, usa estas convenciones.

1. Indica los identificadores de grupos `alojamiento`, `comidas` y `cena`, la provisión de `agua` para dos y el `corte` de las fuentes. `vinculos` asocia opciones del catálogo a establecimientos. `estados` recoge qué se pudo comprobar. Los atajos de horarios y avisos específicos de San Andrés se activan con `plantilla = "san_andres"`. Omite esta plantilla en otras ciudades.
2. Define `[[viaje.guia.lugar]]` con identificador, nombre, zona, horarios, consulta para el mapa, pregunta y fuente. Registra la URL y las cartas HTTPS como `[[fuente]]` del caso. Los menús se abren en el sitio de origen. Una tarifa y un horario publicados no garantizan cupo. Una consulta que falla deja una incógnita.
3. En `[[viaje.guia.plato]]` registra el importe entero para dos, qué incluye, la procedencia, el lugar y el enlace si corresponde. Los alimentos incluidos se registran a cero. Las provisiones sin lugar concreto se marcan como estimaciones. Define cada `[[viaje.guia.turno]]` con su día contado desde uno, nombre, hora propuesta y opciones en orden de preferencia.
4. Una `[[viaje.guia.regla]]` se aplica a los `turnos` si está activa `alguna` de sus opciones del catálogo. En orden de declaración, `priorizar` mueve platos al principio y `solo` sustituye la lista. Un restaurante fijado vuelve al recuperar una ruta compatible. Prueba especialmente las llegadas tardías, los desayunos incluidos y las salidas en barco.
5. El cálculo suma platos y agua, resta el presupuesto de comidas y el suplemento de cena y solo añade al subtotal la diferencia positiva. Después aplica el margen una vez. Los datos precalculados deben reproducir el importe inicial del caso. Los cambios locales del navegador se conservan al guardar o descargar la ruta.

El ejemplo entrega quince tablas. `lugares.parquet` conserva las referencias, `platos.parquet` los costos, `turnos_comida.parquet` los horarios y `reglas_comida.parquet` las condiciones ordenadas. Los embeddings ordenan opciones del catálogo según la conversación. Las sugerencias de platos dependen de las reglas, las elecciones y los precios registrados. Las preguntas para copiar y la lista de comprobaciones son locales.
