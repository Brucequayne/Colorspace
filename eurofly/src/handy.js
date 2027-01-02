// ===== handy.js · Handy als Lenkrad: PC-Seite (seit Euro Flight Simulator v0.74) =====
// Pausenmenü → „Handy-Lenkrad“ zeigt einen QR-Code. Das Handy öffnet damit eurofly/handy.html (handyseite.js) und verbindet sich direkt mit diesem Rechner (netz.js, gleiche Technik wie im Multiplayer, aber eigener Code).
// Die Verbindung gehört zur ganzen Seite, nicht zum Flug: Sie bleibt über Menü und neue Flüge bestehen. Gespeichert in settings.efHandy = { code, an }: war ein Handy verbunden, wartet das Spiel beim nächsten Flug von selbst wieder darauf.
// Handy → PC: a = Lage (schnell, 50-mal je Sekunde), thr · fl · sb = Hebel, cam, zeit, wet, ap. PC → Handy: s = Zustand (10-mal je Sekunde). Nur das zuletzt verbundene Handy lenkt.
import { t, addTexts, L2, clamp, PR, esc, store, KEYS } from "ef/core.js";
import { NetSession, newCode } from "ef/netz.js";
import { qrSvg } from "ef/qr.js";
import { MP } from "ef/multiplayer.js";

addTexts({
  hyBtn: L2("📱 Handy-Lenkrad", "📱 Phone yoke"), hyAn: L2("📱 Handy-Lenkrad · verbunden", "📱 Phone yoke · connected"), hyZur: L2("Zurück", "Back"),
  hyT1: L2("Scanne den Code mit der Kamera deines Handys und öffne den Link. Auf dem Handy tippst du dann auf „Lenkrad starten“.", "Scan the code with your phone's camera and open the link. Then tap “Start yoke” on the phone."),
  hyT2: L2("Halte das Handy quer wie ein Lenkrad: drehen = Kurve, oben zu dir ziehen = steigen, nach links oder rechts schwenken = Seitenruder. Am Boden lenkst du damit das Bugrad.", "Hold the phone sideways like a yoke: turn = bank, pull the top towards you = climb, swing left or right = rudder. On the ground this steers the nose wheel."),
  hyS0: L2("Wird vorbereitet …", "Getting ready …"), hyS1: L2("Wartet auf dein Handy", "Waiting for your phone"), hyS2: L2("Handy verbunden", "Phone connected"), hyS3: L2("Keine Verbindung zum Vermittler. Neuer Versuch läuft …", "No connection to the relay. Trying again …"), hyS4: L2("Dieser Browser blockiert direkte Verbindungen (z. B. Opera mit VPN). In Chrome, Edge oder Firefox geht es.", "This browser blocks direct connections (e.g. Opera with VPN). It works in Chrome, Edge or Firefox."), hyS5: L2("Das Handy-Lenkrad geht nur über die veröffentlichte Seite (https).", "The phone yoke only works on the published page (https)."),
  hyLos: L2("Verbindung trennen", "Disconnect"), hyNeu: L2("Neuer Code", "New code"), hyVerb: L2("📱 Handy-Lenkrad verbunden", "📱 Phone yoke connected"), hyWeg: L2("📱 Handy-Lenkrad getrennt", "📱 Phone yoke disconnected")
});
const ALT = 600;   /* ms ohne Nachricht, dann gehen die Ruder in die Mitte */
/* eine Verbindung für die ganze Seite */
const V = { net: null, st: "aus", von: null, lage: null, lT: 0, fl: null, lauf: 0, app: null };
const stand = (S) => (S.efHandy && typeof S.efHandy === "object" ? S.efHandy : (S.efHandy = { code: "", an: false }));
const melde = (st) => { V.st = st; if (V.fl && V.fl.handy) V.fl.handy.zeig(); };
const fertig = () => V.st === "da";
async function starten(app) {
  if (V.net || V.st === "start") return; V.app = app; const S = app.settings, H = stand(S), lauf = ++V.lauf; if (!H.code) { H.code = newCode(); store.set(KEYS.settings, S); } melde("start");
  try { const n = await NetSession.host("PC", { code: H.code }); if (lauf !== V.lauf) { n.close(); return; } V.net = n; n.on("peer", peer).on("msg", rein); melde("warte"); }
  catch (e) { if (lauf !== V.lauf) return; const x = String(e && e.message); melde(x === "https" ? "https" : x === "webrtc" ? "block" : "fehler"); if (V.st === "fehler") setTimeout(() => { if (lauf === V.lauf && !V.net) { V.st = "aus"; starten(app); } }, 6000); }
}
function peer(id, da) {
  const fl = V.fl; if (da) { if (V.von && V.von !== id) V.net.send({ t: "weg" }, false, V.von); V.von = id; V.lage = null; const S = V.app.settings, H = stand(S); if (!H.an) { H.an = true; store.set(KEYS.settings, S); } melde("da"); if (!(fl && fl.handy && fl.handy.offen)) V.app.toast(t("hyVerb"), 2600); if (fl && fl.handy) fl.handy.sT = 0; }
  else if (id === V.von) { V.von = null; V.lage = null; melde("warte"); V.app.toast(t("hyWeg"), 2600); }
}
function rein(id, m) { if (id !== V.von || !m) return; if (m.t === "a") { if (V.lage && m.n <= V.lage.n && V.lage.n - m.n < 500) return; const z = (v) => clamp(+v || 0, -1, 1); V.lage = { n: +m.n || 0, r: z(m.r), p: z(m.p), y: z(m.y) }; V.lT = performance.now(); } else if (V.fl && V.fl.handy) V.fl.handy.befehl(m); }
function trennen() { V.lauf++; if (V.net) { if (V.von) V.net.send({ t: "weg" }, false, V.von); const n = V.net; setTimeout(() => n.close(), 120); } V.net = null; V.von = null; V.lage = null; melde("aus"); }

