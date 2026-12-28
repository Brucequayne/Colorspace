// ===== spielstand.js · Karriere als Datei sichern und auf einem anderen Gerät fortsetzen (seit v0.60) =====
// Datei: { eurofly: "karriere", f: Format, spiel: Version, t: Zeit, p: Prüfsumme, s: Spielstand wie in KEYS.karriere }. Exportieren: Hauptmenü oder Reiter „Karriere“ (Laptop, Tablet).
// Laden geht nur im Hauptmenü, dort hängt kein laufender Flug daran. Ältere Stände bringt karriere() beim ersten Lesen auf den neuen Stand.
import { addTexts, t, L2, el, esc, fmt, store, KEYS, PR } from "ef/core.js";
import * as K from "ef/karriere.js";

addTexts({
  ssEx: L2("Spielstand exportieren", "Export save"), ssIm: L2("Spielstand laden", "Load save"), ssT: L2("Spielstand", "Save game"),
  ssH: L2("Speichert deine Karriere als Datei. Auf dem anderen Gerät lädst du sie im Hauptmenü mit „Spielstand laden“.", "Saves your career as a file. On the other device, load it in the main menu with “Load save”."),
  ssOk: L2("Spielstand gespeichert: {n}", "Save exported: {n}"), ssFrage: L2("Diesen Spielstand laden?", "Load this save?"), ssNeu: L2("Aus der Datei", "From the file"), ssAlt: L2("Auf diesem Gerät", "On this device"), ssErs: L2("Die Karriere auf diesem Gerät wird ersetzt. Willst du sie behalten, exportiere sie vorher.", "The career on this device will be replaced. To keep it, export it first."),
  ssJa: L2("Laden", "Load"), ssJaE: L2("Ersetzen und laden", "Replace and load"), ssNein: L2("Abbrechen", "Cancel"), ssErst: L2("Erst exportieren", "Export first"), ssDa: L2("Spielstand von {f} geladen.", "Save of {f} loaded."), ssStand: L2("Stand", "Saved"), ssFlz: L2("Flugzeuge", "Aircraft"), ssAelter: L2("Achtung: Der Stand in der Datei ist älter als der auf diesem Gerät.", "Careful: the save in the file is older than the one on this device."),
  ssE1: L2("Das ist kein Spielstand vom Euro Flight Simulator.", "This is not a Euro Flight Simulator save."), ssE2: L2("Die Datei ist beschädigt. Exportiere den Spielstand nochmal.", "The file is damaged. Please export the save again."), ssE3: L2("Der Spielstand kommt aus einer neueren Version. Lade die Seite neu und versuch es nochmal.", "This save is from a newer version. Reload the page and try again."), ssE4: L2("Der Browser konnte den Spielstand nicht speichern.", "The browser could not store the save.")
});
const FORMAT = 1;
const summe = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const letzte = (S) => (S.fin || []).reduce((m, q) => Math.max(m, +q.t || 0), +S.seit || 0);

