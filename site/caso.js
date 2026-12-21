"use strict";

// Keep arithmetic in hundredths of a currency unit.
function scenarios(base, questions) {
  if (questions.length > 6) throw new RangeError("Maximum 6 questions");
  let rows = [{ total: base, answers: [] }];
  for (const q of questions) {
    rows = rows.flatMap(row => [true, false].map(yes => ({
      total: row.total + (yes ? q.yes : q.no),
      answers: [...row.answers, yes]
    })));
  }
  return rows.sort((a, b) => a.total - b.total);
}

function startCase() {
  const byId = id => document.getElementById(id);
  const en = new URLSearchParams(location.search).get("lang") === "en";
  const tr = (es, english) => en ? english : es;
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const form = byId("inputs"), box = byId("questions"), output = byId("options");
  const yes = tr("Sí", "Yes"), no = "No";
  const field = (label, value, numeric=false) => {
    const wrap = el("label"), input = el("input");
    Object.assign(input, numeric ? { type: "number", min: 0, max: 1e12, step: "0.01" } : { maxLength: 105 });
    input.required = true;
    input.value = value;
    wrap.append(el("span", label), input);
    return wrap;
  };
  let markdown = "";
  function update() {
    const groups = [...box.children];
    groups.forEach((group, i) => {
      group.querySelector(".kicker").textContent = tr("Pregunta ", "Question ") + (i + 1);
      const btn = group.querySelector(".remove");
      btn.disabled = groups.length === 1;
      btn.setAttribute("aria-label", tr("Quitar pregunta ", "Remove question ") + (i + 1));
    });
    byId("plus").disabled = groups.length >= 6;
    output.replaceChildren();
    byId("range").textContent = "";
    byId("view").textContent = byId("title").value.trim();
    form.querySelectorAll('input:not([type="number"])').forEach(input => {
      input.setCustomValidity(input.value.trim() ? "" : tr("Escribe un texto.", "Enter some text."));
    });
    markdown = "";
    byId("save").disabled = !form.checkValidity();
    if (byId("save").disabled) {
      byId("counter").textContent = tr("Completa los campos para comparar", "Complete all fields to compare");
      return;
    }
    const cents = input => Math.round(input.valueAsNumber * 100);
    const base = cents(byId("base"));
    const qs = groups.map(group => {
      const [input, a, b] = group.querySelectorAll("input");
      return { text: input.value.trim(), yes: cents(a), no: cents(b) };
    });
    const rows = scenarios(base, qs);
    const money = v => byId("unit").value + " " + (v / 100).toLocaleString(en ? "en-US" : "es-CO", {maximumFractionDigits: 2});
    byId("counter").textContent = rows.length + tr(" escenarios", " scenarios");
    byId("range").textContent = tr("Diferencia entre extremos · ", "Range width · ") + money(rows.at(-1).total - rows[0].total);
    const escapeMD = s => s.replace(/[^\p{L}\p{N}\s¿¡.,:;?!·→-]/gu, ch => "\\" + ch);
    const lines = ["# " + escapeMD(byId("view").textContent), "", tr("Costo fijo", "Fixed cost") + " · " + money(base), ""];
    rows.forEach((row, i) => {
      const detail = el("details"), header = el("summary");
      const label = row.answers.map(v => v ? yes : no).join(" · ");
      header.append(el("span", label), el("strong", money(row.total)));
      detail.append(header);
      if (i === 0) detail.open = true;
      lines.push("## " + label + " — " + money(row.total), "");
      row.answers.forEach((v, j) => {
        const q = qs[j];
        const desc = q.text + " → " + (v ? yes : no) + " · " + money(v ? q.yes : q.no);
        detail.append(el("p", desc));
        lines.push("- " + escapeMD(desc));
      });
      lines.push("");
      output.append(detail);
    });
    markdown = lines.join("\n");
  }
  function add(text="", a=0, b=0) {
    if (box.childElementCount >= 6) return;
    const group = el("fieldset"), head = el("div", null, "actions");
    const remove = el("button", tr("Quitar", "Remove"), "remove");
    remove.type = "button";
    remove.onclick = () => { group.remove(); update(); byId("plus").focus(); };
    head.append(el("p", "", "kicker"), remove);
    const pair = el("div", null, "pair");
    pair.append(field(tr("Si es sí", "If yes"), a, true), field(tr("Si es no", "If no"), b, true));
    group.append(head, field(tr("Dato pendiente", "Open question"), text), pair);
    box.append(group);
    return group;
  }
  if (en) {
    document.documentElement.lang = "en";
    document.title = "Yggdrasil · My decision";
    document.querySelectorAll("[data-en]").forEach(n => n.textContent = n.dataset.en);
    byId("lang").textContent = "Español";
    byId("lang").lang = "es";
    byId("home").href = byId("back").href = "index.html?lang=en";
  }
  byId("lang").onclick = () => {
    const url = new URL(location.href);
    url.searchParams.set("lang", en ? "es" : "en");
    if (!changed || confirm(tr("Cambiar de idioma reinicia el ejemplo. ¿Continuar?", "Changing language resets this example. Continue?"))) location.href = url.href;
  };
  let changed = false;
  const example = new URLSearchParams(location.search).get("ejemplo");
  const cases = new Map([
    ["taller", [tr("Taller de dos horas", "Two-hour workshop"), 180000, [
      [tr("¿Nos prestan el salón?", "Can we use the room for free?"), 0, 120000],
      [tr("¿Hay que alquilar proyector?", "Do we need to rent a projector?"), 60000, 0]
    ]]],
    ["compra", [tr("Compra de mobiliario", "Office furniture order"), 850000, [
      [tr("¿El precio incluye el envío?", "Is shipping included?"), 0, 90000],
      [tr("¿Necesitamos contratar el montaje?", "Do we need to pay for assembly?"), 125000, 0],
      [tr("¿Hay que comprar accesorios?", "Are additional parts required?"), 40000, 0]
    ]]],
    ["piloto", [tr("Lanzamiento de un piloto", "Pilot launch"), 1200000, [
      [tr("¿El equipo puede encargarse del diseño?", "Can the team handle design in-house?"), 0, 450000],
      [tr("¿Hay que alquilar equipos?", "Do we need to rent equipment?"), 300000, 0],
      [tr("¿Tenemos créditos de alojamiento web?", "Do we have web hosting credits?"), 0, 180000]
    ]]]
  ]);
  const [title, base, questions] = cases.get(example) || cases.get("taller");
  byId("title").value = title;
  byId("base").value = base;
  for (const q of questions) add(...q);
  form.addEventListener("input", () => { changed = true; update(); });
  box.addEventListener("click", e => { if (e.target.classList.contains("remove")) changed = true; });
  byId("plus").onclick = () => { changed = true; const g = add(); update(); g?.querySelector("input").focus(); };
  form.onsubmit = event => { event.preventDefault(); update(); byId("results").focus(); };
  byId("save").onclick = () => {
    if (!markdown) return;
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([markdown], {type: "text/markdown;charset=utf-8"}));
    link.download = "yggdrasil.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  };
  update();
}

if (typeof document !== "undefined") startCase();
if (typeof module !== "undefined") module.exports = { scenarios };
