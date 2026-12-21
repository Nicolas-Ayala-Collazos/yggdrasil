# Parquet y el motor opcional de Rust

El paquete de Python prepara los datos, valida las incompatibilidades y escribe los Parquet con compresión Zstandard. El motor Rust se encarga de calcular cuántos planes siguen siendo posibles y cuál gana en cada perfil. Puedes usar el paquete completo sin instalar Rust.

## Consultar una carpeta

El comando `yggdrasil datos RUTA` enumera las tablas disponibles y muestra el número de filas y las columnas. En un clon puedes sustituir `yggdrasil datos` por `python scripts/datos.py`. Usa la carpeta que imprime la simulación. El ejemplo público contiene lo siguiente.

| Tabla | Filas | Cómo leerla |
| --- | ---: | --- |
| `universos.parquet` | 131.072 | Una combinación de respuestas por fila. Los perfiles guardan el identificador del plan elegido. Cero indica que no hay ganador. |
| `planes.parquet` | 11.664 | Opciones, requisitos, subtotal, total y puntos de cada plan. |
| `preguntas.parquet` | 68.414 | Turnos, fechas virtuales, comparaciones y diferencias. |
| `recomendaciones.parquet` | 67 | Una fila por respuesta posible a cada pregunta principal. |
| `grafo.parquet` | 67 | Alternativas, efectos y datos del árbol. |
| `hitos.parquet` | 50 | Calendario, acumulados y evolución de las preguntas. |
| `evolucion.parquet` | 262.142 | Cada grupo de universos con las mismas respuestas hasta una bifurcación y su referencia provisional. |
| `embeddings.parquet` | 93 | Vectores de los textos del caso de ejemplo, las preguntas, los intereses y las opciones. |
| `afinidades.parquet` | 324 | Similitud y centipuntos por tema, grupo y opción. |
| `puntuacion_viaje.parquet` | 11.664 | Precio, experiencia, afinidad y orden de cada plan. |
| `rutas_viaje.parquet` | 131.072 | Ganadores de precio, afinidad y experiencia por universo. |

El modo `consultas` genera las siete primeras tablas. `itinerario` añade las cuatro de viaje. `demo` genera las once sin tener que iniciar un servidor de modelos.

```bash
yggdrasil datos RUTA --universo 49997
yggdrasil datos RUTA --tabla rutas_viaje --donde universo=49485
yggdrasil datos RUTA --tabla planes --donde plan=8000 --columnas plan total opciones
yggdrasil datos RUTA --tabla recomendaciones --donde hito=20 --donde supuesto=No
yggdrasil datos RUTA --tabla preguntas --donde hito=43 --limite 100 --exportar muestra.parquet
```

Los filtros de igualdad se combinan con «y». Las selecciones se guardan en un archivo nuevo. Por defecto se muestran o exportan cinco filas. Usa `--limite` para elegir entre 1 y 10.000. Para análisis completos puedes leer las tablas en cualquier herramienta compatible con Parquet.

```python
from pathlib import Path
import pyarrow.parquet as pq

run = Path("RUTA")
u = pq.read_table(run / "universos.parquet",
                  columns=["universo", "planes", "equilibrio"],
                  filters=[("universo", "in", [49485, 49997])])
print(u.to_pylist())
```

Los identificadores son locales a una corrida. Al confirmar un hecho cambia la cantidad de preguntas binarias pendientes. Compara las condiciones y los identificadores del catálogo antes de enlazar corridas distintas.

## Activar Rust

La opción `--motor auto` usa Python salvo que configures `YGGDRASIL_RUST`. Elige `--motor python` para reproducir el cálculo de referencia. Con `--motor rust` se exige el ejecutable y se informa si falta. El motor realmente usado queda registrado en `estado.toml`.

### Windows x64 con el ZIP de la versión

Comprueba el SHA-256 del ZIP con `Get-FileHash` frente al archivo `SHA256SUMS` publicado en la misma versión. Extrae los archivos en una carpeta de confianza. Desde esa carpeta y con el paquete de Python instalado, ejecuta en PowerShell lo siguiente.

```powershell
$env:YGGDRASIL_RUST = (Resolve-Path .\yggdrasil-motor.exe).Path
yggdrasil demo --motor rust --salida resultados --abrir
```

La variable dura lo que dure la sesión. El ejecutable es un componente que invoca Python y espera datos binarios por la entrada estándar. No requiere instalación independiente ni se abre con doble clic.

### Compilar desde el repositorio

Usa un entorno de Rust estable y su enlazador. El proyecto de Cargo no incorpora dependencias externas.

```bash
cargo test --manifest-path native/Cargo.toml --locked --offline
cargo build --manifest-path native/Cargo.toml --release --locked --offline
python scripts/consultas.py examples/san-andres.toml --motor rust
```

Desde un paquete instalado, indica la ruta del ejecutable de tu clon. En Linux o macOS puedes usar `export YGGDRASIL_RUST="$PWD/native/target/release/yggdrasil-motor"`. En Windows usa `$env:YGGDRASIL_RUST = (Resolve-Path .\native\target\release\yggdrasil-motor.exe).Path`.

## Cómo se comprueba la equivalencia

Python usa conjuntos de bits por perfil. Rust agrupa los planes por los requisitos que necesitan y combina subconjuntos. Para ahorro minimiza el coste. Para equilibrio y comodidad minimiza `total − unidad × puntos`. Desempata por precio y después por identificador. La puntuación nunca modifica el importe a pagar.

El protocolo local `YGG1` usa enteros little-endian. La cabecera contiene la firma y dos enteros de 32 bits sin signo, el número de incógnitas y el de planes. Cada plan aporta su identificador, la máscara de requisitos y tres valores de ordenación de 64 bits con signo. La respuesta contiene cuatro enteros de 32 bits por universo, el recuento de planes y los tres ganadores. Los textos y las fuentes permanecen en Python.

Con N incógnitas, Rust procesa O(N × 2^N) combinaciones parciales y reserva 16 bytes por universo, más el catálogo y las estructuras de Python. El máximo de 24 incógnitas supone unos 256 MiB solo para el vector de resultados. Para reducir consumo divide el caso o incorpora hechos confirmados. El recuento de universos no representa probabilidades.

```bash
python tools/comparar_motores.py --repeticiones 5
python tools/comparar_motores.py --repeticiones 1 --respuestas examples/sin-buceo.toml
```

El script alterna los motores para generar las siete tablas de consultas. A continuación usa el mismo selector de itinerario en Python para ambos resultados y contrasta las quince tablas completas con PyArrow. Los tiempos miden el modo de consultas con escritura e informes. La construcción de la línea de tiempo y la comparación de tablas quedan fuera del cronómetro. Los resultados dependen del equipo y de la carga de trabajo.

En una prueba local de la versión 0.3.0 con Windows x64, Python 3.11 y Rust 1.100.1, la mediana de tres ejecuciones fue **1,390 s en Python y 0,775 s con el motor Rust**. Las quince tablas coincidieron en las tres repeticiones y en una prueba adicional con la respuesta ficticia sin cupos.
