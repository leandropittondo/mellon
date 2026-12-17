// A chart the Bot makes from numbers, as one page that stands on its own: it
// shows in the chat, and opens anywhere once it is saved.

export type Chart = {
  title: string;
  subtitle?: string;
  type: "bar" | "line";
  labels: string[];
  series: { name: string; values: (number | null)[] }[];
  /** Goes around every number, e.g. "R$ " or "%". */
  prefix?: string;
  suffix?: string;
};

const MAX_SERIES = 8;
const MAX_POINTS = 400;

/** Reads the chart a model asked for, or says what is wrong with it. */
export function readChart(input: unknown): Chart | string {
  const i = (input ?? {}) as Record<string, unknown>;
  const title = typeof i.title === "string" ? i.title.trim() : "";
  if (!title) return "Give a title.";
  if (i.type !== "bar" && i.type !== "line") return 'The type is "bar" or "line".';
  const labels = Array.isArray(i.labels) ? i.labels.map(String) : [];
  if (!labels.length || labels.length > MAX_POINTS) return `Give 1 to ${MAX_POINTS} labels.`;
  const series = Array.isArray(i.series) ? i.series : [];
  if (!series.length || series.length > MAX_SERIES) return `Give 1 to ${MAX_SERIES} series. Put the rest together as "Other".`;
  const out: Chart["series"] = [];
  for (const raw of series) {
    const s = (raw ?? {}) as { name?: unknown; values?: unknown };
    if (!Array.isArray(s.values) || s.values.length !== labels.length) return "Every series needs one value per label; use null where there is none.";
    const values = s.values.map((v) => (v === null ? null : Number(v)));
    if (values.some((v) => v !== null && !Number.isFinite(v))) return "The values must be numbers or null.";
    out.push({ name: String(s.name ?? ""), values });
  }
  const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return { title, subtitle: text(i.subtitle), type: i.type, labels, series: out, prefix: text(i.prefix), suffix: text(i.suffix) };
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function chartPage(chart: Chart): string {
  return `<!doctype html>
<html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escape(chart.title)}</title>
<style>
:root{--bg:#fff;--ink:#191919;--ink2:#666;--grid:#e7e7e7;--axis:#c2c2c2;--s0:#257de0;--s1:#f47230;--s2:#00b894;--s3:#f2a600;--s4:#ee7fac;--s5:#008a17;--s6:#6a4ce2;--s7:#ec4647}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--s0:#338ced;--s1:#e76624;--s2:#00a888;--s3:#d28e05;--s4:#e24d8b;--s5:#0aac23;--s6:#9887ef;--s7:#eb6263}}
:root[data-theme=dark]{--bg:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--s0:#338ced;--s1:#e76624;--s2:#00a888;--s3:#d28e05;--s4:#e24d8b;--s5:#0aac23;--s6:#9887ef;--s7:#eb6263}
*{box-sizing:border-box}
body{margin:0;padding:16px;background:var(--bg);color:var(--ink);font:13px/1.4 system-ui,sans-serif}
h1{margin:0;font-size:15px;font-weight:600}
p{margin:2px 0 0;color:var(--ink2)}
#legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:10px;color:var(--ink2)}
#legend i,#tip i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
#plot{position:relative;margin-top:10px}
svg{display:block;width:100%;overflow:visible}
text{fill:var(--ink2);font-size:12px;font-variant-numeric:tabular-nums}
text.v{fill:var(--ink)}
#tip{position:absolute;pointer-events:none;background:var(--bg);border-radius:10px;box-shadow:0 2px 12px rgb(0 0 0/.18),0 0 0 .5px var(--axis);padding:8px 10px;white-space:nowrap;display:none;z-index:1}
#tip b{display:block;font-weight:600;margin-bottom:2px}
#tip div{display:flex;align-items:center}
#tip span{margin-left:auto;padding-left:16px;font-variant-numeric:tabular-nums}
details{margin-top:12px;color:var(--ink2)}
summary{cursor:pointer}
table{border-collapse:collapse;margin-top:8px;color:var(--ink)}
td,th{padding:4px 14px 4px 0;text-align:right;font-weight:400;border-bottom:1px solid var(--grid);font-variant-numeric:tabular-nums}
th{color:var(--ink2)}td:first-child,th:first-child{text-align:left}
</style>
<h1>${escape(chart.title)}</h1>
${chart.subtitle ? `<p>${escape(chart.subtitle)}</p>` : ""}
<div id="legend"></div>
<div id="plot"><div id="tip"></div></div>
<details><summary></summary><table></table></details>
<script>
const C=${JSON.stringify(chart).replace(/</g, "\\u003c")};
(${draw.toString()})(C);
</script>
</html>`;
}

// Runs inside the page, so it can use nothing from outside.
function draw(C: Chart) {
  const $ = (q: string) => document.querySelector(q) as HTMLElement;
  const NS = "http://www.w3.org/2000/svg";
  const el = (name: string, attrs: Record<string, string | number>, text?: string) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const row = (tag: string, cells: string[]) => {
    const tr = document.createElement("tr");
    for (const c of cells) tr.appendChild(document.createElement(tag)).textContent = c;
    return tr;
  };
  const pt = /^pt|^es/.test(navigator.language);
  const full = (v: number | null) =>
    v === null ? "–" : `${v < 0 ? "-" : ""}${C.prefix ?? ""}${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}${C.suffix ?? ""}`;
  const short = (v: number, big: boolean) =>
    big
      ? `${v < 0 ? "-" : ""}${C.prefix ?? ""}${Math.abs(v).toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 })}${C.suffix ?? ""}`
      : full(v);
  const color = (i: number) => `var(--s${i})`;

  if (C.series.length > 1)
    C.series.forEach((s, i) => {
      const item = $("#legend").appendChild(document.createElement("span"));
      item.appendChild(document.createElement("i")).style.background = color(i);
      item.append(s.name);
    });
  $("summary").textContent = pt ? "Tabela" : "Table";
  $("table").append(row("th", ["", ...C.series.map((s) => s.name)]), ...C.labels.map((l, i) => row("td", [l, ...C.series.map((s) => full(s.values[i]))])));

  const all = C.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  // Bars grow from zero. A line may start higher when its values sit far from it.
  if (C.type === "bar" || lo > 0 === hi > 0) {
    if (C.type === "bar" || lo < (hi - lo) * 2) lo = Math.min(0, lo);
    if (C.type === "bar" || hi < 0) hi = Math.max(0, hi);
  }
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const from = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let n = 0; from + n * step < hi + step * 0.999; n++) ticks.push(Number((from + n * step).toPrecision(12)));
  const to = ticks[ticks.length - 1];
  const big = Math.max(Math.abs(from), Math.abs(to)) >= 10000;

  const tip = $("#tip");
  const show = (i: number, x: number, y: number) => {
    tip.replaceChildren();
    tip.appendChild(document.createElement("b")).textContent = C.labels[i];
    C.series.forEach((s, k) => {
      const line = tip.appendChild(document.createElement("div"));
      if (C.series.length > 1) line.appendChild(document.createElement("i")).style.background = color(k);
      line.append(C.series.length > 1 ? s.name : "");
      line.appendChild(document.createElement("span")).textContent = full(s.values[i]);
    });
    tip.style.display = "block";
    const w = $("#plot").clientWidth;
    tip.style.left = `${Math.max(0, Math.min(w - tip.offsetWidth, x + 12 + tip.offsetWidth > w ? x - 12 - tip.offsetWidth : x + 12))}px`;
    tip.style.top = `${Math.max(0, y - tip.offsetHeight - 8)}px`;
  };

  function render() {
    $("#plot").querySelector("svg")?.remove();
    const W = $("#plot").clientWidth;
    const n = C.labels.length;
    const k = C.series.length;
    const svg = el("svg", { role: "img", "aria-label": C.title }) as SVGSVGElement;
    $("#plot").appendChild(svg);
    const measure = (s: string) => {
      const t = svg.appendChild(el("text", {}, s)) as SVGTextElement;
      const w = t.getBBox().width;
      t.remove();
      return w;
    };
    const widest = Math.max(...C.labels.map(measure));
    const sideways = C.type === "bar" && (widest + 12 > (W - 60) / n || n > 24);

    if (sideways) {
      // Long names read better beside the bars than under them.
      const left = Math.min(widest + 10, W * 0.4);
      const thick = Math.max(6, Math.min(20, 44 / k));
      const band = k * (thick + 2) + 14;
      const H = n * band;
      const right = k === 1 ? Math.max(...all.map((v) => measure(full(v)))) + 8 : 8;
      const x = (v: number) => left + ((v - from) / (to - from)) * (W - left - right);
      svg.setAttribute("height", String(H + 20));
      svg.setAttribute("viewBox", `0 0 ${W} ${H + 20}`);
      ticks.forEach((t) => {
        svg.append(el("line", { x1: x(t), x2: x(t), y1: 0, y2: H, stroke: t === 0 ? "var(--axis)" : "var(--grid)" }));
        svg.append(el("text", { x: x(t), y: H + 16, "text-anchor": t === to ? "end" : "middle" }, short(t, big)));
      });
      C.labels.forEach((l, i) => {
        const top = i * band + 7;
        let name = l;
        while (name.length > 4 && measure(name) > left - 10) name = `${name.slice(0, -2)}…`.replace(/……$/, "…");
        svg.append(el("text", { x: left - 10, y: top + (k * (thick + 2)) / 2 + 4, "text-anchor": "end" }, name));
        C.series.forEach((s, j) => {
          const v = s.values[i];
          if (v === null) return;
          svg.append(el("path", { d: bar(x(0), x(v), top + j * (thick + 2), thick, true), fill: color(j) }));
          if (k === 1) svg.append(el("text", { class: "v", x: x(Math.max(v, 0)) + 6, y: top + thick / 2 + 4 }, full(v)));
        });
        const hit = el("rect", { x: 0, y: i * band, width: W, height: band, fill: "transparent" });
        hit.addEventListener("pointermove", (e) => show(i, (e as PointerEvent).offsetX, i * band + band / 2 + 20));
        svg.append(hit);
      });
      return;
    }

    const H = 220;
    const left = Math.max(...ticks.map((t) => measure(short(t, big)))) + 10;
    const last = C.series.map((s) => [...s.values].reverse().find((v) => v !== null) ?? null);
    const right = C.type === "line" && k === 1 && last[0] !== null ? measure(full(last[0])) + 12 : 8;
    const y = (v: number) => 10 + (1 - (v - from) / (to - from)) * (H - 10);
    const slot = (W - left - right) / (C.type === "bar" ? n : Math.max(1, n - 1));
    const x = (i: number) => left + slot * (C.type === "bar" ? i + 0.5 : n === 1 ? 0.5 : i);
    svg.setAttribute("height", String(H + 24));
    svg.setAttribute("viewBox", `0 0 ${W} ${H + 24}`);
    ticks.forEach((t) => {
      svg.append(el("line", { x1: left, x2: W - right, y1: y(t), y2: y(t), stroke: t === 0 ? "var(--axis)" : "var(--grid)" }));
      svg.append(el("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, short(t, big)));
    });
    const every = Math.max(1, Math.ceil((widest + 14) / slot));
    C.labels.forEach((l, i) => {
      if (i % every === 0 && (i === 0 || x(i) + widest / 2 < W + 4 || C.type === "bar"))
        svg.append(el("text", { x: x(i), y: H + 18, "text-anchor": C.type === "line" && i === 0 && n > 1 ? "start" : "middle" }, l));
    });
    if (C.type === "bar") {
      const thick = Math.min(24, (slot * 0.75) / k - 2);
      const cap = k === 1 && all.every((v) => measure(full(v)) < slot);
      C.series.forEach((s, j) =>
        s.values.forEach((v, i) => {
          if (v === null) return;
          const at = x(i) - (k * (thick + 2) - 2) / 2 + j * (thick + 2);
          svg.append(el("path", { d: bar(y(0), y(v), at, thick, false), fill: color(j) }));
          if (cap) svg.append(el("text", { class: "v", x: x(i), y: y(v) + (v < 0 ? 15 : -5), "text-anchor": "middle" }, full(v)));
        }),
      );
    } else {
      C.series.forEach((s, j) => {
        let d = "";
        s.values.forEach((v, i) => {
          if (v !== null) d += `${d && s.values[i - 1] !== null ? "L" : "M"}${x(i)} ${y(v)}`;
        });
        svg.append(el("path", { d, fill: "none", stroke: color(j), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        const end = s.values.reduce<number>((a, v, i) => (v === null ? a : i), -1);
        if (end < 0) return;
        svg.append(el("circle", { cx: x(end), cy: y(s.values[end]!), r: 4, fill: color(j), stroke: "var(--bg)", "stroke-width": 2 }));
        if (k === 1) svg.append(el("text", { class: "v", x: x(end) + 8, y: y(s.values[end]!) + 4 }, full(s.values[end])));
      });
    }
    const cross = el("line", { y1: 10, y2: H, stroke: "var(--axis)", visibility: "hidden" });
    const hit = el("rect", { x: 0, y: 0, width: W, height: H + 24, fill: "transparent" });
    svg.append(cross, hit);
    hit.addEventListener("pointermove", (ev) => {
      const px = (ev as PointerEvent).offsetX;
      const i = Math.max(0, Math.min(n - 1, C.type === "bar" ? Math.floor((px - left) / slot) : Math.round((px - left) / slot)));
      if (C.type === "line") {
        cross.setAttribute("x1", String(x(i)));
        cross.setAttribute("x2", String(x(i)));
        cross.setAttribute("visibility", "visible");
      }
      show(i, x(i), Math.min(...C.series.map((s) => y(s.values[i] ?? from))) + 20);
    });
    hit.addEventListener("pointerleave", () => cross.setAttribute("visibility", "hidden"));
  }

  /** Round at the end of the value, square where it starts. */
  function bar(a: number, b: number, at: number, thick: number, sideways: boolean) {
    const r = Math.min(4, thick / 2, Math.abs(b - a));
    const s = Math.sign(b - a) || 1;
    return sideways
      ? `M${a} ${at}H${b - s * r}Q${b} ${at} ${b} ${at + r}V${at + thick - r}Q${b} ${at + thick} ${b - s * r} ${at + thick}H${a}Z`
      : `M${at} ${a}V${b - s * r}Q${at} ${b} ${at + r} ${b}H${at + thick - r}Q${at + thick} ${b} ${at + thick} ${b - s * r}V${a}Z`;
  }

  $("#plot").addEventListener("pointerleave", () => (tip.style.display = "none"));
  let width = 0;
  const tell = () => parent.postMessage({ mellonHeight: Math.ceil(document.body.getBoundingClientRect().height) }, "*");
  new ResizeObserver(() => {
    if ($("#plot").clientWidth !== width) {
      width = $("#plot").clientWidth;
      render();
    }
    tell();
  }).observe(document.body);
}