export class HandyLenkrad {
  constructor(fl) { this.fl = fl; this.r = this.p = this.y = 0; this.sT = 0; V.fl = this.fl; this.knopf = fl.root.querySelector('[data-fp="handy"]'); this.feld = fl.root.querySelector(".ef-handy"); this.feld.addEventListener("click", (e) => { const b = e.target.closest("[data-hy]"); if (b) this.neu(b.getAttribute("data-hy") === "los"); }); const H = fl.app.settings.efHandy; if (H && H.an) starten(fl.app); this.zeig(); }
  get offen() { return !this.feld.hidden; }
  /* Seite im Pausenmenü */
  auf() { starten(this.fl.app); this.zeig(); }
  neu(los) { const S = this.fl.app.settings; trennen(); stand(S).code = newCode(); stand(S).an = false; store.set(KEYS.settings, S); if (los) this.fl.pauseTab(0); else starten(this.fl.app); this.zeig(); }
  link() { const s = /[?&]v=([^&]+)/.exec(import.meta.url), u = new URL("../handy.html", import.meta.url); return u.origin + u.pathname + (s ? "?" + s[1] : "") + "#" + stand(this.fl.app.settings).code + (PR.lang === "en" ? "-en" : ""); }
  zeig() {
    if (this.knopf) this.knopf.textContent = t(fertig() ? "hyAn" : "hyBtn"); const F = this.feld; if (!F || F.hidden) return; const st = V.st, da = st === "da", ok = da || st === "warte", code = stand(this.fl.app.settings).code;
    F.innerHTML = '<h3 class="ef-hyt">' + t("hyBtn") + '</h3><div class="ef-hyq' + (ok ? "" : " ef-hyw") + '">' + (ok ? qrSvg(this.link()) : "") + (da ? "<b>✓</b>" : "") + '</div><p class="ef-hys ef-hy' + (da ? "ok" : ok || st === "start" || st === "aus" ? "wa" : "no") + '"><i></i>' + t({ aus: "hyS0", start: "hyS0", warte: "hyS1", da: "hyS2", fehler: "hyS3", block: "hyS4", https: "hyS5" }[st]) + "</p>" + (ok ? '<p class="ef-hyc">Code <b>' + esc(code) + "</b></p>" : "") + '<p class="ef-dim">' + t("hyT1") + '</p><p class="ef-dim">' + t("hyT2") + '</p><div class="ef-hyb"><button data-hy="' + (da ? "los" : "neu") + '">' + t(da ? "hyLos" : "hyNeu") + '</button><button data-ptab="0">' + t("hyZur") + "</button></div>";
  }
  /* darf das Handy gerade an die Hebel? Nicht im Menü, zu Fuß, im Gang oder in der Wiederholung */
  frei() { const fl = this.fl; return !fl.menuAuf && !fl.crashed && !fl.rp && !fl.zs && !(fl.fuss && fl.fuss.an) && !(fl.inn && fl.inn.stumm()); }
  befehl(m) {
    const fl = this.fl, v = +m.v; if ((m.t === "zeit" || m.t === "wet") && fl.zeit.fest) { fl.app.toast(t("zeKarr"), 5000); return; } if (m.t === "zeit") { if (isFinite(v)) fl.zeit.setze(clamp(v, 0, 24)); return; } if (m.t === "wet") { if (m.v === "rnd") fl.wetter.zufall(); else if (v >= 0 && v <= 4) fl.wetter.waehle(v | 0); return; }
    if (m.t === "cam") { if (!fl.menuAuf && !fl.rp && !fl.zs && !(fl.fuss && fl.fuss.an)) fl.kamera(); return; } if (!this.frei() || (!isFinite(v) && m.t !== "ap")) return;
    if (m.t === "thr") { if (MP.mf.befehl("sperr")) return; fl.apAus(1); fl.thr = clamp(v, -1, 1); fl.revOk = fl.thr < 0; fl.idleHold = false; fl.hebel(); }
    else if (m.t === "fl") { const i = clamp(Math.round(v), 0, 4); if (!MP.mf.befehl("klappen", i)) { fl.flapI = i; fl.hebel(); } }
    else if (m.t === "sb") fl.luftbremse(v < 0 ? -1 : clamp(Math.round(v * 4) / 4, 0, 1)); else if (m.t === "ap") fl.apSetze(0);
  }
  /* Achsen setzen wie ein echtes Steuerhorn: Ausschlag = Ruder. frei wie bei der Maus: true = diese Achse gehört dem Handy (sonst Taste oder Autopilot) */
  steuern(dt, ctl, frei) {
    const L = V.lage, da = L && performance.now() - V.lT < ALT, k = Math.min(1, dt / 0.045), z = da ? L : { r: 0, p: 0, y: 0 }; if (!L && Math.abs(this.r) + Math.abs(this.p) + Math.abs(this.y) < 1e-3) { this.r = this.p = this.y = 0; return; } this.r += (z.r - this.r) * k; this.p += (z.p - this.p) * k; this.y += (z.y - this.y) * k; const r = (v) => (Math.abs(v) < 0.004 ? 0 : v);
    if (frei.r) ctl.roll = r(this.r); if (frei.n) ctl.pitch = r(this.p); if (frei.y) ctl.yaw = r(this.fl.air ? this.y : clamp(this.y + this.r, -1, 1));
  }
  update() {
    if (!V.net || !V.von) return; const n = performance.now(); if (n < this.sT) return; this.sT = n + 100; const fl = this.fl, r = (v, k) => Math.round(v * k) / k, ff = fl.fwdFlat || { x: 0, z: 1 };
    V.net.send({ t: "s", an: 1, l: PR.lang === "en" ? "en" : "de", nm: fl.d.name, th: r(fl.thr, 1e3), fi: fl.flapI, sb: fl.sbA ? -1 : fl.sbL, z: r(fl.zeit.zeit(), 1e3), we: fl.wetter.stufe(), wn: fl.wetter.btn.textContent, ias: Math.round((fl.Vair || 0) * 3.6 * Math.sqrt(fl.atm ? fl.atm.sigma : 1)), alt: Math.max(0, Math.round(fl.p.y - fl.M.cg[1])), hdg: Math.round(((Math.atan2(-ff.x, ff.z) * 180 / Math.PI) % 360 + 360) % 360), vs: r(fl.v.y, 10), bk: r(fl.bank || 0, 100), pt: r(fl.pitchA || 0, 100), ap: fl.ap ? fl.ap.m : 0, lu: fl.air ? 1 : 0, zu: this.frei() ? 0 : 1 }, true, V.von);
  }
  dispose() { if (V.fl === this.fl) { V.fl = null; if (V.net && V.von) V.net.send({ t: "s", an: 0, l: PR.lang === "en" ? "en" : "de" }, false, V.von); } }
}
export const HANDY_CSS = `
.ef-handy{align-items:stretch;text-align:left;overflow-y:auto;min-height:0}.ef-handy>*{flex:none}.ef-hyt{margin:2px 0 6px;color:#fff;font-size:16px}.ef-hyq{position:relative;width:min(232px,70vw,34vh);aspect-ratio:1;margin:0 auto;border-radius:12px;overflow:hidden;background:#fff}.ef-hyq svg{display:block;width:100%;height:100%}.ef-hyw{background:rgba(205,228,239,.08)}.ef-hyq b{position:absolute;inset:0;display:grid;place-items:center;font-size:96px;color:#1E7A3C;background:rgba(255,255,255,.86)}
.ef-hys{display:flex;align-items:center;justify-content:center;gap:8px;margin:10px 0 0;color:#fff;font-weight:700;font-size:14px;text-align:center}.ef-hys i{flex:0 0 9px;height:9px;border-radius:50%;background:#F2B391}.ef-hyok i{background:#5FD884}.ef-hyno i{background:#ED6A5E}.ef-hyc{margin:2px 0 6px;text-align:center;color:#C3CEDB;font-size:13px}.ef-hyc b{color:#fff;letter-spacing:.12em;font-size:15px}
.ef-handy .ef-dim{margin:4px 0;font-size:13px;line-height:1.4}.ef-hyb{display:flex;gap:7px;margin-top:8px}.ef-hyb button{flex:1}
`;
