# Cambios

## 0.3.0 · 21 de diciembre de 2026

- San Andrés incluye 16 fichas con fuentes, cuatro alojamientos, seis restaurantes y nueve momentos para comer. Cada día reúne la actividad, el plato y el precio para dos.
- La guía propone qué confirmar, detecta cruces de horario y prepara preguntas para copiar. Permite fijar una comida, probar otro lugar, editar el precio y recuperar una elección al volver a un plan compatible.
- El presupuesto incorpora solo el exceso sobre el dinero previsto para comidas antes de aplicar el margen. La descarga en Markdown incluye lugares y alternativas.
- Se agregan cuatro tablas Parquet con compresión Zstandard. El ejemplo conserva las 11.664 rutas y las 131.072 combinaciones. Las consultas sin guía siguen admitidas.
- La web incorpora accesos directos a alojamiento, comidas, cena y comprobaciones. El recorrido narrado dura 34 segundos y la guía ilustrada contiene nueve páginas. Los subtítulos funcionan sin conexión.

## 0.2.0 · 21 de diciembre de 2026

- La línea de tiempo ordena el viaje por días y conserva las elecciones fijas al cambiar el presupuesto, los supuestos y el criterio. Se puede deshacer el último ajuste, guardar versiones y descargar el plan.
- La recomendación combina experiencia, precio y afinidad con los temas de la conversación. La demo incluye los embeddings públicos para funcionar sin conexión. Para textos nuevos se usa Ollama local.
- `yggdrasil demo --abrir` abre el itinerario. `yggdrasil itinerario RUTA` permite construir uno a partir de una corrida de viaje para dos en COP.
- El lector de Parquet reconoce cuatro tablas adicionales. Se comprueba la igualdad de las once tablas al ejecutar el catálogo con Python y con Rust.
- La portada bilingüe añade ejemplos de eventos, compras y lanzamientos. El caso de San Andrés incluye una guía ilustrada, video narrado y subtítulos.

## 0.1.0 · 21 de diciembre de 2026

Primera distribución empaquetada de Yggdrasil para Python y Codex.

- El modo de consultas separa el tiempo de la conversación de la duración del caso y admite décadas, siglos y milenios.
- Se guardan recomendaciones por respuesta y por plan. Es posible incorporar evidencia y ampliar el calendario en una carpeta nueva.
- El cuaderno incluye filtros, favoritos, cambio de precios, comparación de alternativas y descarga de la recomendación.
- El lector de Parquet permite consultar universos, aplicar filtros y guardar una selección con Zstandard.
- El motor opcional en Rust calcula el número de planes y los tres perfiles por escenario. La herramienta de comparación comprueba que todas las tablas coincidan con Python.
- El caso ilustrativo de San Andrés incluye una demo navegable, las siete tablas Parquet y un recorrido paso a paso con capturas.
- Continúan disponibles la exploración 2D, 3D y 4D, los lotes, el diálogo local con Ollama y los informes imprimibles.
