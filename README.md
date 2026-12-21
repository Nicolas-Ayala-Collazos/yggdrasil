# Yggdrasil

Skill de Codex para ensayar decisiones a lo largo de días, meses o años. Cuando aparece una restricción, el agente compara qué pasaría al **aceptar** la propuesta bajo ciertas condiciones o **adaptarla**. El árbol 3D permite recorrer las alternativas. En 4D, el tiempo simulado determina qué ramas han nacido.

![Árbol de la demostración de veinte años con un millón de rutas agrupadas](docs/mapa.png)

## Probar en Windows

Requiere Git, Python 3.11 o posterior y acceso a este repositorio. La demostración funciona sin Ollama. Estos comandos de PowerShell instalan la skill en una carpeta nueva de Codex. Si ya tienes una instalación, conserva tu copia y compara sus cambios antes de actualizarla.

```powershell
$destino = Join-Path $HOME ".codex\skills\yggdrasil"
git clone https://github.com/Nicolas-Ayala-Collazos/yggdrasil.git $destino
Set-Location -LiteralPath $destino
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\Abrir Yggdrasil.cmd
```

También puedes iniciar el servidor desde un entorno de Python con las dependencias instaladas mediante `python scripts/plataforma.py`. Escucha en 127.0.0.1 y se cierra tras 30 minutos sin solicitudes o con Ctrl+C. Si no encuentra simulaciones previas, crea un ejemplo ficticio de 20 años.

1. Elige **4D**, pulsa **Ir al inicio** y reproduce la línea de tiempo.
2. Arrastra para girar y usa la rueda para acercarte. Selecciona un hito y pulsa **¿Y si aceptamos?** para contrastar decisiones.
3. Abre **Reporte** para ver el calendario, los bloqueos, las rutas condicionales y el tiempo de cálculo. Puedes guardar el informe en PDF desde el navegador.
4. Usa **Dar feedback** para continuar una rama con una corrección real. Desde un HTML autónomo se descarga una nota TOML.

En una sesión nueva de Codex puedes pedirle lo siguiente.

> Usa $yggdrasil para comparar planes de contenido a un año. Detecta restricciones concretas, distingue los datos observados de los supuestos y entrega el mapa con su informe.

## Elegir un motor

| Modo | Para qué sirve | Requisitos |
| --- | --- | --- |
| Lote | Puntuar combinaciones de decisiones predefinidas en un calendario compartido | NumPy y PyArrow |
| Diálogo | Simular respuestas y evaluaciones que dependen del historial de cada rama | También Ollama local, Qwen 2.5 7B y Nomic Embed Text |

Los comandos siguientes suponen que tienes activo el entorno con las dependencias. En PowerShell puedes sustituir `python` por `.\.venv\Scripts\python.exe`.

### Lote de ejemplo

```powershell
python scripts/escala.py references/asistente.toml --hasta "Año 3"
```

El ejemplo corto produce 1.024 rutas. El caso completo alcanza 16.777.216 combinaciones con 24 restricciones binarias. Las rutas comparten las preguntas y los supuestos del caso. El visor agrupa familias para evitar dibujar millones de puntos. Consulta [el ejemplo TOML](references/asistente.toml) para crear tu propio caso.

### Diálogo con modelos locales

Con Ollama en ejecución, prepara los modelos y lanza una entrevista breve.

```powershell
ollama pull qwen2.5:7b
ollama pull nomic-embed-text
python scripts/simular.py "Mejorar la claridad del asistente" "Entrevista diaria de 15 minutos" --minutos 5 --periodos "Día 1" "Mes 1" "Año 1"
```

Aquí el límite de cinco minutos semanales es un supuesto explícito del ejemplo. Qwen interpreta los dos papeles en llamadas separadas. Sus respuestas y puntuaciones son hipótesis. Revisa fuentes, restricciones y permisos antes de usar los resultados. Una rama simulada nunca autoriza acciones reales.

## Archivos y privacidad

Las simulaciones se guardan en `~/Documents/Yggdrasil/<corrida>/`. Abre `arbol.html` para explorar una corrida sin servidor. El directorio incluye informes HTML y Markdown, estado TOML y tablas Parquet con compresión Zstandard. El tiempo de cálculo excluye la generación del visor y del informe.

El modo de diálogo puede leer `~/Documents/Yggdrasil/perfil.md`. Los mapas y los informes pueden incluir texto de las conversaciones. Revisa su contenido antes de compartirlos. Mantén perfiles y resultados fuera del repositorio.

## Desarrollo

```powershell
python -m unittest discover -s tests
```

Las pruebas unitarias usan datos temporales y funcionan sin red ni modelos. Las pruebas opcionales de navegador requieren Playwright y el navegador correspondiente. La [guía de operación](references/operacion.md) explica cómo verificar el visor, reanudar una rama y entender las ponderaciones. [SKILL.md](SKILL.md) contiene las instrucciones del agente.
