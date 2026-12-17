// The short lines a model writes to use an app from the voice, one action per
// line, so each runs while it still writes the next; and the requests that need
// no model at all. Both follow Freefall's command grammar and instant commands
// (github.com/walidboulanouar/freefall, MIT; see THIRD_PARTY.md).

/** An element of the list by its number, or a point of the capture. */
export type Target = { n: number } | { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

export type Command =
  | { do: "click"; at: Target; how: "left" | "right" | "middle" | "double" | "triple" }
  | { do: "type"; text: string; at?: Target }
  | { do: "press"; keys: string; times: number }
  | { do: "scroll"; to: "up" | "down" | "left" | "right"; amount: number; at?: Target }
  | { do: "drag"; from: Target; to: Target }
  | { do: "menu"; path: string[] }
  | { do: "open"; what: string }
  | { do: "front" }
  | { do: "wait"; ms: number }
  | { do: "look"; region: Box }
  | { do: "ask" | "say" | "answer" | "done"; text: string }
  | { do: "point"; at: Target; label: string }
  | { do: "box"; at: Target | Box; label: string }
  | { do: "arrow"; from: Target; to: Target; label: string }
  | { do: "step"; k: number; at: Target; label: string }
  | { do: "clear" };

type Token = { kind: "word" | "text" | "id" | "number"; value: string };

/** Splits a line into words, "quoted texts", #ids and numbers. */
function tokens(line: string): Token[] {
  const out: Token[] = [];
  const re = /"((?:[^"\\]|\\.)*)"|“([^”]*)”|#(\d+)|(\S+)/g;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m[1] !== undefined) out.push({ kind: "text", value: unescape(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: "text", value: m[2] });
    else if (m[3] !== undefined) out.push({ kind: "id", value: m[3] });
    else {
      const w = m[4].replace(/,$/, "");
      out.push({ kind: /^-?\d+(\.\d+)?$/.test(w) ? "number" : "word", value: w });
    }
  }
  return out;
}

const unescape = (s: string) => s.replace(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c));

/** Reads one line. Null for an empty line; an error says what is wrong. */
export function parse(raw: string): Command | null {
  const line = raw.trim().replace(/^[-*]\s+/, "");
  if (!line || line.startsWith("```")) return null;
  const [first, ...rest] = tokens(line);
  const bad = (why: string) => new Error(`${why}: ${line.slice(0, 120)}`);
  const target = (): Target | undefined => {
    if (rest[0]?.kind === "id") return { n: Number(rest.shift()!.value) };
    if (rest[0]?.kind === "number" && rest[1]?.kind === "number") return { x: Number(rest.shift()!.value), y: Number(rest.shift()!.value) };
  };
  const need = (what = "a target, #N or X Y"): Target => {
    const t = target();
    if (!t) throw bad(`Give ${what}`);
    return t;
  };
  const numbers = (n: number) => {
    const all = rest.splice(0, n).map((t) => (t.kind === "number" ? Number(t.value) : NaN));
    if (all.length < n || all.some(Number.isNaN)) throw bad(`Give ${n} numbers`);
    return all;
  };
  const text = () => {
    const i = rest.findIndex((t) => t.kind === "text");
    return i < 0 ? undefined : rest.splice(i, 1)[0].value;
  };
  const needText = () => {
    // A text whose quote never closes, or that has none, is still a text.
    const t = text() ?? line.slice(first.value.length).trim().replace(/^["“]|["”]$/g, "");
    if (!t) throw bad("Give a text in quotes");
    return unescape(t);
  };
  const word = () => (rest[0]?.kind === "word" ? rest.shift()!.value.toLowerCase() : undefined);

  if (first.kind !== "word") throw bad("Start the line with a command");
  switch (first.value.toLowerCase()) {
    case "click": {
      const at = need();
      const how = word() ?? "left";
      if (!["left", "right", "middle", "double", "triple"].includes(how)) throw bad("A click is left, right, middle, double or triple");
      return { do: "click", at, how: how as "left" };
    }
    case "type": {
      const at = target();
      const t = text();
      if (t === undefined) throw bad("Give the text in quotes");
      return { do: "type", text: t, at };
    }
    case "press": {
      // "press #4" presses a button.
      if (rest[0]?.kind === "id") return { do: "click", at: need(), how: "left" };
      const keys = rest.shift()?.value;
      if (!keys) throw bad("Give a key");
      const times = rest[0]?.value.match(/^x?(\d+)$/)?.[1];
      return { do: "press", keys, times: Math.min(50, Number(times ?? 1)) };
    }
    case "scroll": {
      const to = word();
      if (!to || !["up", "down", "left", "right"].includes(to)) throw bad("Scroll up, down, left or right");
      const amount = rest[0]?.kind === "number" ? Math.min(50, Math.max(1, Math.round(Number(rest.shift()!.value)))) : 8;
      return { do: "scroll", to: to as "up", amount, at: target() };
    }
    case "drag":
      return { do: "drag", from: need(), to: need() };
    case "menu": {
      const path = rest.filter((t) => t.kind === "text").map((t) => t.value);
      if (path.length < 2) throw bad("Give the menu and the item, each in quotes");
      return { do: "menu", path };
    }
    case "open":
      return { do: "open", what: needText().trim() };
    case "front":
      return { do: "front" };
    case "wait":
      return { do: "wait", ms: Math.min(10_000, Math.max(0, numbers(1)[0])) };
    case "look": {
      const [x, y, w, h] = numbers(4);
      return { do: "look", region: { x, y, w, h } };
    }
    case "ask":
    case "say":
    case "answer":
    case "done":
      return { do: first.value.toLowerCase() as "say", text: needText() };
    case "point": {
      const at = need();
      return { do: "point", at, label: text() ?? "" };
    }
    case "box": {
      const label = text() ?? "";
      if (rest[0]?.kind === "id") return { do: "box", at: need(), label };
      const [x, y, w, h] = numbers(4);
      return { do: "box", at: { x, y, w, h }, label };
    }
    case "arrow":
      return { do: "arrow", from: need(), to: need(), label: text() ?? "" };
    case "step": {
      const [k] = numbers(1);
      const at = need();
      return { do: "step", k, at, label: text() ?? "" };
    }
    case "clear":
      return { do: "clear" };
  }
  throw bad("Unknown command");
}

