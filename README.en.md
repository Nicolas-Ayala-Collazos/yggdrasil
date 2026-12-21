# Yggdrasil

[Install via Skills.sh](https://skills.sh/nicolas-ayala-collazos/yggdrasil/yggdrasil) · [Hugging Face Spaces](https://huggingface.co/spaces/N1c0l4s/yggdrasil)

**Explore what changes when an assumption fails.** Yggdrasil is a local Python package and a Codex skill for comparing plans under uncertainty. It saves decisions, recommendations and scenarios as Zstandard-compressed Parquet tables. An optional Rust executable speeds up scenario evaluation.

[**Try the demo**](https://nicolas-ayala-collazos.github.io/yggdrasil/?lang=en) · [Create a case](https://nicolas-ayala-collazos.github.io/yggdrasil/caso.html?lang=en) · [18-second video in Spanish](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/Yggdrasil-San-Andres-voz.mp4) · [Latest release](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/latest) · [Español](README.md)

[![A gold path highlights an unanswered question in the San Andrés scenario tree.](docs/san-andres.png)](https://nicolas-ayala-collazos.github.io/yggdrasil/arbol.html#u=49485&h=20&vista=arbol&modo=3d)

## Four days away, two thousand years of questions

Two adults are planning four days in San Andrés. What happens if the diving class is full? The trip stays fixed while the virtual clock orders follow-up questions. [Question 20](https://nicolas-ayala-collazos.github.io/yggdrasil/consultas.html#u=49485&h=20) lets you change just one condition.

| Diving class | Compatible plans | Balanced recommendation | Total for two |
| --- | ---: | --- | ---: |
| Available | 1,404 | P8090 · Dive together | COP 2,965,600 |
| Full | 432 | P8000 · Free morning | COP 2,657,600 |

Each place adds COP 154,000 including a 10% contingency. Flights are excluded. All prices are illustrative and the second diving school is unavailable in both scenarios. The interface and teaching case are in Spanish.

The [fixture](examples/san-andres.toml) contains 50 authored questions, 17 binary unknowns and eight groups of options. It produces 68,364 calculated follow-ups, 131,072 possible worlds and 11,664 distinct plans. A plan may fit multiple worlds. In 8,192 worlds none of the four accommodations is available.

## Run locally

Use Python 3.11 or newer in an active virtual environment. The wheel brings in NumPy and PyArrow. The demo works offline after installation.

```bash
python -m pip install https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil_codex-0.1.0-py3-none-any.whl
yggdrasil demo --salida results --abrir
```

From a clone, use `python -m pip install .`. Replace `RUN` with the directory printed by the demo, or unpack the [sample Parquet files](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-parquet-0.1.0.zip).

```bash
yggdrasil datos RUN --universo 49485
yggdrasil datos RUN --tabla recomendaciones --donde hito=20 --columnas supuesto recomendacion
yggdrasil datos RUN --tabla planes --donde plan=8090 --exportar plan.parquet
```

To install the skill in one project, run these commands from the project root with Node.js and a Python 3.11+ environment. Review the source before confirming the installation, then start a new Codex session in that project and invoke `$yggdrasil`.

```bash
npx skills add Nicolas-Ayala-Collazos/yggdrasil --skill yggdrasil -a codex --copy
python -m pip install -r .agents/skills/yggdrasil/requirements.txt
```

[Download the experimental desktop plugin](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-plugin-0.1.0.zip) for local testing in clients that support Agent Plugins. It requires Python 3.11+, NumPy and PyArrow. To reproduce the archive, install the project dependencies and run `python tools/empacar_plugin.py`. This is a GitHub release asset. It has not been approved for the official directory.

For a personal installation, extract the [skill ZIP](https://github.com/Nicolas-Ayala-Collazos/yggdrasil/releases/download/v0.1.0/yggdrasil-skill-0.1.0.zip) into `~/.codex/skills/`. Install the included `requirements.txt` in the Python environment used by Codex. Start a new session and invoke `$yggdrasil`. You can also run a case directly with `yggdrasil consultas examples/san-andres.toml`.

## Optional Rust backend

```bash
cargo build --manifest-path native/Cargo.toml --release --locked --offline
python scripts/consultas.py examples/san-andres.toml --motor rust
python tools/comparar_motores.py --repeticiones 3
```

For an installed wheel, set `YGGDRASIL_RUST` to the absolute path of the trusted native executable. With no setting, the default engine is Python. Rust receives only numeric fields over standard input. Python handles the case, the seven Parquet tables, and the HTML views. The comparison script checks every table before reporting timings.

Keep private inputs and generated reports outside the repository. Simulated answers do not authorize actions. See [contribution guidelines](CONTRIBUTING.md), [security](SECURITY.md), [release notes](CHANGELOG.md) and the [MIT license](LICENSE).
