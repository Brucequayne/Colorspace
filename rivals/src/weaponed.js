// ===== weaponed.js · Waffen-Editor: Stats und Grundwerte einstellen, Vorschau des Modells, Export/Import =====
// Die vier Haupt-Stats (Mobilität, Präzision, Kontrolle, Handhabung) und was sie im Spiel bedeuten (abgeleitete Werte live daneben).
// Gespeichert im Browser (rivals-weapons-v1). Export als Rivals_Waffe_<Name>.json → Claude baut sie als Standard ein.
// Später: Modell (Noahs Datei) und Sounds je Waffe – die Felder model/sounds sind vorgesehen.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, RIV, clamp, download, uid } from "riv/core.js";
import { BASE_WEAPONS, STATS, weaponList, saveWeapons, derive, buildModel, damageAt, WEAPON_FORMAT } from "riv/weapons.js";

addTexts({
  wTitle: L2("Waffen-Editor", "Weapon editor"), wBack: L2("Menü", "Menu"), wNew: L2("Neue Waffe", "New weapon"), wDup: L2("Kopie", "Copy"), wDel: L2("Löschen", "Delete"), wReset: L2("Standard", "Default"),
  wExport: L2("Exportieren", "Export"), wImport: L2("Importieren …", "Import …"), wTry: L2("Im Training testen", "Test in training"), wName: L2("Name", "Name"),
  wMain: L2("Haupt-Stats", "Main stats"), wBase: L2("Grundwerte", "Base values"), wDerived: L2("Das bedeutet im Spiel", "In game this means"),
  wDmg: L2("Schaden (Körper)", "Damage (body)"), wHead: L2("Kopf-Faktor", "Head multiplier"), wRpm: L2("Feuerrate", "Fire rate"), wMag: L2("Magazin", "Magazine"), wRes: L2("Reserve", "Reserve"), wRel: L2("Nachladezeit (Basis)", "Reload time (base)"),
  wNear: L2("Voller Schaden bis", "Full damage up to"), wFar: L2("Mindestschaden ab", "Minimum damage from"), wMin: L2("Mindestschaden", "Minimum damage"), wZoom: L2("Zoom im Visier", "Aim zoom"),
  wMode: L2("Feuermodus", "Fire mode"), wAuto: L2("Automatisch", "Automatic"), wSemi: L2("Einzelschuss", "Semi-auto"), wHand: L2("Haltung", "Grip"), wOne: L2("Einhändig (volles Klettern)", "One-handed (full climbing)"), wTwo: L2("Zweihändig (kein Klettern)", "Two-handed (no climbing)"),
  wCls: L2("Modell (Platzhalter)", "Model (placeholder)"), wSlot: L2("Platz", "Slot"), wPrim: L2("Primär", "Primary"), wSec: L2("Sekundär", "Secondary"),
  dMove: L2("Lauftempo", "Move speed"), dAdsMove: L2("Tempo im Visier", "Speed aiming"), dHip: L2("Streuung Hüfte", "Hip spread"), dAds: L2("Streuung Visier", "ADS spread"), dMovePen: L2("+ in Bewegung", "+ moving"),
  dBloom: L2("Aufblähen je Schuss", "Bloom per shot"), dKick: L2("Hochziehen je Schuss", "Climb per shot"), dSide: L2("Verziehen zur Seite", "Sideways drift"), dRec: L2("Rückkehr", "Recovery"),
  dAdsT: L2("Zeit ins Visier", "Time to aim"), dRel: L2("Nachladen", "Reload"), dSwap: L2("Waffenwechsel", "Weapon swap"), dSpr: L2("Schuss nach Sprint", "Shot after sprint"), dTtk: L2("Zeit bis Abschuss (Körper, nah)", "Time to kill (body, close)"),
  wSaved: L2("Gespeichert", "Saved"), wBad: L2("Das ist keine Rivals-Waffe.", "This is not a Rivals weapon."), wDelQ: L2("Diese Waffe löschen?", "Delete this weapon?"), wBaseNote: L2("Eingebaute Waffe: Änderungen gelten in deinem Browser. Mit „Standard“ zurück auf den Auslieferungszustand.", "Built-in weapon: changes apply in your browser. “Default” restores the shipped values.")
});

