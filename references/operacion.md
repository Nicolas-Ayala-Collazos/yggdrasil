# Operación y auditoría

Para explorar preguntas durante meses, décadas o milenios sobre un caso de duración fija, sigue [Consultas](consultas.md). Ese modo guarda los perfiles de plan en lugar de puntuaciones de verdad y conserva su propio archivo de entrada.

## Mapa interactivo

Desde `Documentos\Yggdrasil\Abrir Yggdrasil.cmd` se inicia la plataforma en un puerto temporal de 127.0.0.1. Ctrl+C en la consola detiene el servidor. Se cierra tras 30 minutos sin solicitudes. El botón **Simulaciones** abre el catálogo local, permite crear diálogos con Qwen y diseñar lotes sin escribir código. **Calcular hasta** determina el último hito incluido. El editor trabaja sobre un borrador. Los datos se guardan en una carpeta nueva.

En cada corrida abre `arbol.html`. La línea se lee de izquierda a derecha y el árbol desde las raíces. El hilo dorado es el recorrido seleccionado. Las puntas de color representan familias alternativas. Los números de las puntas cuentan finales agrupados. El contador inferior muestra cuántos universos existen en la fecha seleccionada. El recorrido total aparece arriba. Un mapa pequeño puede resumir puntos próximos. Todas las fechas siguen disponibles mediante el control de tiempo, las flechas y la bitácora.

- Pulsa el número de universo para saltar a cualquier ruta o a los tres máximos. Una URL con `#u=2&h=3&vista=arbol` abre U2 en el tercer hito. Los identificadores se interpretan dentro de cada corrida.
- Pulsa **Aceptar** o **Adaptar** para cambiar la elección. **¿Y si…?** muestra efectos y lecciones en paralelo. En un lote se conserva la secuencia de decisiones posteriores. En diálogos se muestra una hoja de cada familia. Consulta la lista de opciones si las familias difieren. **Mejor continuación de cada rama** permite cambiar las decisiones posteriores para maximizar el equilibrio. En el lote se resuelve por programación dinámica sobre el hito y el ajuste reciente. En el diálogo se contrastan las hojas explícitas de la familia.
- **Esta ruta** muestra los intercambios de su ascendencia. **Todas las líneas** lista los intercambios comunes una sola vez. Filtra preguntas, decisiones, restricciones o aprendizajes. **Exportar ruta** guarda Markdown.
- En **Dar feedback**, la plataforma inicia un nuevo diálogo al pulsar Continuar. El HTML sin servidor descarga la nota TOML para continuar con Codex. El comentario se usa localmente, sin reescribir el perfil. Conservar la carpeta original para resolver el enlace.

### Cámara y tiempo

Al abrir el HTML sin parámetros se ve el árbol en 3D. Combina **Línea sagrada** o **Árbol de Yggdrasil** con cualquiera de los tres modos.

- En **2D** el recorrido completo se representa en un plano.
- En **3D** arrastra para girar, utiliza la rueda o dos dedos para acercarte y Mayús con arrastre para desplazar la cámara. En móvil también puedes moverla con dos dedos. Doble clic en el fondo o **F** activa el seguimiento. **G** inicia o detiene el giro y **R** restablece la cámara. Las teclas W, A, S y D giran la vista mientras el puntero o el foco están en el mapa.
- En **4D** mueve el control temporal, retrocede o pulsa **Ir al inicio** y reproduce. Solo aparecen ramas nacidas hasta la fecha actual. El equilibrio mostrado corresponde a ese hito. La comparación, la bitácora completa y el informe permiten consultar desenlaces posteriores.
- La geometría utiliza una cámara en perspectiva y WebGL 2. Si el navegador no suministra WebGL se proyectan los mismos puntos con CPU. El tamaño aparente o la distancia entre puntos no son medidas de similitud o de duración.
- El fragmento `#u=2&h=3&vista=arbol&modo=4d` conserva el universo, el hito, la forma y la dimensión. Usa `vista=linea` para el recorrido horizontal. Los enlaces antiguos que solo especifican la forma mantienen la vista plana.

### Informe

Abre el botón **Reporte** o `reporte.html` en la carpeta de la corrida. El informe muestra totales, crecimiento por fecha, comparación por criterio y decisiones ante cada bloqueo. Incluye las preguntas y decisiones de las fechas que transcurrieron sin bifurcaciones. Selecciona un hito, un universo ganador o **Ver en el mapa**. Desde el informe integrado se mantiene la rama actual si contiene ese intercambio. El informe independiente abre el árbol en 4D en la fecha elegida, sobre la ruta más equilibrada si contiene la pregunta o sobre la primera ruta que la incluye. Conserva `arbol.html` en la misma carpeta para usar estos accesos. Para guardar el informe en PDF, pulsa **Imprimir o guardar PDF**. En el informe integrado, desde **Explorar universos**, filtra por todos los finales, por la decisión actual o por la decisión opuesta. Elige un identificador para ir al mapa correspondiente. `reporte.md` conserva la narrativa y `hitos.parquet` contiene la tabla por fecha en Zstandard, incluidas las poblaciones antes y después de cada decisión. `universos.parquet` conserva el conjunto de resultados por universo.

El tiempo registrado parte del inicio del cálculo y llega hasta la escritura del grafo. Incluye las llamadas locales a modelos cuando corresponden. Las fechas narrativas, el tiempo de reproducción y el guardado posterior de HTML o PDF están fuera de esa medida. La consola informa por separado la duración de cálculo y el tiempo total de ejecución hasta terminar el HTML. Los días heredados se muestran aparte del horizonte de la continuación.

## Formatos y límites

