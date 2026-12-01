// ===== shop.js · Supermarkt-Regale (seit v0.17): an Gefriertruhe, Obst-/Gemüseregal und Warenregal mit E einkaufen =====
// Welche Ware wo liegt, steht beim Gegenstand in items.js: laden ("tiefkuehl" | "obst" | "allg") und preis (€).
// Bezahlt wird vom Spielerkonto (geld), die Ware kommt ins Inventar. Umschalt + Klick kauft 5 Stück.
import { t, addTexts, L2, tl, el, esc, PR } from "le/core.js";
import { ITEMS, give } from "le/items.js";
import "le/kleidung.js";   // legt die Kleidungsartikel an (seit v0.21)
import { geld, addGeld, euro, zahlen } from "le/save.js";
import { tick } from "le/sound.js";
import { W, moebelIco, moebelName } from "le/wohnung.js";
import { persist } from "le/save.js";

export const LADEN = {
  tiefkuehl: { n: L2("Gefriertruhe", "Chest freezer"), leer: L2("Die Truhe ist noch leer – Tiefkühlware kommt in einem der nächsten Updates.", "The freezer is still empty – frozen food is coming in a future update.") },
  obst: { n: L2("Obst & Gemüse", "Fruit & vegetables"), leer: L2("Noch kein Obst und Gemüse – kommt bald.", "No fruit and vegetables yet – coming soon.") },
  allg: { n: L2("Supermarktregal", "Supermarket shelf"), leer: L2("Das Regal ist noch leer – weitere Waren kommen bald.", "The shelf is still empty – more goods are coming soon.") },
  // Klamottenladen (seit v0.21): Kleidung aus kleidung.js
  "kl-acc": { n: L2("Mützen, Kappen & Schals", "Hats, caps & scarves"), leer: L2("Noch leer.", "Still empty.") },
  "kl-pulli": { n: L2("Pullis", "Jumpers"), leer: L2("Noch leer.", "Still empty.") },
  "kl-mantel": { n: L2("Mäntel & Jacken", "Coats & jackets"), leer: L2("Noch leer.", "Still empty.") },
  "kl-hose": { n: L2("Hosen", "Trousers"), leer: L2("Noch leer.", "Still empty.") },
  "kl-schuhe": { n: L2("Schuhe", "Shoes"), leer: L2("Noch leer.", "Still empty.") },
  // Möbelhaus (seit v0.27): Möbel kommen ins Wohnungs-Lager (Laptop → Wohnung einrichten), nicht ins Inventar
  "mo-wohnen": { n: L2("Wohnzimmer", "Living room"), leer: L2("Noch leer.", "Still empty.") },
  "mo-schlaf": { n: L2("Schlafen & Arbeiten", "Bedroom & study"), leer: L2("Noch leer.", "Still empty.") },
  "mo-kueche": { n: L2("Küche & Bad", "Kitchen & bath"), leer: L2("Noch leer.", "Still empty.") },
  "mo-deko": { n: L2("Deko", "Decor"), leer: L2("Noch leer.", "Still empty.") }
};
// Möbel im Möbelhaus: Abteilung → [Bauteil, Preis €]. Neue Möbel hier eintragen.
export const MOEBEL = {
  "mo-wohnen": [["couch-braun", 2400], ["couch-gruen", 2400], ["sofa", 1800], ["fernseher", 2200], ["tisch", 500], ["stuhl", 250], ["teppich", 350], ["lampe", 200]],
  "mo-schlaf": [["bett", 1500], ["schrank", 1200], ["regal", 600], ["schreibtisch", 900], ["stuhl", 250]],
  "mo-kueche": [["kuehlschrank", 1400], ["waschmaschine", 1600], ["badewanne", 2000]],
  "mo-deko": [["pflanze", 120], ["ghettoblaster", 700], ["lampe", 200], ["teppich", 350]]
};
addTexts({
  sMoney: L2("Dein Geld: {e}", "Your money: {e}"), sBuy: L2("Kaufen", "Buy"), sClose: L2("Schließen (E)", "Close (E)"), sBought: L2("Gekauft: {n}", "Bought: {n}"),
  sPoor: L2("Dafür reicht dein Geld nicht.", "You can't afford that."), sFull: L2("Dein Inventar ist voll.", "Your inventory is full."),
  sHint: L2("Umschalt + Klick kauft 5 Stück · E oder Esc schließt", "Shift + click buys 5 · E or Esc closes"),
  sMoebel: L2("Gekaufte Möbel kommen ins Lager. Aufstellen: am Laptop → Wohnung einrichten.", "Furniture you buy goes into storage. Set it up: laptop → furnish your home."),
  sStored: L2("Gekauft: {n} · liegt im Lager (Laptop → Wohnung einrichten)", "Bought: {n} · in storage (laptop → furnish your home)"), sHave: L2("im Lager: {n}", "in storage: {n}")
});
export const waren = (tag) => Object.keys(ITEMS).filter((k) => ITEMS[k].laden === tag && ITEMS[k].preis > 0);

