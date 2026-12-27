// ===== teleport.js · Zu einem Mitspieler teleportieren (seit v0.56) =====
// Reiter „Multiplayer“ (Laptop und Tablet, Taste I): anfragen, der andere nimmt an (J) oder lehnt ab (N), dann steht man neben ihm.
// Mit Flugzeug: Es kommt auf einen freien Parkplatz des Flughafens, an dem der andere ist. Mit Ladung an Bord bleibt es, wo es steht.
// Nachricht „tp“: frag → ja (mit Ort) / nein / luft. an = Empfänger (der Host leitet weiter).
import * as THREE from "three";
import { t, addTexts, L2, el, esc, fmt, PR } from "ef/core.js";
import { airportAt } from "ef/airport.js";
import * as K from "ef/karriere.js";

addTexts({
  tpT: L2("Zu {n} teleportieren", "Teleport to {n}"), tpX: L2("{n} bekommt eine Anfrage und muss sie annehmen. Danach stehst du direkt daneben.", "{n} gets a request and has to accept it. Then you are standing right next to them."), tpMit: L2("Mit meinem Flugzeug", "With my aircraft"), tpOhne: L2("Nur ich, zu Fuß", "Just me, on foot"),
  tpLuft: L2("{n} ist gerade in der Luft. Das geht wieder, sobald {n} am Boden ist.", "{n} is in the air right now. This works again once {n} is on the ground."), tpSelbst: L2("Lande zuerst und halte an.", "Land and stop first."), tpLad: L2("Dein Flugzeug hat Ladung an Bord und bleibt, wo es ist.", "Your aircraft has a load on board and stays where it is."), tpNoP: L2("Bei {n} ist kein Parkplatz für dein Flugzeug frei. Du kannst zu Fuß kommen.", "There is no free stand for your aircraft near {n}. You can come on foot."),
  tpGef: L2("Anfrage an {n} geschickt …", "Request sent to {n} …"), tpNein: L2("{n} hat abgelehnt.", "{n} declined."), tpKeine: L2("{n} hat nicht geantwortet.", "{n} didn't answer."), tpDa: L2("Du bist bei {n}.", "You are with {n}."), tpDaF: L2("Du bist bei {n}. Dein Flugzeug steht hier auf einem Parkplatz.", "You are with {n}. Your aircraft is on a stand here."), tpDaH: L2("Du bist bei {n}. Dein Flugzeug steht an deinem HUB.", "You are with {n}. Your aircraft is at your HUB."),
  tpFrage: L2("{n} möchte sich zu dir teleportieren", "{n} would like to teleport to you"), tpJa: L2("Annehmen", "Accept"), tpNe: L2("Ablehnen", "Decline"), tpKommt: L2("{n} kommt zu dir", "{n} is coming to you")
});
const WARTE = 30000;
export class Teleport {
  constructor(MP) { this.MP = MP; this.aus = null; this.ein = null; this.ui = null; }
  sende(id, o) { const M = this.MP; if (M.net) M.net.send(Object.assign({ t: "tp", an: id }, o), false, M.host ? id : undefined); }
  sag(k, n, ms) { const kf = this.MP.kf; if (kf) kf.fl.app.toast(fmt(t(k), { n: n }), ms || 5000); }
  leeren() { this.aus = null; this.zu(); }
  // ---------- anfragen ----------
  /* Warum geht es gerade nicht? null = geht */
  warumNicht(A) { const kf = this.MP.kf, fl = kf.fl; if (A.air && !A.fuss && !A.mitf) return "tpLuft"; if (kf.ende || kf.ladeP || fl.crashed || (!fl.leer && !fl.fuss.an && (fl.air || fl.v.length() > 0.5))) return "tpSelbst"; return null; }
  geladen() { const S = K.karriere(); return !!(S.auftrag && S.auftrag.st >= 1); }
  mitF() { const f = K.aktiv(); return !!(f && !this.geladen() && !(f.ort.w === "lage" && f.ort.luft)); }
  fragen(id, flz) { const M = this.MP, A = M.leute.get(id), kf = M.kf; if (!A || !kf || this.aus || M.mf.an) return; const w = this.warumNicht(A); if (w) { this.sag(w, A.name); return; } this.aus = { id: id, n: A.name, flz: !!flz && this.mitF(), t: performance.now() }; this.sende(id, { k: "frag" }); this.sag("tpGef", A.name); M.neu(); }
  html() {
    const M = this.MP, kf = M.kf; if (M.mf.an) return ""; let h = ""; M.leute.forEach((A, id) => { const w = this.warumNicht(A), wa = this.aus && this.aus.id === id, zu = w || this.aus; h += '<section class="ef-lkarte"><h3>' + fmt(t("tpT"), { n: esc(A.name) }) + "</h3><p>" + fmt(t("tpX"), { n: esc(A.name) }) + (kf.f && this.geladen() ? " " + t("tpLad") : "") + "</p>" + (wa ? '<p class="ef-dim">' + fmt(t("tpGef"), { n: esc(A.name) }) + "</p>" : w ? '<p class="ef-dim">' + fmt(t(w), { n: esc(A.name) }) + "</p>" : "") + '<div class="ef-lbtn">' + (this.mitF() ? '<button class="ef-pri" data-tp="f" data-tpi="' + esc(id) + '"' + (zu ? " disabled" : "") + ">" + t("tpMit") + "</button>" : "") + '<button data-tp="z" data-tpi="' + esc(id) + '"' + (zu ? " disabled" : "") + ">" + t("tpOhne") + "</button></div></section>"; }); return h;
  }
  // ---------- gefragt werden ----------
  frage(id, n) { this.ein = { id: id, n: n, t: performance.now() }; this.MP.gong(); this.zeigen(); }
  zu() { this.ein = null; if (this.ui) { this.ui.remove(); this.ui = null; } }
  zeigen() {
    const kf = this.MP.kf; if (!this.ein || !kf) return; if (this.ui && this.ui.parentNode === kf.fl.root) return; if (this.ui) this.ui.remove(); const en = PR.lang === "en";
    this.ui = el("div", "ef-tpf", "<b>" + esc(fmt(t("tpFrage"), { n: this.ein.n })) + '</b><div><button class="ef-pri" data-j="1">' + t("tpJa") + " <kbd>" + (en ? "Y" : "J") + '</kbd></button><button data-j="0">' + t("tpNe") + " <kbd>N</kbd></button></div>"); this.ui.addEventListener("click", (e) => { const b = e.target.closest("[data-j]"); if (b) this.antwort(b.getAttribute("data-j") === "1"); }); kf.fl.root.appendChild(this.ui);
  }
  /* J / N gehen auch mit gefangener Maus (zu Fuß) */
  key(e) { if (!this.ein || e.repeat || e.ctrlKey || e.metaKey) return false; const k = String(e.key).toLowerCase(); if (k === (PR.lang === "en" ? "y" : "j")) { this.antwort(true); return true; } if (k === "n") { this.antwort(false); return true; } return false; }
  antwort(ja) {
    const q = this.ein, kf = this.MP.kf; this.zu(); if (!q || !kf) return; if (!ja) { this.sende(q.id, { k: "nein" }); return; } const o = this.ort(); if (!o) { this.sende(q.id, { k: "luft" }); this.sag("tpSelbst"); return; } this.sende(q.id, Object.assign({ k: "ja" }, o)); this.sag("tpKommt", q.n);
  }
  /* Platz neben mir: zu Fuß hinter der Figur, im Flugzeug links neben dem Bug */
  ort() {
    const fl = this.MP.kf.fl, Z = fl.fuss, r = (v) => Math.round(v * 100) / 100; if (Z.an && Z.pl) { const p = Z.pl.p, f = Z.pl.face, d = Z.sitz ? 1.9 : 1.5; return { p: [r(p.x - Math.sin(f) * d), r(p.z - Math.cos(f) * d), r(f)] }; }
    if (fl.leer || fl.air || fl.crashed) return null; const b = Z.bug(true), v = new THREE.Vector3(2, 0, 0).applyQuaternion(fl.q), f = new THREE.Vector3(0, 0, 1).applyQuaternion(fl.q); return { p: [r(b.x + v.x), r(b.z + v.z), r(Math.atan2(f.x, f.z))] };
  }
  // ---------- hin ----------
  hin(m) {
    const q = this.aus, M = this.MP, kf = M.kf; this.aus = null; if (!q || !kf || kf.weg || kf.ende || M.mf.an || !Array.isArray(m.p) || !m.p.every(isFinite)) return; const fl = kf.fl; if (!fl.leer && !fl.fuss.an && (fl.air || fl.v.length() > 0.5)) { this.sag("tpSelbst"); return; }
    kf.merken(); const W = kf.W, f = K.aktiv(), app = fl.app; let k = "tpDa"; if (q.flz && this.mitF()) k = this.flugzeug(f, W, m.p) || k; K.sichern(); if (k === "tpNoP") { this.sag(k, q.n, 7000); M.neu(); return; }
    kf.weg = true; kf.neuStart({ wo: m.p }); setTimeout(() => app.toast(fmt(t(k), { n: q.n }), 7000), 900);
  }
  /* eigenes Flugzeug auf den nächsten freien Parkplatz bei p. Gibt den Text dazu */
  flugzeug(f, W, p) {
    const F = airportAt(W, p[0], p[1]); if (!F) return "tpNoP"; if (F.ap.id === K.karriere().hub) { if (!K.amHub(f)) K.stellen(f); return "tpDaH"; } if (f.ort.w === "lage" && f.ort.ap === F.ap.id) return "tpDa"; const I = K.info(W, F.ap.id), T = K.typ(f.typ);
    const P = (I ? I.park : []).map((q, i) => ({ q: q, i: i, d: Math.hypot(q.end.x - p[0], q.end.z - p[1]) })).sort((a, b) => a.d - b.d).find((o) => this.MP.frei(o.q.end.x - o.q.u.x * T.L / 2, o.q.end.z - o.q.u.z * T.L / 2, T.B / 2)); if (!P) return "tpNoP";
    f.ort = { w: "lage", ap: F.ap.id, map: W.name, p: [P.q.end.x, 0, P.q.end.z], hdg: 0, luft: false, soll: P.i }; return "tpDaF";
  }
  // ---------- Nachrichten, jedes Bild ----------
  rein(von, m) {
    const A = this.MP.leute.get(von), kf = this.MP.kf; if (!A || !kf) return; if (m.k === "frag") { if (kf.ende || kf.weg || this.MP.mf.an) this.sende(von, { k: "nein" }); else if (!kf.fl.fuss.an && kf.fl.air) this.sende(von, { k: "luft" }); else this.frage(von, A.name); return; }
    if (!this.aus || this.aus.id !== von) return; if (m.k === "ja") this.hin(m); else { this.aus = null; this.sag(m.k === "luft" ? "tpLuft" : "tpNein", A.name); this.MP.neu(); }
  }
  tick() { const n = performance.now(); if (this.aus && n - this.aus.t > WARTE + 3000) { this.sag("tpKeine", this.aus.n); this.aus = null; this.MP.neu(); } if (this.ein) { if (n - this.ein.t > WARTE) { const id = this.ein.id; this.zu(); this.sende(id, { k: "nein" }); } else this.zeigen(); } }
}
export const TP_CSS = `
.ef-root .ef-tpf{position:absolute;left:50%;top:84px;transform:translateX(-50%);z-index:19;display:flex;flex-direction:column;gap:10px;align-items:center;background:rgba(22,30,43,.96);border:1px solid rgba(239,174,139,.55);border-radius:18px;padding:14px 18px;color:#fff;font-size:15px;box-shadow:0 14px 40px rgba(6,10,18,.5);pointer-events:auto}.ef-tpf>div{display:flex;gap:8px}.ef-root .ef-tpf button{display:flex;align-items:center;gap:8px;padding:9px 14px!important;font-size:14px!important}.ef-tpf kbd{padding:1px 6px;border-radius:5px;background:#E9EFF6;color:#121924;font:700 11px system-ui,sans-serif}
`;