/** Commands that change nothing in an app. */
export const isShown = (c: Command) => ["ask", "say", "answer", "done", "point", "box", "arrow", "step", "clear", "wait", "look"].includes(c.do);

// Requests that need no model: only whole phrases, in English, Portuguese and
// Spanish. Anything longer or unclear goes to the model.

/** `free` runs without the checks for what is hard to undo: it only moves around. */
export type Instant =
  | { kind: "scroll"; to: "up" | "down"; amount: number }
  | { kind: "press"; keys: string }
  | { kind: "open"; what: string }
  | { kind: "click"; how: "left" | "right" | "double" }
  | { kind: "type"; text: string };

const POLITE = /^(?:(?:please|por favor|hey|ei|oye|can you|could you|voce pode|vc pode|pode|puedes|podrias)[, ]+)+/;
const POLITE_END = /[, ]+(?:please|por favor|pra mim|para mim|for me|para mi)$/;
const UP = /^(?:scroll up|go up|page up|(?:rol[ae]r?|vai|va|sob[ae]|subir|desliz[ae]) (?:a (?:tela|pagina) )?(?:pra|para) cima|sob[ae]|subir|sob[ae] a (?:tela|pagina)|sube|desplaza(?:te)? hacia arriba)$/;
const DOWN = /^(?:scroll(?: down)?|go down|page down|(?:rol[ae]r?|vai|va|desc[ea]|descer|desliz[ae]) (?:a (?:tela|pagina) )?(?:pra|para) baixo|rol[ae] a (?:tela|pagina)|des[cç][ea]|descer|des[cç][ea] a (?:tela|pagina)|baja|bajar|desplaza(?:te)? hacia abajo)$/;
const HOW_MUCH: [RegExp, number][] = [
  [/ (?:a (?:little )?bit|a little|um pouco|um pouquinho|un poco|un poquito)$/, 3],
  [/ (?:a lot|bastante|muito|mucho|bem mais)$/, 24],
  [/ (?:more|mais|mas)$/, 8],
];
const AGAIN = /^(?:again|more|keep going|de novo|mais|continua|otra vez|mas|sigue)$/;
const KEYS: [RegExp, string, boolean][] = [
  [/^(?:(?:go to )?(?:the )?next tab|(?:vai (?:pra|para) a )?proxima aba|(?:ve a la )?(?:siguiente pestana|pestana siguiente))$/, "ctrl+tab", false],
  [/^(?:(?:go to )?(?:the )?previous tab|(?:(?:vai|volta) (?:pra|para) a )?aba anterior|(?:ve a la )?pestana anterior)$/, "ctrl+shift+tab", false],
  [/^(?:zoom in|aument[ae]r? o zoom|da zoom|acercar|aumenta el zoom)$/, "cmd+=", false],
  [/^(?:zoom out|diminu[ai]r? o zoom|diminui o zoom|alejar|reduce el zoom)$/, "cmd+-", false],
  [/^(?:undo(?: that)?|desfaz(?:er)?(?: isso)?|desfaca|deshacer|deshaz(?: eso)?)$/, "cmd+z", false],
  [/^(?:go back|back|volt[ae]r?|volta uma pagina|atras|vuelve atras)$/, "cmd+[", true],
  [/^(?:go forward|avanc[ae]r?|adelante|avanza)$/, "cmd+]", true],
  [/^(?:(?:reload|refresh)(?: (?:the|this) page)?|(?:recarreg[au]e?r?|atualiz[ae]r?)(?: (?:a|essa|esta) pagina)?|recarga(?: la pagina)?)$/, "cmd+r", true],
  [/^(?:(?:open )?(?:a )?new tab|(?:abr[ea] )?(?:uma )?nova aba|(?:abre )?(?:una )?(?:nueva pestana|pestana nueva))$/, "cmd+t", true],
];
// These shortcuts mean something else outside a browser.
const BROWSER = /^(?:google chrome|chromium|microsoft edge|firefox|safari|brave|opera|arc|vivaldi|orion|zen|dia|comet|duckduckgo)/i;
const CLICK = /^(?:(double|duplo|doble) |(right) )?(?:click|clique|clica|clic|haz clic)(?: (duplo|doble|direito|derecho))?(?: (?:here|there|aqui|ali|ahi))?$/;
const OPEN = /^(?:open|abr[aei]|abrir)\s+(?:(?:the|my|o|a|os|as|meu|minha|el|la|mi)\s+)?(.+)$/i;
/** Words that make it a task instead of a name. */
const TASK = /(?:^|[\s,])(?:and|then|in|on|with|for|from|to|about|e|em|no|na|com|para|pra|do|da|de|depois|sobre|y|en|con|del|last|new|ultim[oa]|nov[oa]|nuev[oa]|it|this|that|isso|iss?o|ess[ea]|est[ea]|tab|aba|pestana|window|janela|ventana|file|arquivo|archivo|link)(?=$|[\s,])/i;
const SITE = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+(?:com|org|net|io|ai|dev|app|co|me|tv|br|es|pt|mx|ar|uk|us|eu|gov|edu))(\/\S*)?$/i;

