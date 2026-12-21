# Yggdrasil

[Instalar desde Skills.sh](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil) · [Hugging Face Spaces](https://huggingface.co/spaces/N1c0l4s/yggdrasil)

**Simula decisiones, compara presupuestos y guarda qué harías si cambia una respuesta.** Yggdrasil es una skill de Codex y un paquete de Python que funciona en local. Guarda las tablas en Parquet y ofrece un motor opcional en Rust.

[**Probar la demo en el navegador**](https://nicolas-ayala-collazos.github.io/yggdrasil/) · [Crear mi caso](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html) · [Video con voz en español · 18 s](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/Yggdrasil-San-Andres-voz.mp4) · [Descargar la versión](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/latest) · [English](README.en.md) · [Contribuir](CONTRIBUTING.md)

[![El árbol de Yggdrasil resalta la pregunta sobre disponibilidad de buceo en San Andrés.](docs/san-andres.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=3d)

## ¿Y si la escuela de buceo se queda sin cupos?

Dos personas planean cuatro días en San Andrés. Sus vuelos ya están cubiertos y quieren comparar qué pasa si bucean juntas, por separado o si cambian de actividad. **El viaje dura cuatro días. El reloj simula lo que podrían seguir preguntando durante dos milenios.** Los precios del ejemplo son ilustrativos.

[Abre la pregunta 20](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=20), cambia **Sí** por **No** y observa qué recomienda el perfil de equilibrio. En ambos escenarios la segunda escuela está descartada. Solo cambia la disponibilidad de la principal.

| Respuesta | Planes compatibles | Actividad elegida | Total para dos, COP |
| --- | ---: | --- | ---: |
| [Hay cupo · U49485](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=20&p=8090) | 1.404 | Bautismo juntos · P8090 | $2.965.600 |
| [Sin cupo · U49997](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49997&h=20&p=8000) | 432 | Mañana libre · P8000 | $2.657.600 |

La diferencia es **$308.000 COP** con el 10 % de margen incluido. Si hay cupo y solo bucea una persona, [el plan P8030](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=43&p=8030) cuesta $2.811.600. El hotel, las comidas, el transporte y las demás actividades se mantienen iguales.

[![El visor compara las recomendaciones de la rama Sí y la rama No.](docs/ramas.png)](docs/san-andres.md)

El [ejercicio completo](docs/san-andres.md) parte de **50 preguntas escritas** y produce **68.364 consultas calculadas**. Las 17 incógnitas binarias permiten 131.072 combinaciones de respuestas. El catálogo reúne 11.664 planes distintos. Un mismo plan puede encajar en muchos escenarios y 8.192 escenarios quedan sin plan. Todos los resultados son condicionales a los datos del [caso TOML](examples/san-andres.toml).

## Instalación

### Quiero explorar sin instalar nada

La [demo web](https://nicolas-ayala-collazos.github.io/yggdrasil/) funciona sin cuentas. Para usarla sin conexión, descarga [el ZIP de la demo](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-demo-0.1.0.zip), extrae todos los archivos juntos y abre `index.html`.

### Quiero ejecutar el ejemplo con Python

Usa Python 3.11 o posterior en un entorno virtual activo. El paquete instala NumPy y PyArrow. La demo funciona sin claves de API, Ollama ni compilador de Rust.

```bash
python -m pip install https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil_codex-0.1.0-py3-none-any.whl
yggdrasil demo --salida resultados --abrir
```

Se imprime la ruta de la carpeta nueva y se abre el cuaderno. También puedes usar `python -m yggdrasil_codex demo`. Si trabajas desde un clon del repositorio, instala con `python -m pip install .`.

### Quiero usar la skill en Codex

Para añadirla a **un proyecto**, abre su carpeta con Node.js y un entorno de Python 3.11 o posterior activos. Revisa el origen que muestra el instalador de [Skills](https://skills.sh/docs) antes de aceptar.

```bash
npx skills add Nicolas-Ayala-Collazos/yggdrasil --skill yggdrasil -a codex --copy
python -m pip install -r .agents/skills/yggdrasil/requirements.txt
```

Abre una sesión de Codex en el proyecto y escribe `$yggdrasil`. Para comprobar la instalación sin iniciar Codex puedes ejecutar `python .agents/skills/yggdrasil/scripts/consultas.py .agents/skills/yggdrasil/examples/san-andres.toml --salida resultados`.

### Plugin de escritorio

[Descarga el plugin experimental](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-plugin-0.1.0.zip). Contiene la misma skill en formato Agent Plugin para probar en un entorno de escritorio compatible. Requiere Python 3.11 o posterior, NumPy y PyArrow. Para construir el ZIP desde el código fuente, instala las dependencias del proyecto y ejecuta `python tools/empacar_plugin.py`. El archivo local se distribuye desde GitHub y aún no figura en el directorio oficial.

### Instalación personal con ZIP

Descarga [la skill](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-skill-0.1.0.zip) y extrae la carpeta `yggdrasil` en `~/.codex/skills/`. Conserva tu copia anterior si ya tenías la skill instalada. Instala sus dependencias con el Python que usará Codex.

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

Usa la carpeta concreta que imprime el primer comando en lugar de `RUTA`. También puedes extraer [las siete tablas de ejemplo](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-parquet-0.1.0.zip) y apuntar a esa carpeta.

```bash
yggdrasil datos RUTA
yggdrasil datos RUTA --universo 49485
yggdrasil datos RUTA --tabla recomendaciones --donde hito=20 --columnas supuesto recomendacion
yggdrasil datos RUTA --tabla planes --donde plan=8090 --exportar plan-8090.parquet
```

El lector filtra por columna y guarda selecciones con compresión Zstandard. Por defecto devuelve cinco filas. Puedes pedir hasta 10.000 por selección con `--limite`. [Guía de Parquet y Rust](docs/motor.md) · [Cómo definir y ampliar un caso](references/consultas.md).

## Qué hace cada modo

| Comando | Uso |
| --- | --- |
| `yggdrasil consultas` | Formula y compara alternativas de un caso TOML, con recomendaciones para ambas respuestas y evidencia posterior. |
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
