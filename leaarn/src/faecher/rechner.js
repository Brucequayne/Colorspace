// ===== faecher/rechner.js · Taschenrechner zum Aufklappen (seit v0.28) =====
// Für Aufgaben-Spiele mit aufgabenSpiel(kopf, klasse, { rechner: true }). Das Fenster lässt sich an der Titelleiste frei verschieben.
// Zustand (offen, Position, Anzeige) bleibt beim Neuzeichnen der Aufgabe erhalten. „→ Feld“ schreibt das Ergebnis ins zuletzt benutzte Eingabefeld.
// Rechnen ohne eval: eigener kleiner Parser für + − × ÷, Klammern, Prozent (x % = x / 100) und Komma.
import { t, esc, addTexts, PR } from "le/core.js";

addTexts({
  rcName: { de: "Taschenrechner", en: "Calculator" }, rcPut: { de: "→ Feld", en: "→ field" }, rcErr: { de: "Fehler", en: "Error" },
  rcPutT: { de: "Ergebnis ins zuletzt gewählte Feld schreiben", en: "Write the result into the last selected field" }
});

const R = { open: false, x: null, y: 150, expr: "", res: "", last: null };   /* last = Nummer des zuletzt benutzten Feldes (data-af) */
const KEYS = [["C", "(", ")", "⌫"], ["7", "8", "9", "÷"], ["4", "5", "6", "×"], ["1", "2", "3", "−"], ["0", ",", "%", "+"]];
const komma = () => (PR.lang === "en" ? "." : ",");

// ---------- Parser ----------
function rechne(s) {
  const tk = String(s).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, ".").match(/\d*\.?\d+|[-+*/()%]/g) || [];
  let i = 0;
  const peek = () => tk[i], take = () => tk[i++];
  function prim() {
    const x = take();
    if (x === "(") { const v = sum(); if (peek() === ")") take(); return post(v); }
    if (x === "-") return -prim(); if (x === "+") return prim();
    if (x != null && /\d/.test(x)) return post(+x);
    throw new Error("syntax");
  }
  function post(v) { while (peek() === "%") { take(); v /= 100; } return v; }
  function prod() { let v = prim(); while (peek() === "*" || peek() === "/") { const o = take(), w = prim(); v = o === "*" ? v * w : v / w; } return v; }
  function sum() { let v = prod(); while (peek() === "+" || peek() === "-") { const o = take(), w = prod(); v = o === "+" ? v + w : v - w; } return v; }
  if (!tk.length) return null;
  const v = sum(); if (i < tk.length || !isFinite(v)) throw new Error("syntax");
  return Math.round(v * 1e10) / 1e10;
}
const zeig = (v) => String(v).replace(".", komma());