export class WeaponEd {
  constructor(app) {
    this.app = app; this.engine = app.engine; this.list = weaponList(); this.sel = this.list[0].id;
    const E = this.engine; app.world.helpers.visible = false;
    this.stage = new THREE.Group(); E.scene.add(this.stage);
    this.ang = 0.6; this.build(); this.pick(this.sel);
  }
  get W() { return this.list.find((w) => w.id === this.sel) || this.list[0]; }
  $(s) { return this.root.querySelector(s); }
  build() {
    this.root = el("div", "rv-we", '<div class="rv-wehead"><b>' + t("wTitle") + '</b><div id="rv-welist" class="rv-wsel"></div><i class="rv-sp"></i><button data-w="new">+ ' + t("wNew") + '</button><button data-w="dup">' + t("wDup") + '</button><button data-w="export">⬇ ' + t("wExport") + '</button><button data-w="import">⬆ ' + t("wImport") + '</button><button data-w="try" class="rv-pri">' + t("wTry") + '</button><button data-w="back">' + t("wBack") + '</button></div>' +
      '<div class="rv-webody" id="rv-webody"></div><input type="file" id="rv-wefile" accept=".json" hidden>');
    this.app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.root.addEventListener("input", (e) => this.input(e));
    this.root.addEventListener("change", (e) => this.input(e, true));
    this.$("#rv-wefile").addEventListener("change", (e) => this.importFile(e.target));
  }
  pick(id) {
    this.sel = id; this.render();
    this.stage.clear(); this.model = buildModel(this.W); this.model.scale.setScalar(4); this.stage.add(this.model);
  }
  render() {
    const W = this.W, D = derive(W), isBase = BASE_WEAPONS.some((b) => b.id === W.id);
    this.$("#rv-welist").innerHTML = this.list.map((w) => '<button data-pick="' + esc(w.id) + '" aria-pressed="' + (w.id === this.sel) + '">' + esc(w.name) + "</button>").join("");
    const sl = (k, lab, a, b, st, u, v) => '<label class="rv-l">' + t(lab) + ' <em id="rv-wv-' + k + '">' + fmt(v == null ? W[k] : v, st) + (u || "") + '</em></label><input type="range" data-wk="' + k + '" data-u="' + (u || "") + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + (v == null ? W[k] : v) + '">';
    const seg = (k, opts) => '<div class="rv-seg">' + opts.map((o) => '<button data-wseg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(W[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    const ttk = Math.max(1, Math.ceil(100 / Math.max(1, W.dmg))), ttkS = (ttk - 1) * D.interval;
    const dv = [["dMove", Math.round(D.moveK * 100) + " %"], ["dAdsMove", Math.round(D.adsMoveK * 100) + " %"], ["dHip", D.hip.toFixed(2) + "°"], ["dAds", D.ads.toFixed(2) + "°"], ["dMovePen", D.movePen.toFixed(2) + "°"],
      ["dBloom", D.bloom.toFixed(2) + "° (max " + D.bloomMax.toFixed(1) + "°)"], ["dKick", D.kick.toFixed(2) + "°"], ["dSide", D.kickSide.toFixed(2) + "°"], ["dRec", D.recover.toFixed(1) + " °/s"],
      ["dAdsT", D.adsTime.toFixed(2) + " s"], ["dRel", D.reload.toFixed(2) + " s"], ["dSwap", D.swap.toFixed(2) + " s"], ["dSpr", D.sprintOut.toFixed(2) + " s"], ["dTtk", ttk + " × · " + ttkS.toFixed(2) + " s"]];
    this.$("#rv-webody").innerHTML = '<div class="rv-wecol"><label class="rv-l">' + t("wName") + '</label><input type="text" maxlength="24" data-wk="name" value="' + esc(W.name) + '">' +
      "<h3>" + t("wMain") + "</h3>" + STATS.map((s) => '<div class="rv-westat">' + sl(s.k, RIV.lang === "en" ? s.en : s.de, 1, 100, 1, " %") + '<p class="rv-dim">' + esc(RIV.lang === "en" ? s.hint[1] : s.hint[0]) + "</p></div>").join("") +
      (isBase ? '<p class="rv-dim">' + t("wBaseNote") + '</p><button data-w="reset">' + t("wReset") + "</button>" : '<button data-w="del">' + t("wDel") + "</button>") + "</div>" +
      '<div class="rv-wecol"><h3>' + t("wBase") + "</h3>" + sl("dmg", "wDmg", 1, 150, 1, "") + sl("head", "wHead", 1, 4, 0.05, "×") + sl("rpm", "wRpm", 30, 1400, 10, " /min") + sl("mag", "wMag", 1, 100, 1, "") + sl("reserve", "wRes", 0, 400, 1, "") + sl("reload", "wRel", 0.4, 5, 0.05, " s") +
      sl("near", "wNear", 1, 150, 1, " m") + sl("far", "wFar", 2, 250, 1, " m") + sl("minDmg", "wMin", 5, 100, 1, " %") + sl("zoom", "wZoom", 1, 4, 0.05, "×") +
      '<label class="rv-l">' + t("wMode") + "</label>" + seg("mode", [["auto", "wAuto"], ["semi", "wSemi"]]) + '<label class="rv-l">' + t("wHand") + "</label>" + seg("oneHand", [[true, "wOne"], [false, "wTwo"]]) +
      '<label class="rv-l">' + t("wSlot") + "</label>" + seg("slot", [["primary", "wPrim"], ["secondary", "wSec"]]) + '<label class="rv-l">' + t("wCls") + '</label><div class="rv-seg"><button data-wseg="cls" data-v="pistol" aria-pressed="' + (W.cls === "pistol") + '">Pistole</button><button data-wseg="cls" data-v="smg" aria-pressed="' + (W.cls === "smg") + '">MP</button></div></div>' +
      '<div class="rv-wecol rv-wedv"><h3>' + t("wDerived") + "</h3>" + dv.map((d) => '<div class="rv-dv"><span>' + t(d[0]) + "</span><b>" + d[1] + "</b></div>").join("") +
      '<div class="rv-fall"><canvas id="rv-wefall" width="300" height="90"></canvas></div></div>';
    this.drawFall();
  }
  drawFall() {
    const c = this.$("#rv-wefall"); if (!c) return; const g = c.getContext("2d"), W = this.W, mx = Math.max(60, W.far * 1.25);
    g.fillStyle = "#0E0F11"; g.fillRect(0, 0, 300, 90); g.strokeStyle = "#E2621B"; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= 300; x++) { const d = x / 300 * mx, y = 80 - damageAt(W, d, false) / Math.max(1, W.dmg) * 66; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke(); g.fillStyle = "#8A8E96"; g.font = "11px system-ui"; g.fillText("0 m", 2, 88); g.fillText(Math.round(mx) + " m", 262, 88); g.fillText(W.dmg + " → " + Math.round(W.dmg * W.minDmg / 100), 6, 12);
  }
  save() { saveWeapons(this.list.map((w) => Object.assign({}, w))); }
  input(e, done) {
    const r = e.target, k = r.dataset.wk; if (!k) return; const W = this.W;
    if (k === "name") { W.name = r.value.slice(0, 24) || "Waffe"; if (done) { this.save(); this.render(); } return; }
    W[k] = +r.value; const out = this.$("#rv-wv-" + k); if (out) out.textContent = fmt(+r.value, +r.step) + (r.dataset.u || "");
    if (k === "near" && W.far < W.near + 1) W.far = W.near + 1;
    this.save(); if (done) this.render(); else { clearTimeout(this.rt); this.rt = setTimeout(() => this.renderDerived(), 60); }
  }
  renderDerived() { const st = this.$("#rv-webody").scrollTop; const a = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.wk : null; if (a) return; this.render(); this.$("#rv-webody").scrollTop = st; }
  click(e) {
    const b = e.target.closest("button"); if (!b) return; const W = this.W;
    if (b.dataset.pick) { this.pick(b.dataset.pick); return; }
    if (b.dataset.wseg) { const raw = b.dataset.v; W[b.dataset.wseg] = raw === "true" ? true : raw === "false" ? false : raw; this.save(); this.render(); if (b.dataset.wseg === "cls") this.pick(W.id); return; }
    const a = b.dataset.w;
    if (a === "back") this.app.go("menu", { tab: "loadout" });
    else if (a === "new" || a === "dup") { const src = a === "new" ? BASE_WEAPONS[0] : W, n = Object.assign({}, src, { id: "w" + uid(), name: (a === "new" ? t("wNew") : W.name + " 2") }); this.list.push(n); this.save(); this.pick(n.id); }
    else if (a === "del") { if (confirm(t("wDelQ"))) { this.list = this.list.filter((x) => x.id !== W.id); this.save(); this.pick(this.list[0].id); } }
    else if (a === "reset") { const B = BASE_WEAPONS.find((x) => x.id === W.id); if (B) { Object.assign(W, B); this.save(); this.pick(W.id); } }
    else if (a === "export") { const o = Object.assign({ format: WEAPON_FORMAT, v: 1, exportiert: new Date().toISOString(), version: RIV.VERSION }, W); download("Rivals_Waffe_" + (W.name || "Waffe").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".json", JSON.stringify(o, null, 1)); }
    else if (a === "import") this.$("#rv-wefile").click();
    else if (a === "try") { this.save(); this.app.startGame({ kind: "training", map: "testarena", bots: 4 }); }
  }
  importFile(inp) {
    const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { let o = null; try { o = JSON.parse(String(r.result)); } catch (x) {} if (!o || o.format !== WEAPON_FORMAT || !o.id) { this.app.toast(t("wBad")); return; } delete o.format; delete o.exportiert; delete o.version; const i = this.list.findIndex((w) => w.id === o.id); if (i >= 0) this.list[i] = Object.assign({}, this.list[i], o); else this.list.push(o); this.save(); this.pick(o.id); };
    r.readAsText(f); inp.value = "";
  }
  key(e) { if (e.code === "Escape") { this.app.go("menu", { tab: "loadout" }); return true; } return false; }
  update(dt) {
    this.ang += dt * 0.5; const cam = this.engine.camera;
    cam.position.set(Math.sin(this.ang) * 2.4 + 0.0, 1.9, Math.cos(this.ang) * 2.4); cam.lookAt(0, 1.4, 0); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
    this.stage.position.set(-0.9, 1.4, 0);
    this.engine.focus(new THREE.Vector3(0, 0, 0));
  }
  dispose() { this.engine.scene.remove(this.stage); this.stage.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.root.remove(); }
}
function fmt(v, st) { const d = st >= 1 ? 0 : st >= 0.1 ? 1 : 2; return (+v).toFixed(d).replace(".", RIV.lang === "de" ? "," : "."); }
window.RV_EDCSS = (window.RV_EDCSS || "") + `
.rv-we{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none!important}.rv-we>*{pointer-events:auto}
.rv-wehead{display:flex;align-items:center;gap:6px;padding:10px 14px;background:rgba(14,15,17,.9);border-bottom:1px solid #2E3035;flex-wrap:wrap}.rv-wehead b{font-size:15px;margin-right:8px}.rv-wehead .rv-wsel{margin:0}
.rv-webody{display:flex;gap:12px;padding:12px 14px;overflow-y:auto;max-height:calc(100% - 60px);align-self:flex-end;width:min(1060px,100%);pointer-events:auto}
.rv-wecol{flex:1 1 300px;background:rgba(14,15,17,.92);border:1px solid #26282C;padding:12px 14px;display:flex;flex-direction:column}.rv-wecol h3{margin:4px 0 4px;font-size:14px;color:#fff}
.rv-westat p{margin:0 0 6px;font-size:11px}.rv-dv{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #1F2124}.rv-dv span{color:#A9ACB2}.rv-fall{margin-top:10px}.rv-fall canvas{width:100%;border:1px solid #26282C}
`;