export function exportieren(app) {
  const S = K.karriere(); if (!S) return; K.sichern(); const s = JSON.parse(JSON.stringify(S)), d = new Date(), z = (n) => String(n).padStart(2, "0");
  const n = "EuroFly_Karriere_" + (String(S.firma || "").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "Airline") + "_" + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "_" + z(d.getHours()) + z(d.getMinutes()) + ".json";
  const u = URL.createObjectURL(new Blob([JSON.stringify({ eurofly: "karriere", f: FORMAT, spiel: PR.VERSION, t: Date.now(), p: summe(JSON.stringify(s)), s: s })], { type: "application/json" })), a = document.createElement("a");
  a.href = u; a.download = n; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); app.toast(fmt(t("ssOk"), { n: n }), 5000);
}
/* Text der Datei → { s, t } oder Fehler mit Textschlüssel. Eine Datei kann von Fremden kommen: nur Zahlen, Texte ohne Markup und bekannte Struktur */
function pruefen(txt) {
  const f = (k) => { throw new Error(k); }; let o; try { o = JSON.parse(txt); } catch (e) { f(/"eurofly"\s*:\s*"karriere"/.test(String(txt).slice(0, 200)) ? "ssE2" : "ssE1"); }
  if (!o || o.eurofly !== "karriere" || !o.s || typeof o.s !== "object") f("ssE1"); if (!(o.f <= FORMAT)) f("ssE3"); if (o.p !== summe(JSON.stringify(o.s))) f("ssE2");
  const rein = (v) => (typeof v === "string" ? v.replace(/[<>"]/g, "") : Array.isArray(v) ? v.map(rein) : v && typeof v === "object" ? Object.keys(v).reduce((r, k) => { if (k !== "__proto__" && !/[<>"]/.test(k)) r[k] = rein(v[k]); return r; }, {}) : v), s = rein(o.s), zahl = (v) => typeof v === "number" && isFinite(v), ob = (v) => !!v && typeof v === "object";
  if (s.v !== 1 || !Array.isArray(s.flz) || !Array.isArray(s.fin) || !zahl(s.geld) || !zahl(s.rep) || !zahl(s.stufe) || typeof s.hub !== "string" || !ob(s.look) || !ob(s.stat) || !ob(s.sum) || !s.flz.every((q) => ob(q) && typeof q.typ === "string" && ob(q.ort) && ob(q.z) && zahl(q.sprit))) f("ssE2");
  return { s: s, t: +o.t || 0 };
}
/* Datei wählen, prüfen, nachfragen, laden. fertig() baut danach das Hauptmenü neu auf */
export function laden(app, wurzel, fertig) {
  const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.className = "ef-ssdatei"; wurzel.appendChild(i);
  i.addEventListener("change", async () => { const d = i.files && i.files[0]; i.remove(); if (!d) return; try { fragen(app, wurzel, pruefen(await d.text()), fertig); } catch (e) { app.toast(t(/^ssE\d$/.test(e.message) ? e.message : "ssE2"), 7000); } });
  i.addEventListener("cancel", () => i.remove()); i.click();
}
function fragen(app, wurzel, N, fertig) {
  const A = K.karriere(), ort = (S) => K.apName(app.world, S.hub), dt = (x) => new Date(x).toLocaleString(PR.lang === "en" ? "en" : "de", { dateStyle: "medium", timeStyle: "short" });
  const tafel = (S, k, z) => "<div><small>" + t(k) + "</small><b>" + esc(S.firma) + "</b><span>" + esc(S.name) + " · " + esc(ort(S)) + "</span><span>" + K.euro(S.geld) + " · ★ " + K.zahl(S.rep) + "</span><span>" + t("ssFlz") + ": " + S.flz.length + "</span><span>" + t("ssStand") + ": " + esc(dt(z)) + "</span></div>";
  const w = el("div", "ef-ssfrage", '<div role="dialog" aria-modal="true"><h2>' + t("ssFrage") + '</h2><div class="ef-ssv">' + tafel(N.s, "ssNeu", N.t) + (A ? tafel(A, "ssAlt", letzte(A)) : "") + "</div>" + (A ? "<p>" + t("ssErs") + "</p>" + (letzte(A) > N.t ? '<p class="ef-sswarn">' + t("ssAelter") + "</p>" : "") : "") + '<div class="ef-ssk"><button class="ef-pri" data-ss="ja">' + t(A ? "ssJaE" : "ssJa") + "</button>" + (A ? '<button data-ss="ex">' + t("ssErst") + "</button>" : "") + '<button data-ss="nein">' + t("ssNein") + "</button></div></div>");
  w.addEventListener("click", (e) => {
    e.stopPropagation(); const b = e.target.closest("[data-ss]"); if (!b) return; const a = b.getAttribute("data-ss"); if (a === "ex") { exportieren(app); return; } w.remove(); if (a !== "ja") return;
    if (!K.einsetzen(N.s)) { app.toast(t("ssE4"), 7000); return; } fertig(); app.toast(fmt(t("ssDa"), { f: K.karriere().firma }), 5000);
  }); wurzel.appendChild(w); w.querySelector("button").focus();
}
export const SP_CSS = `
.ef-ssdatei{display:none}.ef-ssreihe{display:flex;gap:8px}.ef-root .ef-ssreihe button{flex:1;padding:9px 8px!important;font-size:13px!important;text-align:center}
.ef-ssfrage{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:16px;background:rgba(8,12,20,.6);pointer-events:auto}.ef-ssfrage>div{width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;background:#161E2B;color:#EAF0F6;border:1px solid rgba(166,180,198,.25);border-radius:20px;padding:20px 22px;box-shadow:0 18px 50px rgba(6,10,18,.55)}
.ef-ssfrage h2{margin:0 0 14px;font-size:21px}.ef-ssfrage p{margin:12px 0 0;font-size:14px;line-height:1.45;color:#D3DEEA}.ef-ssfrage p.ef-sswarn{color:#F2CF66;font-weight:700}.ef-ssv{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.ef-ssv>div{display:flex;flex-direction:column;gap:3px;background:rgba(166,180,198,.1);border-radius:14px;padding:12px 14px;font-size:13px;color:#D3DEEA;overflow-wrap:anywhere}.ef-ssv>div:first-child{box-shadow:inset 0 0 0 2px #F2B391}.ef-ssv b{font-size:17px;color:#fff}.ef-ssv small{color:#A9B6C6}
.ef-ssk{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
`;