function html() {
  return '<div class="le-rc" id="le-rc" style="left:' + (R.x == null ? "auto;right:14px" : R.x + "px") + ";top:" + R.y + 'px"><div class="le-rchead" data-rcdrag="1"><b>' + t("rcName") + '</b><button data-rcx="1" title="×">×</button></div>' +
    '<div class="le-rcdisp"><small>' + esc(R.res !== "" ? R.expr + " =" : "") + "</small><span>" + esc(R.res !== "" ? R.res : R.expr || "0") + "</span></div>" +
    '<div class="le-rckeys">' + KEYS.map((r) => r.map((k) => '<button data-rck="' + k + '" class="' + (/[÷×−+]/.test(k) ? "le-rcop" : k === "C" ? "le-rcc" : "") + '">' + (k === "," ? komma() : k) + "</button>").join("")).join("") +
    '<button data-rcput="1" class="le-rcput" title="' + esc(t("rcPutT")) + '">' + t("rcPut") + '</button><button data-rck="=" class="le-rceq">=</button></div></div>';
}
function draw(host) { const old = host.querySelector("#le-rc"); if (old) old.remove(); if (!R.open) return; host.insertAdjacentHTML("beforeend", html()); bind(host); }
const feld = (host) => (R.last != null && host.querySelector('[data-af="' + R.last + '"]:not([disabled])')) || host.querySelector("[data-af]:not([disabled])");
function bind(host) {
  const el = host.querySelector("#le-rc"), hd = el.querySelector("[data-rcdrag]"); let d = null;
  hd.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; const r = el.getBoundingClientRect(), hr = host.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top, hr: hr }; try { hd.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); });
  hd.addEventListener("pointermove", (e) => {
    if (!d) return; const hr = host.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    R.x = Math.round(Math.max(0, Math.min(hr.width - w, e.clientX - hr.left - d.dx))); R.y = Math.round(Math.max(0, Math.min(Math.max(0, host.scrollHeight - h), e.clientY - hr.top - d.dy)));
    el.style.right = "auto"; el.style.left = R.x + "px"; el.style.top = R.y + "px";
  });
  const up = () => { d = null; }; hd.addEventListener("pointerup", up); hd.addEventListener("pointercancel", up);
  el.addEventListener("pointerdown", (e) => { if (e.target.closest("[data-rck],[data-rcput]")) e.preventDefault(); });   // Fokus bleibt im Eingabefeld
}
function taste(k) {
  if (k === "C") { R.expr = ""; R.res = ""; return; }
  if (k === "⌫") { if (R.res !== "") { R.res = ""; } else R.expr = R.expr.slice(0, -1); return; }
  if (k === "=") { try { const v = rechne(R.expr); R.res = v == null ? "" : zeig(v); } catch (e) { R.res = t("rcErr"); } return; }
  if (R.res !== "") { R.expr = /[÷×−+%]/.test(k) && R.res !== t("rcErr") ? R.res : ""; R.res = ""; }   // nach = mit dem Ergebnis weiterrechnen
  R.expr += k === "," ? komma() : k;
}

// Knopf für die Kopfzeile der Aufgabe
export const rechnerKnopf = () => '<button class="le-rcbtn" data-rcopen="1" aria-pressed="' + R.open + '"><svg viewBox="0 0 16 16" width="14" height="14"><rect x="2.5" y="1.5" width="11" height="13" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="4.5" y="3.5" width="7" height="3" fill="currentColor"/><path d="M5 9h1M8 9h1M11 9h1M5 12h1M8 12h1M11 12h1" stroke="currentColor" stroke-width="1.6"/></svg>' + t("rcName") + "</button>";
// nach jedem Neuzeichnen: Fenster wieder einsetzen (host = Element mit position: relative)
export function rechnerMount(host) { if (!host) return; draw(host); host.addEventListener("focusin", (e) => { if (e.target.hasAttribute && e.target.hasAttribute("data-af")) R.last = e.target.getAttribute("data-af"); }); }
// Klicks: gibt true zurück, wenn der Rechner sie verarbeitet hat
export function rechnerClick(L, e, host) {
  if (e.target.closest("[data-rcopen]")) { R.open = !R.open; const b = e.target.closest("[data-rcopen]"); b.setAttribute("aria-pressed", R.open); draw(host); return true; }
  if (e.target.closest("[data-rcx]")) { R.open = false; draw(host); const b = L.root.querySelector("[data-rcopen]"); if (b) b.setAttribute("aria-pressed", "false"); return true; }
  const k = e.target.closest("[data-rck]"); if (k) { taste(k.getAttribute("data-rck")); draw(host); return true; }
  if (e.target.closest("[data-rcput]")) {
    if (R.res === "" && R.expr) taste("=");
    const v = R.res !== "" && R.res !== t("rcErr") ? R.res : "", ip = feld(host);
    if (v && ip && !ip.disabled) { ip.value = v; ip.dispatchEvent(new Event("input", { bubbles: true })); ip.focus(); }
    draw(host); return true;
  }
  return !!e.target.closest("#le-rc");
}
