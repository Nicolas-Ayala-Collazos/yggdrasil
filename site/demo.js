"use strict";
const $ = id => document.getElementById(id);
const english = new URL(location.href).searchParams.get("lang") === "en";
if (english) {
  document.documentElement.lang = "en";
  document.title = "Yggdrasil · Decision simulator";
  document.querySelectorAll("[data-en]").forEach(el => { el.textContent = el.dataset.en; });
  $("builder").href = "caso.html?lang=en";
  document.querySelectorAll(".usegrid a[href^='caso.html']").forEach(a=>a.href += "&lang=en");
  document.querySelector(".itinerary").setAttribute("aria-label", "Itinerary");
  $("lang").textContent = "Español";
  $("lang").lang = "es";
  $("guide").href = "https://github.com/Nicolas-Ayala-Collazos/yggdrasil/blob/main/README.en.md";
  $("tree").setAttribute("aria-label", "Open the 3D scenario tree");
}
$("lang").onclick = () => {
  const url = new URL(location.href);
  if (english) url.searchParams.delete("lang");
  else url.searchParams.set("lang", "en");
  location.href = url.href;
};

const rows = {
  yes: [49485, 8090, 1404, 2965600],
  no: [49997, 8000, 432, 2657600]
};
const labels = english ? {yes: "Diving together", no: "Free morning on land"}
                       : {yes: "Bautismo juntos", no: "Mañana libre en tierra"};
const format = n => n.toLocaleString(english ? "en-US" : "es-CO");
function show(key) {
  const [world, plan, count, total] = rows[key];
  for (const b of document.querySelectorAll("[data-key]")) {
    b.setAttribute("aria-pressed", String(b.dataset.key === key));
  }
  $("plan").textContent = labels[key] + " · P" + plan;
  $("value").textContent = "$" + format(total);
  $("count").textContent = format(count) + (english ? " compatible plans" : " planes compatibles") + " · U" + world;
  $("detail").href = "viaje.html#ejemplo=" + (key === "yes" ? "si" : "no");
  $("saturday").textContent = labels[key];
  $("saturday").parentNode.dataset.choice = key;
  $("tree").href = $("map").href = "arbol.html#u=" + world + "&h=20&vista=arbol&modo=3d";
}
for (const b of document.querySelectorAll("[data-key]")) b.onclick = () => show(b.dataset.key);
show("yes");
