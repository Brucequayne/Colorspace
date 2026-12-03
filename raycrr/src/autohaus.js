// ===== autohaus.js · Auto kaufen (seit v0.31.2): Dialog am platzierten Auto (Map-Editor → Objekte → Autos) =====
// Zeigt Preis, ein paar Eckdaten und die Lackfarben aus spielautos.js. Gekaufte Autos stehen im Spielstand unter save.autos = [{ id, l, t }].
// Fahren mit dem eigenen Auto im Spiel kommt später.
import { t, L2, addTexts, el, esc, tl } from "rc/core.js";
import { save, persist, geld, euro, zahlen } from "rc/save.js";
import { spielAuto, farbName, lackiert } from "rc/spielautos.js";
import { peakPS } from "rc/car.js";
import { tick } from "rc/sound.js";

addTexts({
  ahTitle: L2("Autohaus", "Car dealer"), ahPrompt: L2("{n} kaufen · {p} · {s}", "Buy {n} · {p} · {s}"), ahDrive: L2("In {n} einsteigen", "Get into {n}"),
  ahPick: L2("Dein Auto steht auf dem Abholplatz vor dem Autohaus.", "Your car is waiting on the pick-up spot in front of the dealership."), ahPickNo: L2("Dein Auto steht neben dir.", "Your car is parked next to you."), ahLack: L2("Lackfarbe", "Paint"),
  ahBuy: L2("Kaufen für {p}", "Buy for {p}"), ahPoor: L2("Dafür reicht dein Geld nicht.", "You don't have enough money."), ahBought: L2("Gekauft: {n} in {f}", "Bought: {n} in {f}"),
  ahHave: L2("Du besitzt: {l}", "You own: {l}"), ahLater: L2("Gekaufte Autos stehen auf dem Abholplatz. E am Auto = einsteigen.", "Bought cars wait on the pick-up spot. E at the car = get in."),
  ahClose: L2("Schließen", "Close"), ahMoney: L2("Dein Geld: {e}", "Your money: {e}"),
  ahPS: L2("Leistung", "Power"), ahKg: L2("Gewicht", "Weight"), ahDrv: L2("Antrieb", "Drive"), ahTank: L2("Tank", "Fuel tank"), ahAkku: L2("Akku", "Battery"),
});
const DRV = { rwd: L2("Heck", "RWD"), fwd: L2("Front", "FWD"), awd: L2("Allrad", "AWD") };
export const meineAutos = () => save().autos || [];
export function autoDef(c) { const A = spielAuto(c.id); return A ? lackiert(A, c.l) : null; }

export class Autohaus {
  constructor(app, onBuy, world, wo) { this.app = app; this.onBuy = onBuy; this.world = world; this.wo = wo; this.panel = null; }
  get open() { return !!this.panel; }
  show(id, lack, pos) {
    this.hide(); this.A = spielAuto(id); if (!this.A) return; this.l = lack || 0; this.pos = pos || null;
    this.panel = el("div", "rc-music rc-ah", ""); this.app.ui.appendChild(this.panel); this.draw();
    this.panel.addEventListener("click", (e) => {
      const f = e.target.closest("[data-ahl]"); if (f) { this.l = +f.getAttribute("data-ahl"); this.draw(); return; }
      if (e.target.closest("[data-ahbuy]")) { this.buy(); return; }
      if (e.target.closest("[data-ahx]")) this.hide();
    });
  }
  draw() {
    const A = this.A, d = A.def, mine = meineAutos().filter((x) => x.id === A.id), row = (a, b) => "<div><span>" + a + "</span><b>" + b + "</b></div>";
    this.panel.innerHTML = '<div class="rc-mbox2"><h3>' + esc(d.name) + ' <small class="rc-dim">' + t("ahTitle") + "</small></h3>" +
      '<p class="rc-now">' + t("ahMoney").replace("{e}", euro(geld())) + "</p>" +
      '<div class="rc-ahdat">' + row(t("ahPS"), Math.round(peakPS(d)) + " PS") + row(t("ahKg"), d.mass + " kg") + row(t("ahDrv"), tl(DRV[d.drive] || DRV.rwd)) + row(t(d.elektro ? "ahAkku" : "ahTank"), d.elektro ? d.akku + " kWh" : d.tank + " l") + "</div>" +
      "<h4>" + t("ahLack") + ": " + esc(farbName(A, this.l)) + '</h4><div class="rc-lack">' + A.farben.map((f, i) => '<button data-ahl="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + (i === this.l) + '" style="background:' + f[1] + '"></button>').join("") + "</div>" +
      (mine.length ? '<p class="rc-dim">' + esc(t("ahHave").replace("{l}", mine.map((x) => d.name + " (" + farbName(A, x.l) + ")").join(", "))) + "<br>" + t("ahLater") + "</p>" : "") +
      '<div class="rc-btns"><button class="rc-pri" data-ahbuy="1"' + (geld() < A.preis ? " disabled" : "") + ">" + t("ahBuy").replace("{p}", euro(A.preis)) + '</button><button data-ahx="1">' + t("ahClose") + "</button></div></div>";
  }
  buy() {
    const A = this.A; if (geld() < A.preis) { this.app.toast(t("ahPoor")); return; }
    const s = save(); s.autos = s.autos || []; const pos = this.abholen(); s.autos.push({ id: A.id, l: this.l, t: Date.now(), pos: pos });
    zahlen("auto", A.preis, A.def.name + " (" + farbName(A, this.l) + ")"); persist(); tick(3);
    this.app.toast(t("ahBought").replace("{n}", A.def.name).replace("{f}", farbName(A, this.l))); this.app.toast(t(pos.abhol ? "ahPick" : "ahPickNo")); this.hide(); if (this.onBuy) this.onBuy(A.preis);
  }
  /* Abholplatz des Autohauses, in dem das Auto steht (nächster Abholplatz bis 80 m); ein dort geparktes eigenes Auto rückt 3,2 m zur Seite */
  abholen() {
    const W = this.world, P = this.pos || (this.wo ? this.wo() : { x: 0, z: 0 }); let best = null, bd = 80;
    if (W) W.houses.forEach((h) => { if (h.anker) h.anker(true).forEach((q) => { const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd) { bd = d; best = q; } }); });
    if (!best) { const p = this.wo ? this.wo() : P; return { x: p.x + 2.5, z: p.z, y: p.y || 0, a: 0, abhol: false }; }
    meineAutos().forEach((c) => { if (c.pos && Math.hypot(c.pos.x - best.x, c.pos.z - best.z) < 2.5) { const a = best.a * Math.PI / 180; c.pos.x += Math.cos(a) * 3.2; c.pos.z -= Math.sin(a) * 3.2; } });
    return { x: Math.round(best.x * 100) / 100, z: Math.round(best.z * 100) / 100, y: Math.round(best.y * 100) / 100, a: Math.round(best.a * 10) / 10, abhol: true };
  }
  hide() { if (this.panel) { this.panel.remove(); this.panel = null; } }
  dispose() { this.hide(); }
}
