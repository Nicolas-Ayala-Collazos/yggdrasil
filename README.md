# Yggdrasil

**Yggdrasil convierte las preguntas de una conversación en planes que puedes comparar.** Define qué debe mantenerse, qué falta por saber y cuánto cuesta cada alternativa. Si cambia una respuesta, puedes ver qué planes siguen siendo posibles, qué cambia en el presupuesto y qué conviene verificar primero.

[**Probar en el navegador**](https://nicolas-ayala-collazos.github.io/yggdrasil/) · [Armar el viaje a San Andrés](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html) · [Ver el video narrado](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/Yggdrasil-0.3.0.mp4) · [Guía ilustrada](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/Yggdrasil-0.3.0.pdf) · [Descargas](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/latest) · [English](README.en.md)

## ¿En qué decisiones ayuda?

| Prueba un ejemplo | Pregunta que cambia el plan |
| --- | --- |
| [Viaje en pareja](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html) | ¿Cuánto ahorramos si quitamos el buceo y mantenemos la vuelta a la isla? |
| [Organización de un taller](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?ejemplo=taller) | ¿Qué presupuesto necesitamos si toca alquilar el salón y el proyector? |
| [Compra a un proveedor](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?ejemplo=compra) | ¿Cuánto cuesta el pedido con el envío, el montaje y los accesorios? |
| [Lanzamiento de un piloto](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?ejemplo=piloto) | ¿Qué cambia si el equipo necesita apoyo de diseño o equipos alquilados? |

El [editor web](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html) compara hasta seis preguntas independientes y 64 presupuestos. El simulador completo permite definir dependencias, descartar combinaciones incompatibles y conservar las razones de cada decisión. También se puede adaptar a turnos de personal, programas de capacitación o rutas de reparto definiendo las opciones y los requisitos en un [caso TOML](references/consultas.md).

Yggdrasil se distribuye como **skill de Codex** y paquete de Python. Los datos se guardan en Parquet con compresión Zstandard. Puedes ejecutar los cálculos con Python o usar el motor opcional de Rust.

## San Andrés en cuatro días

Dos personas ya tienen vuelos y quieren decidir si prueban el buceo. Una de ellas quiere conservar la vuelta a la isla del domingo. En la [línea de tiempo](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html), abre el domingo, selecciona **Vuelta a la isla con entradas** y pulsa **Fijar esta elección**. Después cambia el sábado. El resto de la ruta se recalcula respetando lo que fijaste.

[![Itinerario de San Andrés con tres criterios de elección, cuatro días y el presupuesto desglosado para dos personas.](docs/itinerario.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html)

| Sábado | Viernes, domingo y lunes | Total para dos | Ahorro frente a bucear juntos |
| --- | --- | ---: | ---: |
| [Bucear juntos](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=si) | Malecón, vuelta a la isla y paseo corto | $2.965.600 | — |
| [Bucea una persona](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=uno) | Se mantienen | $2.811.600 | $154.000 |
| [Sin cupos](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=no) | Se mantienen | $2.657.600 | $308.000 |

Los importes ilustrativos están en pesos colombianos e incluyen 10 % de margen. Los vuelos están excluidos. La segunda escuela se supone descartada. Al faltar el cupo en la principal, los planes compatibles bajan de 1.404 a 432. Cada plaza cuesta $140.000 y añade $14.000 de margen.

### ¿Dónde dormir y dónde cenar?

El [Hostal San Andrés Divers](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=hotel) aparece con nombre, zona, condiciones y la fuente de los $936.000 por tres noches. El primer turno de buceo empieza a las 8, justo cuando termina el desayuno. En [Antes de reservar](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=pendientes) tienes la pregunta para coordinar ambos horarios. Puedes copiarla y enviarla cuando quieras.

[![Días del viaje con los operadores, los restaurantes y los importes para dos.](docs/restaurantes.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=comidas)

Abre [las nueve comidas](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=comidas) o [la cena del sábado](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=cena). En La Regatta, dos arroces suman $145.000. Si no hay mesa, las dos pastas de La Barcarola cuestan $98.000. El saldo de la partida de comidas pasa de $5.100 a $52.100. El total del viaje se mantiene porque ambas cenas caben en los $600.000 previstos.

Los cuatro alojamientos y los seis restaurantes son reales. Las fechas y los cupos son de ejemplo. Los precios son referencias sujetas a cambios. La [guía con las cartas y las condiciones](docs/san-andres.md#lugares) explica qué revisar. Los embeddings ayudan a ordenar las rutas. Reglas explícitas adaptan las comidas a los horarios, las excursiones y las preferencias que fijes.

### Tres formas de elegir

Antes de fijar actividades, **Mejor precio** devuelve $2.415.600 con paseos gratuitos. **Para ustedes** recomienda bucear y recorrer la isla por $2.965.600. **Experiencia** llega a $3.724.600 al priorizar los puntos del catálogo para comidas, transporte, salidas y otros extras.

En **Conversación**, añade «Cena especial» a las prioridades iniciales. El total sube a $3.119.600 porque al suplemento de $140.000 se le agrega el margen de $14.000. La recomendación usa embeddings de 768 dimensiones para comparar cada interés con las opciones de su grupo. Suma esa afinidad a los puntos de experiencia y descuenta el costo al ordenar las rutas. **Cómo se elige** explica los pesos y las coincidencias. Las valoraciones son supuestos de la demo. Puedes quitar temas, ajustar precios y fijar un tope.

### De las preguntas al itinerario

[![Árbol de San Andrés en 3D con el camino elegido en dorado y las alternativas abiertas.](docs/san-andres.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=3d)

El reloj de la conversación recorre dos milenios virtuales, mientras el viaje permanece en cuatro días. El ejemplo combina 50 preguntas escritas y 68.364 comparaciones calculadas. Las 17 incógnitas binarias originan 131.072 universos. El catálogo tiene 11.664 planes distintos, cada uno compatible con uno o más universos. En 8.192 universos falta alojamiento.

[Recorrido paso a paso](docs/san-andres.md) · [Pregunta 20](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=20) · [Árbol 4D](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=4d) · [Hugging Face Spaces](https://huggingface.co/spaces/N1c0l4s/yggdrasil) · [Skills.sh](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil)

## Instalación

### Quiero explorar sin instalar nada

La [demo web](https://nicolas-ayala-collazos.github.io/yggdrasil/) funciona sin cuentas. Para usarla sin conexión, descarga [el ZIP de la demo](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-demo-0.3.0.zip), extrae todos los archivos juntos y abre `index.html`.

### Quiero ejecutar el ejemplo con Python

Usa Python 3.11 o posterior en un entorno virtual activo. El paquete instala NumPy y PyArrow. La demo funciona sin claves de API, Ollama ni compilador de Rust.

```bash
python -m pip install "https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil_codex-0.3.0-py3-none-any.whl#sha256=903b652a23fba00863b3fa641bb73dd64d1ed9fc6b986446741737d21b9a8eaf"
yggdrasil demo --salida resultados --abrir
```

Se imprime la ruta de la carpeta nueva y se abre el itinerario. Los embeddings del ejemplo vienen incluidos y funcionan sin conexión. Para procesar textos nuevos consulta [la guía de la línea de tiempo](references/itinerario.md). También puedes usar `python -m yggdrasil_codex demo`. Si trabajas desde un clon del repositorio, instala con `python -m pip install .`.

### Quiero usar la skill en Codex

Puedes [ver la ficha en Skills.sh](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil) y [comprobar los archivos antes de instalarlos](SECURITY.md#verificar-una-descarga).

Para añadirla a **un proyecto**, abre su carpeta con Node.js y un entorno de Python 3.11 o posterior activos. Revisa el origen que muestra el instalador de [Skills](https://skills.sh/docs) antes de aceptar.

```bash
npx skills add Nicolas-Ayala-Collazos/yggdrasil --skill yggdrasil -a codex --copy
python -m pip install -r .agents/skills/yggdrasil/requirements.txt
```

Abre una sesión de Codex en el proyecto y escribe `$yggdrasil`. Para comprobar la instalación sin iniciar Codex puedes ejecutar `python .agents/skills/yggdrasil/scripts/consultas.py .agents/skills/yggdrasil/examples/san-andres.toml --salida resultados`.

### Plugin de escritorio

[Descarga el plugin experimental](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-plugin-0.3.0.zip). Contiene la misma skill en formato Agent Plugin para probar en un entorno de escritorio compatible. Requiere Python 3.11 o posterior, NumPy y PyArrow. Para construir el ZIP desde el código fuente, instala las dependencias del proyecto y ejecuta `python tools/empacar_plugin.py`. El archivo local se distribuye desde GitHub y aún no figura en el directorio oficial.

### Instalación personal con ZIP

Descarga [la skill](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-skill-0.3.0.zip) y extrae la carpeta `yggdrasil` en `~/.codex/skills/`. Conserva tu copia anterior si ya tenías la skill instalada. Instala sus dependencias con el Python que usará Codex.

```bash
python -m pip install -r ~/.codex/skills/yggdrasil/requirements.txt
```

En PowerShell usa `python -m pip install -r "$HOME\.codex\skills\yggdrasil\requirements.txt"`. Abre una sesión nueva y prueba una petición como esta.

> Usa $yggdrasil para comparar una jornada de lectura de dos horas. Simula que sigo haciendo preguntas durante diez años. Mantén fija la duración de la jornada. Si no puedes comprobar el cupo de la sala, explora ambas respuestas y guarda los planes y las recomendaciones.

Las instrucciones están en [SKILL.md](SKILL.md). En Windows, `Abrir Yggdrasil.cmd` inicia la plataforma local del repositorio o de la skill.

## Mis propios datos

Desde la raíz del repositorio, estos comandos crean dos carpetas independientes. El segundo incorpora una respuesta de ejemplo y reduce a 16 las incógnitas pendientes.

```bash
yggdrasil consultas examples/san-andres.toml --salida resultados
yggdrasil consultas examples/san-andres.toml --respuestas examples/sin-buceo.toml --salida resultados
```

Usa la carpeta concreta que imprime el primer comando en lugar de `RUTA`. También puedes extraer [las quince tablas de ejemplo](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-parquet-0.3.0.zip) y apuntar a esa carpeta.

```bash
yggdrasil datos RUTA
yggdrasil datos RUTA --universo 49485
yggdrasil datos RUTA --tabla rutas_viaje --donde universo=49997
yggdrasil datos RUTA --tabla recomendaciones --donde hito=20 --columnas supuesto recomendacion
yggdrasil datos RUTA --tabla planes --donde plan=8090 --exportar plan-8090.parquet
```

El lector filtra por columna y guarda selecciones con compresión Zstandard. Por defecto devuelve cinco filas. Puedes pedir hasta 10.000 por selección con `--limite`. [Guía de Parquet y Rust](docs/motor.md) · [Cómo definir y ampliar un caso](references/consultas.md).

## Qué hace cada modo

| Comando | Uso |
| --- | --- |
| `yggdrasil consultas` | Formula y compara alternativas de un caso TOML, con recomendaciones para ambas respuestas y evidencia posterior. |
| `yggdrasil itinerario RUTA` | Construye la línea de tiempo de una corrida de viaje. Para textos nuevos usa Ollama con Nomic Embed Text en local. |
| `yggdrasil datos` | Lee tablas, filtra filas y exporta selecciones nuevas en Parquet. |
| `yggdrasil lote` | Evalúa decisiones binarias con un calendario común y puntuaciones definidas de antemano. |
| `yggdrasil dialogo` | Genera intercambios según la historia de cada rama con Ollama, Qwen 2.5 7B y Nomic Embed Text en local. |
| `yggdrasil visor` | Inicia la plataforma en `127.0.0.1` y carga las simulaciones de `~/Documents/Yggdrasil/`. |

El visor ofrece un mapa 2D, una órbita 3D y una reproducción 4D donde la cuarta dimensión es el tiempo simulado. El [ejemplo por lotes](references/asistente.toml) y la [guía de operación](references/operacion.md) cubren los modos adicionales.

## Alcance y privacidad

Cada caso representa un conjunto finito de preguntas, opciones y supuestos. Una bifurcación indica información que falta o una acción pendiente. Las ramas no verifican disponibilidad, reservan plazas ni conceden permisos. El diálogo con un modelo es opcional y tiene su propio modo.

Por defecto las corridas se guardan en `~/Documents/Yggdrasil/`. El visor local se cierra con Ctrl+C o tras 30 minutos de inactividad. Los informes pueden contener texto del caso. Revisa lo que compartes y mantén los datos privados fuera del repositorio. Consulta [seguridad](SECURITY.md).

## Desarrollo

```bash
python -m unittest discover -s tests -v
cargo test --manifest-path native/Cargo.toml --locked --offline
cargo build --manifest-path native/Cargo.toml --release --locked --offline
python tools/comparar_motores.py --repeticiones 3
```

Las pruebas de Python se pueden ejecutar sin Rust. La [guía de contribución](CONTRIBUTING.md) explica cómo probar el navegador, reproducir las capturas y crear los paquetes. Si tienes otro caso de uso, [propón un ejemplo con datos ficticios](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/issues/new/choose).

[Licencia MIT](LICENSE) · [Cambios](CHANGELOG.md) · [Pruebas en GitHub](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/actions/workflows/checks.yml)

[Foto de San Andrés · Mr.Jhosimar, CC BY-SA 3.0](examples/CREDITOS.md)
