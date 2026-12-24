// Day / dark mode for every page of the site.
// - Starts in the device's setting (light or dark) until the reader clicks the switch in the top bar;
//   the choice is then kept in localStorage and holds across all pages. Clicking back to the device's setting forgets it.
// - The mode sits on <html data-theme="light|dark">; style.css swaps the palette for [data-theme="dark"].
// - Charts: their colours are written into each Vega-Lite spec, so pages draw them through themedEmbed() below,
//   which swaps the light palette for a dark one when dark mode is on, and redraws them when the mode changes.
//
// Load in <head> (not deferred), so the mode is set before the page is drawn and there is no white flash.

(() => {
    const root = document.documentElement;
    const devicePrefersDark = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = () => { try { return localStorage.getItem("theme"); } catch (e) { return null; } };
    const deviceMode = () => (devicePrefersDark.matches ? "dark" : "light");
    const currentMode = () => root.dataset.theme;

    function apply(mode) {
        root.dataset.theme = mode;
        for (const button of document.querySelectorAll(".theme-toggle")) {
            const next = mode === "dark" ? "light" : "dark";
            button.setAttribute("aria-label", `Switch to ${next} mode`);
            button.title = `Switch to ${next} mode`;
        }
    }

    const saved = stored();
    apply(saved === "light" || saved === "dark" ? saved : deviceMode());

    function flip() {
        const next = currentMode() === "dark" ? "light" : "dark";
        try {
            if (next === deviceMode()) localStorage.removeItem("theme");
            else localStorage.setItem("theme", next);
        } catch (e) {}
        apply(next);
        document.dispatchEvent(new CustomEvent("themechange"));
    }

    // The device's setting changes (e.g. macOS switches to dark at sunset): follow it unless the reader chose a mode
    devicePrefersDark.addEventListener("change", () => {
        if (!stored()) {
            apply(deviceMode());
            document.dispatchEvent(new CustomEvent("themechange"));
        }
    });

    document.addEventListener("DOMContentLoaded", () => {
        for (const button of document.querySelectorAll(".theme-toggle")) button.addEventListener("click", flip);
        apply(currentMode());   // labels on the buttons, now that they exist
    });

    // ---------- Charts ----------
    // Light palette colour -> dark palette colour. Colours not listed (the chart colours: Rhine blue, amber, red,
    // plum and the goods tints) stay as they are; they read well on the dark background.
    const DARK = {
        "#fdf9f6": "#1a1714",                                       // page background
        "#2a2520": "#ece6df", "#000000": "#ece6df", "#000": "#ece6df", "black": "#ece6df",   // text, dark lines
        "#333333": "#ece6df", "#333": "#ece6df", "#222222": "#ece6df", "#1d1d1b": "#ece6df", "#122b39": "#ece6df",
        "#6b6259": "#b3a99e", "#555555": "#b3a99e", "#666666": "#b3a99e", "#666": "#b3a99e", "#888": "#b3a99e", "#888888": "#b3a99e",   // muted text
        "#ece5dc": "#3a332d", "#eeeeee": "#3a332d", "#eee": "#3a332d", "#ddd": "#3a332d", "#dddddd": "#3a332d",   // gridlines
        "#f1ebe4": "#2b2621", "#e6ded4": "#2e2823", "#f4eee8": "#2b2621",   // land, heatmap midpoint
        "#d9d0c5": "#4a423b", "#d6d0c8": "#4a423b", "#d8d1c8": "#433b35",
        "#b5ab9f": "#6f665d", "#c9bfb3": "#6f665d", "#cfc8c0": "#5a524a",   // axis lines, grey marks
    };
    const WHITE = new Set(["#ffffff", "#fff", "white"]);
    const WHITE_KEYS = new Set(["background", "stroke", "fillColor", "strokeColor"]);   // white as backdrop or outline, not white text

    function darken(node, key) {
        if (Array.isArray(node)) return node.map(v => darken(v, key));
        if (node && typeof node === "object") {
            const out = {};
            for (const [k, v] of Object.entries(node)) {
                // keep the channel name while descending into {value: ...} / {signal: ...} objects
                out[k] = k === "data" ? v : darken(v, ["value", "update", "enter", "encode"].includes(k) ? key : k);
            }
            return out;
        }
        if (typeof node === "string") {
            const c = node.toLowerCase();
            if (DARK[c]) return DARK[c];
            if (WHITE.has(c) && WHITE_KEYS.has(key)) return DARK["#fdf9f6"];
        }
        return node;
    }

    // Defaults for charts that do not set a colour themselves (e.g. CC1, from another chart library)
    const darkConfig = {
        background: "#1a1714",
        title: { color: "#ece6df", subtitleColor: "#b3a99e" },
        axis: { labelColor: "#b3a99e", titleColor: "#b3a99e", domainColor: "#6f665d", tickColor: "#6f665d", gridColor: "#3a332d" },
        legend: { labelColor: "#ece6df", titleColor: "#ece6df" },
        view: { stroke: null },
    };

    const drawn = new Map();   // figure id -> { args, view }

    // vegaEmbed with the current mode. keepLight: charts that must stay as they are (e.g. CC4's replication in its white frame).
    async function themedEmbed(id, spec, options = {}, keepLight = false) {
        drawn.set(id, { args: [id, spec, options, keepLight], view: drawn.get(id)?.view });
        const opts = { ...options };
        if (currentMode() === "dark" && !keepLight) {
            const ownPatch = opts.patch;
            opts.patch = vgSpec => darken(ownPatch ? ownPatch(vgSpec) : vgSpec, null);
            opts.config = { ...darkConfig, ...(opts.config || {}) };
            opts.tooltip = { theme: "dark" };
        }
        const old = drawn.get(id).view;
        if (old) old.finalize();                                   // stop the old chart (and its listeners)
        if (opts.bind) {                                           // controls are rebuilt below the new chart
            const box = typeof opts.bind === "string" ? document.querySelector(opts.bind) : opts.bind;
            if (box) box.innerHTML = "";
        }
        const result = await vegaEmbed(id, spec, opts);
        drawn.get(id).view = result.view;
        return result;
    }

    document.addEventListener("themechange", () => {
        for (const { args } of drawn.values()) themedEmbed(...args);
    });

    window.themedEmbed = themedEmbed;
})();
