// ===== autohaus.js · Auto kaufen (seit v0.31.2): Dialog am platzierten Auto (Map-Editor → Objekte → Autos) =====
// Zeigt Preis, ein paar Eckdaten und die Lackfarben aus spielautos.js. Gekaufte Autos stehen im Spielstand unter save.autos = [{ id, l, t }].
// Fahren mit dem eigenen Auto im Spiel kommt später.
import { t, L2, addTexts, el, esc, tl } from "le/core.js";
import { save, persist, geld, euro, zahlen } from "le/save.js";
import { spielAuto, farbName } from "le/spielautos.js";
import { peakPS } from "le/car.js";
import { tick } from "le/sound.js";

addTexts({
  ahTitle: L2("Autohaus", "Car dealer"), ahPrompt: L2("{n} ansehen · {p}", "View {n} · {p}"), ahLack: L2("Lackfarbe", "Paint"),
  ahBuy: L2("Kaufen für {p}", "Buy for {p}"), ahPoor: L2("Dafür reicht dein Geld nicht.", "You don't have enough money."), ahBought: L2("Gekauft: {n} in {f}", "Bought: {n} in {f}"),
  ahHave: L2("Du besitzt: {l}", "You own: {l}"), ahLater: L2("Fahren mit deinem eigenen Auto kommt in einem späteren Update.", "Driving your own car comes in a later update."),
  ahClose: L2("Schließen", "Close"), ahMoney: L2("Dein Geld: {e}", "Your money: {e}"),
  ahPS: L2("Leistung", "Power"), ahKg: L2("Gewicht", "Weight"), ahDrv: L2("Antrieb", "Drive"), ahTank: L2("Tank", "Fuel tank"), ahAkku: L2("Akku", "Battery"),
});
const DRV = { rwd: L2("Heck", "RWD"), fwd: L2("Front", "FWD"), awd: L2("Allrad", "AWD") };
export const meineAutos = () => save().autos || [];

export class Autohaus {
  constructor(app, onBuy) { this.app = app; this.onBuy = onBuy; this.panel = null; }
  get open() { return !!this.panel; }
  show(id, lack) {
    this.hide(); this.A = spielAuto(id); if (!this.A) return; this.l = lack || 0;
    this.panel = el("div", "le-music le-ah", ""); this.app.ui.appendChild(this.panel); this.draw();
    this.panel.addEventListener("click", (e) => {
      const f = e.target.closest("[data-ahl]"); if (f) { this.l = +f.getAttribute("data-ahl"); this.draw(); return; }
      if (e.target.closest("[data-ahbuy]")) { this.buy(); return; }
      if (e.target.closest("[data-ahx]")) this.hide();
    });
  }
  draw() {
    const A = this.A, d = A.def, mine = meineAutos().filter((x) => x.id === A.id), row = (a, b) => "<div><span>" + a + "</span><b>" + b + "</b></div>";
    this.panel.innerHTML = '<div class="le-mbox2"><h3>' + esc(d.name) + ' <small class="le-dim">' + t("ahTitle") + "</small></h3>" +
      '<p class="le-now">' + t("ahMoney").replace("{e}", euro(geld())) + "</p>" +
      '<div class="le-ahdat">' + row(t("ahPS"), Math.round(peakPS(d)) + " PS") + row(t("ahKg"), d.mass + " kg") + row(t("ahDrv"), tl(DRV[d.drive] || DRV.rwd)) + row(t(d.elektro ? "ahAkku" : "ahTank"), d.elektro ? d.akku + " kWh" : d.tank + " l") + "</div>" +
      "<h4>" + t("ahLack") + ": " + esc(farbName(A, this.l)) + '</h4><div class="le-lack">' + A.farben.map((f, i) => '<button data-ahl="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + (i === this.l) + '" style="background:' + f[1] + '"></button>').join("") + "</div>" +
      (mine.length ? '<p class="le-dim">' + esc(t("ahHave").replace("{l}", mine.map((x) => d.name + " (" + farbName(A, x.l) + ")").join(", "))) + "<br>" + t("ahLater") + "</p>" : "") +
      '<div class="le-btns"><button class="le-pri" data-ahbuy="1"' + (geld() < A.preis ? " disabled" : "") + ">" + t("ahBuy").replace("{p}", euro(A.preis)) + '</button><button data-ahx="1">' + t("ahClose") + "</button></div></div>";
  }
  buy() {
    const A = this.A; if (geld() < A.preis) { this.app.toast(t("ahPoor")); return; }
    const s = save(); s.autos = s.autos || []; s.autos.push({ id: A.id, l: this.l, t: Date.now() });
    zahlen("auto", A.preis, A.def.name + " (" + farbName(A, this.l) + ")"); persist(); tick(3);
    this.app.toast(t("ahBought").replace("{n}", A.def.name).replace("{f}", farbName(A, this.l))); this.draw(); if (this.onBuy) this.onBuy(A.preis);
  }
  hide() { if (this.panel) { this.panel.remove(); this.panel = null; } }
  dispose() { this.hide(); }
}