Cada nota contiene el nombre de la carpeta de origen, un universo empezando por 1, el número de hito en esa ruta empezando por 1 y texto de hasta 1000 caracteres. Sustituye el ejemplo por el identificador y la corrección reales.

```toml
corrida = "20261220-142441-197352"
universo = 14023104
hito = 10
nota = "Quiero que separemos las preferencias temporales de las duraderas."
```

El calendario de la continuación parte de la fecha elegida y acumula los días previos. Una corrección en una hoja condicional conserva su carácter hipotético. Las decisiones no elegidas y las fechas posteriores no se heredan. La conversación usa los tres últimos intercambios y un resumen de hasta ocho lecciones anteriores. El contexto completo heredado sigue en `herencia.parquet`. No atribuyas a la conversación una memoria ilimitada.

En diálogo, `--limite` vale 31 por defecto, de 1 a 511 intercambios. Cada intercambio requiere normalmente dos llamadas a Qwen. El motor se detiene antes de un nivel incompleto y registra los hitos pendientes. `--semilla` controla el muestreo. El detector numérico estima minutos u horas con frecuencia expresada cerca de la cifra. Una cita quincenal se evalúa en la semana en que ocurre. Audita manualmente negaciones, intervalos, varias actividades, días laborables y sumas. Una respuesta de Qwen puede clasificar mal un bloqueo.

El caso TOML de lote incluye meta, inicio ISO, contexto opcional y uno a 128 bloques como estos, en orden creciente desde una fecha base. Un hito sin restricción lleva solo continuar. Un hito con restricción lleva aceptar y adaptar. Los valores son enteros de 0 a 10 en avance, ajuste y viabilidad. Especifica condicional cuando una opción dependa de algo pendiente. La aceptación de restricciones de tipo permiso, seguridad o legal se considera siempre condicional.

```toml
meta = "Aprender con poco tiempo disponible"
inicio = "2026-12-20"

[[hito]]
periodo = "Día 1"
titulo = "Primer caso"
pregunta = "¿Qué resultado necesitas?"
reaccion = "Quiero una corrección concreta."
continuar = {decision="Revisar una respuesta.", efecto="Se detecta un error.", aprendizaje="Pedir un ejemplo.", valores=[8,8,9]}

[[hito]]
periodo = "Mes 1"
titulo = "Tiempo limitado"
pregunta = "¿Aceptarías una entrevista larga?"
reaccion = "Solo dispongo de cinco minutos."
tipo = "tiempo"
restriccion = "La entrevista dura veinte minutos."
aceptar = {decision="Suponer que se amplía la agenda.", efecto="Se revisan más ejemplos.", aprendizaje="Verificar el tiempo real.", valores=[9,6,3], condicional=true}
adaptar = {decision="Revisar un ejemplo en cinco minutos.", efecto="Cabe en la agenda.", aprendizaje="Priorizar un error.", valores=[7,9,10]}
```

Con el caso incluido, `--hasta "Año 3"` genera 1.024 rutas, `--hasta "Año 20"` genera 1.048.576 y el horizonte completo alcanza 16.777.216 en 30 años. Máximo de 24 restricciones binarias por lote. El límite controla el crecimiento exponencial. Si hay más restricciones, divide el análisis en fases y conserva la procedencia. `--lote` regula el bloque de memoria, 65.536 filas por defecto. El tiempo de cálculo depende del equipo. Los ejemplos no predicen preferencias reales.

## Datos, puntuaciones y pruebas

- `estado.toml` conserva el modo y las dimensiones. El campo viables cuenta rutas sin condiciones pendientes detectadas. Revisa los supuestos antes de utilizar una recomendación.
- `grafo.parquet` contiene una fila por opción de un evento. En diálogo, siguiente apunta al próximo evento y primero/ultimo delimitan sus hojas. En lote cada evento es una plantilla compartida y cada bit de universo menos uno codifica una decisión cronológica, desde el más significativo. Cero acepta, uno adapta. Los hitos sin restricción no consumen bits.
- `universos.parquet` contiene una fila por recorrido final. Ambos Parquet usan Zstandard. En lote `tensor.npy` representa hito × opción × 3 criterios, con NaN para opciones ausentes. En diálogo representa universo × hito × 4 criterios. Los vectores de Nomic se conservan en el grafo del diálogo.
- Se promedian avance, ajuste y viabilidad escalados a 100. En diálogo se añade similitud semántica media con el objetivo, redondeada a porcentajes por hito. En lote el cuarto criterio es ajuste reciente. Parte del primer ajuste y se actualiza al entero más próximo con 75 % del valor anterior y 25 % del nuevo. Las ponderaciones respectivas son 35/30/25/10 para equilibrio, 20/55/15/10 para afinidad y 20/15/55/10 para viabilidad. Se muestra un decimal. En empate gana el menor identificador. Puntuaciones de modos distintos no son directamente comparables.

Desde la raíz de la skill ejecuta `python -m unittest discover -s tests`. Para verificar una corrida v2 con Chromium y Playwright usa `python tests/verificar_visor.py RUTA_DE_CORRIDA`. Con el ejemplo de 30 años ya generado y Ollama activo, `python tests/probar_plataforma.py` comprueba la continuación y el editor en una carpeta temporal. `python scripts/vista.py RUTA_DE_CORRIDA` regenera el HTML de una corrida v2 desde sus datos. Los archivos v1 carecen de intercambios por fecha y conservan su visor original.

Para probar cámara, tacto, fechas, ramas e informe ejecuta `python tests/verificar_espacio.py RUTA_DE_CORRIDA`. Se puede añadir `--browser msedge` para Edge o `--browser chromium --cpu` para probar la proyección sin WebGL. Las pruebas requieren Playwright y los navegadores correspondientes.
