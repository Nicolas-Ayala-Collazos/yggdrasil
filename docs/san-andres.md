# Cuatro días de viaje, dos milenios de preguntas

[Probar la demo](https://nicolas-ayala-collazos.github.io/yggdrasil/) · [Ver el caso completo](../examples/san-andres.toml) · [Descargar los datos](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-parquet-0.1.0.zip)

## 1. Mantén fijo el viaje

Dos adultos, tres noches y cuatro días en San Andrés. Los vuelos se dejan fuera del cálculo. Las opciones de alojamiento, los operadores y los importes se presentan como un ejemplo didáctico. El año 2000 inicia el reloj de preguntas. El año 4000 cierra la simulación. El viaje y los importes se conservan durante los 730.485 días virtuales.

![Cuaderno de consultas de San Andrés, presupuesto y pregunta sobre el bautismo](cuaderno.png)

## 2. Cambia solo una respuesta

[Abre el árbol en el hito 20](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=3d). La escuela de buceo todavía no ha confirmado el cupo. Pulsa **¿Y si no?**. Ambas ramas comparten las demás condiciones. En este punto el ejercicio supone que ninguna otra escuela está disponible.

![Recomendaciones condicionales para ambos resultados](ramas.png)

En la rama **Sí** el perfil de equilibrio propone el curso para dos. En **No**, la actividad cambia por una mañana libre. Hay 972 planes compatibles menos. Si vuelves al árbol en 4D, el reloj revela las bifurcaciones en el orden en que aparecieron las preguntas.

## 3. Revisa el coste

| Partida | Total para dos en COP |
| --- | ---: |
| Entrada a la isla, provisión | $340.000 |
| Alojamiento con desayuno | $936.000 |
| Comidas y agua | $600.000 |
| Transporte | $320.000 |
| Tren con paradas | $220.000 |
| Bautismo de buceo para dos | $280.000 |
| Subtotal | $2.696.000 |
| Margen del 10 % | $269.600 |
| **Total P8090** | **$2.965.600** |

![Desglose que muestra el visor para el plan P8090](presupuesto.png)

Con una plaza el total baja a $2.811.600. Sin buceo queda en $2.657.600. El comparador conserva las otras siete decisiones y permite cambiar las provisiones. El importe de una recomendación puede variar cuando se cambia de perfil o se confirma una nueva condición.

## 4. Comprueba los límites

- El reloj ordena 50 preguntas principales y 68.364 consultas derivadas de comparar opciones o desglosar un plan. No se consultó a un modelo 68.414 veces.
- Diecisiete respuestas binarias producen 2¹⁷ universos. Con las cuatro respuestas de alojamiento en negativo, quedan 2¹³ escenarios sin una cama disponible en el catálogo.
- Ocho grupos forman 103.680 combinaciones iniciales. Las reglas sobre comidas incluidas, traslados y salidas repetidas dejan 11.664 planes compatibles con el diseño del catálogo.
- El escenario U49485 parte de seis supuestos negativos y trata el resto como favorables. No hay una estimación de probabilidad asociada a ese punto de partida.
- El caso no valida requisitos médicos, horarios, tarifas ni autorizaciones. Antes de usar una actividad real, solicita las confirmaciones pertinentes.

## 5. Incorpora evidencia y conserva la primera corrida

```bash
python scripts/consultas.py examples/san-andres.toml --salida resultados
python scripts/consultas.py examples/san-andres.toml --respuestas examples/sin-buceo.toml --salida resultados
```

La segunda ejecución incorpora [una respuesta ficticia](../examples/sin-buceo.toml) y conserva 65.536 universos. La respuesta se aplica a todos los planes que dependen de la escuela principal. El directorio anterior queda intacto.

Para inspeccionar o exportar los resultados consulta la [guía de Parquet y Rust](motor.md). Para crear otras preguntas consulta [el formato de los casos](../references/consultas.md).