export function instant(request: string, app: string | undefined, again: "up" | "down" | null): Instant | null {
  const said = request.normalize("NFC").trim().replace(/[.!?]+$/, "").trim();
  if (!said || said.length > 200 || said.includes("\n")) return null;
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const p = plain(said).replace(POLITE, "").replace(POLITE_END, "");

  let amount = 12;
  let base = p;
  for (const [re, n] of HOW_MUCH)
    if (re.test(p)) {
      base = p.replace(re, "");
      amount = n;
      break;
    }
  if (UP.test(base)) return { kind: "scroll", to: "up", amount };
  if (DOWN.test(base)) return { kind: "scroll", to: "down", amount };
  if (again && AGAIN.test(p)) return { kind: "scroll", to: again, amount: 12 };
  for (const [re, keys, browser] of KEYS) if (re.test(p)) return browser && !BROWSER.test(app ?? "") ? null : { kind: "press", keys };

  const click = p.match(CLICK);
  if (click) {
    const kind = click[1] ?? click[2] ?? click[3] ?? "";
    return { kind: "click", how: /double|duplo|doble/.test(kind) ? "double" : /right|direito|derecho/.test(kind) ? "right" : "left" };
  }
  const typed = said.match(/^(?:type|digite|digita|escreva|escreve|escribe)\s+["“](.+)["”]$/i);
  if (typed) return { kind: "type", text: typed[1] };

  const cut = said.length - plain(said).replace(POLITE, "").length;
  // A text without its accents keeps its length, so the cut falls in the same place.
  const name = said.slice(Math.max(0, cut)).replace(new RegExp(POLITE_END.source, "i"), "").match(OPEN)?.[1]?.trim();
  if (!name) return null;
  const site = name.match(SITE);
  if (site) return { kind: "open", what: `https://${site[1].toLowerCase()}${site[2] ?? ""}` };
  const short = name.replace(/\s+(?:app|application)$/i, "").replace(/^(?:app|aplicativo|aplicación)\s+/i, "");
  if (short.split(/\s+/).length > 3 || !/^[\p{L}\p{N} .&+'-]+$/u.test(short) || TASK.test(plain(short))) return null;
  return { kind: "open", what: short };
}
