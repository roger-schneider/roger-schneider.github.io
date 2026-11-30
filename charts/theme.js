// "Heatwave" colour theme for the project charts (light and dark mode).
// The chart specs in charts/*.json are written with the LIGHT colours below.
// In dark mode, themedSpec() swaps every light colour for its dark partner,
// and vegaConfig() sets the background, text, axis and grid colours.
// Colours were checked for colour-blind separation and contrast against both backgrounds.

const HEATWAVE = {
  //            light        dark
  rhine:     ["#0276cb", "#459dff"],   // Rhine blue: the river, water levels, the hero series
  amber:     ["#ce8308", "#c98f09"],   // ochre / amber
  vermilion: ["#d2371a", "#a84901"],   // vermilion / burnt orange
  crimson:   ["#9d034d", "#d71c6b"],   // crimson / raspberry
  // Chart "chrome" (surfaces, text, lines). Match the CSS variables in style.css.
  bg:        ["#fdf9f6", "#101214"],
  land:      ["#f1ebe4", "#1c1f22"],   // country fill on the map
  text:      ["#2a2520", "#ece6dc"],
  muted:     ["#6b6259", "#a59d92"],
  axis:      ["#b5ab9f", "#4a4f55"],   // axis lines and ticks
  grid:      ["#ece5dc", "#24282c"],
  context:   ["#d8d1c8", "#3a3e43"],   // grey "other years" lines
  nodata1:   ["#a8a29a", "#6b6560"],   // map: no low-water mark set
  nodata2:   ["#d6d0c8", "#3d3833"],   // map: no current reading
};

// Light or dark mode: the visitor's choice from the toggle button (saved in their browser),
// otherwise their system setting.
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function savedMode() {
  try { return localStorage.getItem("theme"); } catch (e) { return null; }   // storage can be blocked
}

function currentMode() {
  return savedMode() || (darkQuery.matches ? "dark" : "light");
}

// <html data-theme="dark"> switches the CSS colours (see style.css)
function applyMode() {
  document.documentElement.dataset.theme = currentMode();
}

function toggleMode() {
  const next = currentMode() === "dark" ? "light" : "dark";
  try { localStorage.setItem("theme", next); } catch (e) {}
  applyMode();
}

applyMode();   // theme.js loads in <head>, so the page never flashes in the wrong mode

// Vega-Lite config: everything that is not set inside a spec.
function vegaConfig(mode) {
  const i = mode === "dark" ? 1 : 0;
  const c = (name) => HEATWAVE[name][i];
  return {
    background: c("bg"),
    view: { stroke: null },
    title: { color: c("text"), subtitleColor: c("muted") },
    axis: {
      labelColor: c("muted"), titleColor: c("muted"),
      domainColor: c("axis"), tickColor: c("axis"), gridColor: c("grid"),
    },
    legend: { labelColor: c("muted"), titleColor: c("muted") },
    text: { color: c("text") },
    range: { category: [c("rhine"), c("amber"), c("vermilion"), c("crimson")] },
  };
}

// Swap the light colours written in a spec for the dark ones (no change in light mode).
function themedSpec(spec, mode) {
  if (mode !== "dark") return spec;
  let text = JSON.stringify(spec);
  for (const [light, dark] of Object.values(HEATWAVE)) {
    text = text.replace(new RegExp(light, "gi"), dark);
  }
  return JSON.parse(text);
}
