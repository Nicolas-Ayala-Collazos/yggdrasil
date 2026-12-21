# Contribuir a Yggdrasil

Puedes escribir en español o en inglés. Un aporte útil puede ser un caso pequeño, una explicación más clara, una mejora de teclado o un error reproducible de cálculo.

## Primera contribución

1. Abre [una propuesta o informe de fallo](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/issues/new/choose). Cuenta qué esperabas, qué ocurrió y qué cambiarías.
2. Usa un ejemplo sintético. Quita nombres, reservas, documentos, datos médicos y rutas personales.
3. Trabaja en una rama de tu fork. Incluye una prueba del comportamiento nuevo y una captura si cambia el visor.
4. En el pull request indica qué cambia, cómo verificarlo y si afecta a resultados antiguos. No adjuntes simulaciones personales ni entornos virtuales.

Una buena primera tarea es adaptar el ejemplo de la [jornada de lectura](references/consultas.md) a otra actividad. Incluye una situación sin cupos y otra con cupos. Comprueba que la fecha de la actividad no cambia al avanzar el reloj.

## Entorno de desarrollo

Con Python 3.11 o posterior, desde un entorno virtual activo en la raíz del repositorio, ejecuta lo siguiente.

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python scripts/consultas.py examples/san-andres.toml --salida resultados
```

Los motores locales de conversación son opcionales. Las pruebas normales usan casos ficticios sin servicios externos. Si el motor Rust no está compilado se omite su prueba de equivalencia. Para probarlo, sigue la [guía del motor](docs/motor.md).

## Visor y capturas

Sustituye `RUTA` por la carpeta de simulación impresa por el comando anterior.

```bash
python -m pip install playwright
python -m playwright install chromium
python scripts/itinerario.py RUTA --foto examples/san-andres.jpg
python tests/verificar_consultas.py RUTA
python tests/verificar_espacio.py RUTA --browser chromium --cpu
python tools/capturas.py
```

El último comando regenera las capturas en `docs/` desde el ejemplo público en un directorio temporal. Las posiciones del árbol pueden variar con el navegador. Comprueba la legibilidad en teléfono y escritorio.

## Distribución

```bash
python -m pip install build
python -m build
python tools/distribuir.py
python tests/verificar_itinerario.py .site
python tests/verificar_guia.py .site/viaje.html
```

La distribución requiere `.site/` vacío o una ruta nueva mediante `--sitio RUTA`. Genera una demo estática en esa carpeta y añade los ZIP de la demo, la skill, el plugin, las tablas y `SHA256SUMS` a `dist/`. En Windows x64 añade `--windows` si has compilado el ejecutable en modo release. Para incluir la narración y el carrusel sin conexión, descarga los tres archivos multimedia de la versión correspondiente en una carpeta y añade `--media CARPETA`. Debe contener `Yggdrasil-0.3.0.mp4`, `Yggdrasil-0.3.0.vtt` y `Yggdrasil-0.3.0.pdf`. Sin esa opción quedan enlaces a la versión en GitHub. El script solo prepara archivos locales.

Para revisar el sitio en local puedes ejecutar `python -m http.server 8000 --bind 127.0.0.1 --directory .site` y abrir `http://127.0.0.1:8000/`. Detén el servidor con Ctrl+C. Revisa la licencia, los cambios y el contenido de cada archivo antes de distribuirlo.

## Qué revisar en una propuesta

- Cada restricción corresponde a un dato o permiso comprobable. Las alternativas tienen consecuencias diferentes.
- Los precios se guardan como enteros y las puntuaciones solo ordenan las opciones.
- Una nueva respuesta conserva la simulación anterior. Los resultados de Python y Rust deben coincidir.
- Los ejemplos publicados funcionan sin credenciales. Los datos que aporte un usuario se consideran entrada no confiable.