export class Shop {
  constructor(app, onBuy) { this.app = app; this.onBuy = onBuy; this.panel = null; this.tag = null; }
  get open() { return !!this.panel; }
  show(tag) {
    this.hide(); this.tag = LADEN[tag] ? tag : "allg";
    this.panel = el("div", "le-music le-shop", ""); this.app.ui.appendChild(this.panel); this.draw();
    this.panel.addEventListener("click", (e) => {
      const b = e.target.closest("[data-buy]"); if (b) { this.buy(b.getAttribute("data-buy"), e.shiftKey ? 5 : 1); return; }
      if (e.target.closest("[data-sx]")) this.hide();
    });
  }
  draw() {
    if (MOEBEL[this.tag]) { this.drawMoebel(); return; }
    const L = LADEN[this.tag], W = waren(this.tag), g = geld();
    this.panel.innerHTML = '<div class="le-mbox2"><h3>' + esc(tl(L.n)) + '</h3><p class="le-now">' + t("sMoney").replace("{e}", euro(g)) + "</p>" +
      (W.length ? '<div class="le-cds">' + W.map((k) => { const it = ITEMS[k]; return '<div class="le-cd">' + it.ico + "<span><b>" + esc(tl(it.n)) + "</b><small>" + esc(it.d ? tl(it.d) : "") + (it.satt ? " · " + (PR.lang === "en" ? "+" + Math.round(it.satt * 100) + " % against hunger" : "+" + Math.round(it.satt * 100) + " % gegen Hunger") : "") + '</small></span><button class="le-pri" data-buy="' + k + '"' + (g < it.preis ? " disabled" : "") + ">" + t("sBuy") + " · " + euro(it.preis) + "</button></div>"; }).join("") + '</div><p class="le-dim">' + t("sHint") + "</p>" : '<p class="le-dim">' + esc(tl(L.leer)) + "</p>") +
      '<div class="le-btns"><button data-sx="1">' + t("sClose") + "</button></div></div>";
  }
  // Möbelhaus (seit v0.27)
  drawMoebel() {
    const L = LADEN[this.tag], g = geld(), lag = W().lager;
    this.panel.innerHTML = '<div class="le-mbox2"><h3>' + esc(tl(L.n)) + '</h3><p class="le-now">' + t("sMoney").replace("{e}", euro(g)) + '</p><p class="le-dim">' + t("sMoebel") + "</p>" +
      '<div class="le-cds">' + MOEBEL[this.tag].map((m) => { const n = lag.filter((x) => x.id === m[0]).length; return '<div class="le-cd">' + moebelIco(m[0]) + "<span><b>" + esc(moebelName(m[0])) + "</b><small>" + (n ? esc(t("sHave").replace("{n}", n)) : "&nbsp;") + "</small></span><button class=\"le-pri\" data-buy=\"" + m[0] + "\"" + (g < m[1] ? " disabled" : "") + ">" + t("sBuy") + " · " + euro(m[1]) + "</button></div>"; }).join("") + "</div>" +
      '<p class="le-dim">' + t("sHint") + '</p><div class="le-btns"><button data-sx="1">' + t("sClose") + "</button></div></div>";
  }
  buyMoebel(id, n) {
    const m = MOEBEL[this.tag].find((x) => x[0] === id); if (!m) return;
    const k = Math.min(n, Math.floor(geld() / m[1])); if (k < 1) { this.app.toast(t("sPoor")); return; }
    const w = W(); for (let i = 0; i < k; i++) w.lager.push({ id: id, uid: w.next++ });
    zahlen("moebel", k * m[1], (k > 1 ? k + " × " : "") + moebelName(id)); persist(); tick(2); this.app.toast(t("sStored").replace("{n}", (k > 1 ? k + " × " : "") + moebelName(id)));
    this.draw(); if (this.onBuy) this.onBuy(k * m[1]);
  }
  buy(id, n) {
    if (MOEBEL[this.tag]) { this.buyMoebel(id, n); return; }
    const it = ITEMS[id]; if (!it) return;
    const k = Math.min(n, Math.floor(geld() / it.preis)); if (k < 1) { this.app.toast(t("sPoor")); return; }
    const got = give(id, k); if (!got) { this.app.toast(t("sFull")); return; }
    zahlen(it.kind === "kleidung" ? "kleidung" : it.kind === "essen" ? "essen" : "sonst", got * it.preis, (got > 1 ? got + " × " : "") + tl(it.n)); tick(2); this.app.toast(t("sBought").replace("{n}", (got > 1 ? got + " × " : "") + tl(it.n)));
    this.draw(); if (this.onBuy) this.onBuy(got * it.preis);
  }
  hide() { if (this.panel) { this.panel.remove(); this.panel = null; } }
  dispose() { this.hide(); }
}
