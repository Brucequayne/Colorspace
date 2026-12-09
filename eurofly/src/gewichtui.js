// ===== gewichtui.js · Gewichts-Übersicht als Balken (seit v0.14): Leergewicht, Kerosin, Passagiere, Fracht, MTOW als rote Linie =====
// Genutzt in den Specs (Flugzeug-Ersteller) und im Testflug (Knopf „Gewicht“ unten links).
import { t, addTexts, L2 } from "ef/core.js";
import { gewicht, PAX_KG } from "ef/flugzeug.js";

addTexts({
  gwOew: L2("Leer", "Empty"), gwFuel: L2("Kerosin", "Fuel"), gwPax: L2("Passagiere", "Passengers"), gwCargo: L2("Fracht", "Cargo"), gwTot: L2("Gesamt", "Total"),
  gwOk: L2("{x} unter dem MTOW", "{x} below MTOW"), gwOver: L2("{x} über dem MTOW – das Flugzeug hebt noch ab, braucht aber deutlich länger. Vorsichtig rotieren!", "{x} over MTOW – the aircraft still lifts off but needs a lot longer. Rotate carefully!"),
  gwMax: L2("Grenze erreicht: mehr als 115 % MTOW geht nicht.", "Limit reached: more than 115 % MTOW isn't possible."), gwStart: L2("Startstrecke ≈ {s} (bei MTOW ≈ {m})", "Take-off run ≈ {s} (at MTOW ≈ {m})"), gwNoStart: L2("zu schwer zum Starten", "too heavy to take off")
});
export const UEBER_MAX = 1.15;   // höchstens 115 % MTOW laden (Spielraum über dem MTOW)
const COL = { oew: "#C6C5B9", fuel: "#62929E", pax: "#4A6D7C", cargo: "#ED6A5E" };
export function gewichtHtml(d, fuelL, lang, start) {
  const G = gewicht(d, fuelL), en = lang === "en", tn = (kg) => (kg / 1000).toLocaleString(en ? "en" : "de", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " t";
  const paxKg = (d.pax || 0) * PAX_KG, cargo = d.cargo || 0, top = Math.max(G.gross, G.mtow * UEBER_MAX), pc = (v) => (v / top * 100).toFixed(2) + "%";
  const seg = (k, v) => (v > 0 ? '<i style="width:' + pc(v) + ";background:" + COL[k] + '" title="' + t({ oew: "gwOew", fuel: "gwFuel", pax: "gwPax", cargo: "gwCargo" }[k]) + " " + tn(v) + '"></i>' : "");
  const leg = (k, lab, v, extra) => '<span><b style="background:' + COL[k] + '"></b>' + t(lab) + " " + tn(v) + (extra || "") + "</span>";
  let h = '<div class="ef-gw"><div class="ef-gwbar">' + seg("oew", G.oew) + seg("fuel", G.fuel) + seg("pax", paxKg) + seg("cargo", cargo) +
    '<em class="ef-gwmtow" style="left:' + pc(G.mtow) + '"><span>MTOW ' + tn(G.mtow) + "</span></em></div>" +
    '<div class="ef-gwleg">' + leg("oew", "gwOew", G.oew) + leg("fuel", "gwFuel", G.fuel, " (" + Math.round(fuelL).toLocaleString(en ? "en" : "de") + " l)") + leg("pax", "gwPax", paxKg, " (" + (d.pax || 0) + ")") + leg("cargo", "gwCargo", cargo) + "</div>" +
    '<p class="ef-gwsum"><b>' + t("gwTot") + " " + tn(G.gross) + "</b> · " + (G.ueber > 0 ? '<span class="ef-gwwarn">' + t("gwOver").replace("{x}", tn(G.ueber)) + "</span>" : t("gwOk").replace("{x}", tn(G.mtow - G.gross))) + "</p>";
  if (start) h += '<p class="ef-dim">' + (start.s === Infinity ? t("gwNoStart") : t("gwStart").replace("{s}", Math.round(start.s).toLocaleString(en ? "en" : "de") + " m").replace("{m}", Math.round(start.m).toLocaleString(en ? "en" : "de") + " m")) + "</p>";
  return h + "</div>";
}
