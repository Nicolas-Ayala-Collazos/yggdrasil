# Yggdrasil

**Turn a conversation about an uncertain decision into plans you can compare.** Specify what stays fixed and what you still need to check. Yggdrasil shows which options survive each change, how much they cost and what to verify next.

[**Try the demo**](https://nicolas-ayala-collazos.github.io/yggdrasil/?lang=en) · [Build the itinerary in Spanish](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html) · [Narrated walkthrough](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/Yggdrasil-0.3.0.mp4) · [Visual guide](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/Yggdrasil-0.3.0.pdf) · [Latest release](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/latest) · [Español](README.md)

## Where to use it

- [Events](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?lang=en&ejemplo=taller) · What does the workshop cost if you have to rent a room and projector?
- [Purchasing](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?lang=en&ejemplo=compra) · Compare delivery, assembly and accessory costs.
- [Product launches](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?lang=en&ejemplo=piloto) · Estimate the effect of outside design work or equipment rental.

These editable examples use a bilingual calculator with up to six independent questions and 64 budgets. The full simulator supports dependencies, incompatible choices, conditional recommendations and Parquet exports. It runs locally as a Python package and a Codex skill, with an optional Rust engine.

## A four-day trip to San Andrés

Two people want to try scuba diving. They also want to keep their Sunday island tour. Open the [Spanish itinerary](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html), click the Sunday activity, choose **Fijar esta elección** and try a different Saturday. Your pinned decisions stay in place.

[![Day-by-day itinerary and cost breakdown for two people in San Andrés](docs/itinerario.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html)

| Change Saturday only | Total for two | Savings |
| --- | ---: | ---: |
| [Both dive](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=si) | COP 2,965,600 | — |
| [One dives](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=uno) | COP 2,811,600 | COP 154,000 |
| [Class is full](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ejemplo=no) | COP 2,657,600 | COP 308,000 |

All prices are illustrative. Totals include a 10% contingency and exclude flights. Both scenarios assume the second school is unavailable. Switching [question 20](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=20) from yes to no reduces compatible plans from 1,404 to 432.

[Compare four places to stay](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=hotel) or [open all nine meals](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=comidas). The first dive starts when breakfast ends at Hostal San Andrés Divers. The [checklist](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=pendientes) gives you a question to ask the host. No message is sent.

[![Restaurants, operators and prices for each day of the trip.](docs/restaurantes.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=comidas)

[Change Saturday dinner](https://nicolas-ayala-collazos.github.io/yggdrasil/viaje.html#ver=cena) from two rice dishes at La Regatta (COP 145,000) to two pastas at La Barcarola (COP 98,000). You have COP 47,000 more for other meals. The total stays the same because both dinners fit the COP 600,000 allowance. Venues are real. Dates and availability are simulated. Check [menus and prices](docs/san-andres.md#lugares) directly. Meal suggestions follow explicit rules and user choices.

Before pinning Sunday, the lowest-cost route is COP 2,415,600. The personalized route is COP 2,965,600. Maximizing the example's experience score gives COP 3,724,600. Choose a topic under **Conversación** and use **Cómo se elige** to inspect how 768-dimensional embeddings, experience points and prices affect the recommendation.

Two thousand virtual years order 50 written questions and 68,364 computed comparisons. The trip stays four days long. The [fixture](examples/san-andres.toml) has 17 binary unknowns, 131,072 possible worlds and 11,664 distinct plans. A single plan may fit many worlds. There is no usable accommodation in 8,192 of them.

[4D tree](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=4d) · [Hugging Face](https://huggingface.co/spaces/N1c0l4s/yggdrasil) · [Install via Skills.sh](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil)

## Run locally

Use Python 3.11 or newer in an active virtual environment. The wheel brings in NumPy and PyArrow. The demo includes precomputed embeddings and works offline after installation. For custom trip texts, use `yggdrasil itinerario RUN` with a local Ollama server and Nomic Embed Text.

```bash
python -m pip install "https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil_codex-0.3.0-py3-none-any.whl#sha256=903b652a23fba00863b3fa641bb73dd64d1ed9fc6b986446741737d21b9a8eaf"
yggdrasil demo --salida results --abrir
```

From a clone, use `python -m pip install .`. Replace `RUN` with the directory printed by the demo, or unpack the [sample Parquet files](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-parquet-0.3.0.zip).

```bash
yggdrasil datos RUN --universo 49485
yggdrasil datos RUN --tabla recomendaciones --donde hito=20 --columnas supuesto recomendacion
yggdrasil datos RUN --tabla planes --donde plan=8090 --exportar plan.parquet
```

[View the Skills.sh listing](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil) or [check the release files](SECURITY.md#verificar-una-descarga). The wheel command above includes the release file’s SHA-256 digest.

To install the skill in one project, run these commands from the project root with Node.js and a Python 3.11+ environment. Review the source before confirming the installation, then start a new Codex session in that project and invoke `$yggdrasil`.

```bash
npx skills add Nicolas-Ayala-Collazos/yggdrasil --skill yggdrasil -a codex --copy
python -m pip install -r .agents/skills/yggdrasil/requirements.txt
```

[Download the experimental desktop plugin](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-plugin-0.3.0.zip) for local testing in clients that support Agent Plugins. It requires Python 3.11+, NumPy and PyArrow. To reproduce the archive, install the project dependencies and run `python tools/empacar_plugin.py`. This is a GitHub release asset. It has not been approved for the official directory.

For a personal installation, extract the [skill ZIP](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.3.0/yggdrasil-skill-0.3.0.zip) into `~/.codex/skills/`. Install the included `requirements.txt` in the Python environment used by Codex. Start a new session and invoke `$yggdrasil`. You can also run a case directly with `yggdrasil consultas examples/san-andres.toml`.

## Optional Rust backend

```bash
cargo build --manifest-path native/Cargo.toml --release --locked --offline
python scripts/consultas.py examples/san-andres.toml --motor rust
python tools/comparar_motores.py --repeticiones 3
```

For an installed wheel, set `YGGDRASIL_RUST` to the absolute path of the trusted native executable. With no setting, the default engine is Python. Rust receives only numeric fields over standard input. Python handles the case, the eleven Parquet tables, and the HTML views. The comparison script checks every table before reporting timings.

Keep private inputs and generated reports outside the repository. Simulated answers do not authorize actions. See [contribution guidelines](CONTRIBUTING.md), [security](SECURITY.md), [release notes](CHANGELOG.md) and the [MIT license](LICENSE).

[San Andrés photograph · Mr.Jhosimar, CC BY-SA 3.0](examples/CREDITOS.md)
