/* ===== OvrView · Übersicht über Zeit und Werte (Color Space, seit v0.1 vom 07.12.2026) =====
   Du trägst ein, wofür du wie viel Zeit verwendest, und seit v0.11 auch beliebige Werte (Uhrzeit, Anzahl, Geld, Gewicht, Liter, m, km, eigene Einheit).
   Jede Kategorie hat eine Einheit und optional eine Abfrage (täglich, wöchentlich, monatlich, alle N Tage): Beim Öffnen fragt OvrView nach
   abgelaufenen Zeiträumen und trägt die Antworten direkt ein. Der Tag wechselt um 5:00 Uhr (TAG_START), nicht um Mitternacht.
   Daten:      localStorage "ovrview-v1" = { v:1, cats:[{ i, n, c, u, g, cu, iv, ivn, t0, a:[{ i, n }] }], e:[{ i, d:"JJJJ-MM-TT", a, m:Wert, s?:"HH:MM", n?:Notiz, z?:1 }], tm, bk, ask:{ Kategorie: letzter abgefragter Zeitraum (Enddatum) } }
     u  = Einheit (time Dauer in Minuten · clock Uhrzeit in Minuten ab 0:00 · count · eur · kg · l · m · km · custom), g = "sum" | "avg" (Summe oder Durchschnitt),
     cu = Name der eigenen Einheit, iv = "none" | "day" | "week" | "month" | "n" (alle ivn Tage, gezählt ab t0), t0 = Anlagetag.
     Das Feld m heißt aus Kompatibilitätsgründen weiter m, enthält aber den Wert in der Einheit der Kategorie.
   Uhrzeiten werden für Durchschnitte ab 5:00 gezählt (23:30 und 0:30 ergeben 0:00, nicht 12:00).
   Oberfläche: localStorage "ovrview-ui". Kaputte Daten werden nie überschrieben, sondern unter "ovrview-v1-defekt" aufgehoben.
   Seit v0.12 kann jede Tätigkeit eine eigene Einheit haben (a.u, a.g, a.cu wie bei der Kategorie). Ohne a.u gilt die Einheit der Kategorie.
     „Halter“ der Einheit = hOf(c, a): die Tätigkeit, wenn sie eine eigene Einheit hat, sonst die Kategorie. IX[a].h zeigt darauf.
     Auswertungen gruppieren nach Einheit (Bereich); eine gemischte Kategorie taucht in mehreren Bereichen auf, jeweils mit ihren passenden Tätigkeiten.
   Debug: window.OvrView._debug() → { D, U, F, V } */
(function () {
  "use strict";

  var VERSION = "0.14", KEY = "ovrview-v1", UIKEY = "ovrview-ui", TAG_START = 5;   // Stunde, zu der ein neuer Tag beginnt
  var lang = "de";
  function L2(de, en) { return { de: de, en: en }; }
  function L(de, en) { return lang === "en" ? en : de; }

  var PAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
  var OTHER = "#9a948b";
  var UNITS = {
    time: { n: L2("Zeit (Dauer)", "Time (duration)"), s: L2("Zeit", "Time"), g: "sum" },
    clock: { n: L2("Uhrzeit", "Time of day"), g: "avg" },
    count: { n: L2("Anzahl (z. B. Schritte)", "Count (e.g. steps)"), s: L2("Anzahl", "Count"), g: "sum", sym: "", dec: 0 },
    eur: { n: L2("Geld (€)", "Money (€)"), g: "sum", sym: "€", dec: 2 },
    kg: { n: L2("Gewicht (kg)", "Weight (kg)"), g: "avg", sym: "kg", dec: 1 },
    l: { n: L2("Liter", "Litres"), g: "sum", sym: "l", dec: 2 },
    m: { n: L2("Meter", "Metres"), g: "sum", sym: "m", dec: 0 },
    km: { n: L2("Kilometer", "Kilometres"), g: "sum", sym: "km", dec: 1 },
    temp: { n: L2("Temperatur (°C)", "Temperature (°C)"), s: L2("Grad (°C)", "Degrees (°C)"), g: "avg", sym: "°C", dec: 1 },
    pct: { n: L2("Prozent (%)", "Percent (%)"), g: "avg", sym: "%", dec: 0 },
    custom: { n: L2("Eigene Einheit", "Custom unit"), g: "sum", sym: "", dec: 2 }
  };
  var UORDER = ["time", "clock", "count", "eur", "kg", "l", "m", "km", "temp", "pct", "custom"];
  var IVS = [["day", L2("Täglich", "Daily")], ["week", L2("Wöchentlich", "Weekly")], ["month", L2("Monatlich", "Monthly")], ["n", L2("Eigenes Intervall", "Custom interval")], ["none", L2("Keine Abfrage", "No check-in")]];
  var DEF = [
    [L2("Geldarbeit", "Paid work"), [L2("Job", "Job"), L2("Aufträge", "Gigs"), L2("Büro & Orga", "Admin")]],
    [L2("Kreativ", "Creative"), [L2("Musik produzieren", "Producing music"), L2("Sounddesign", "Sound design"), L2("Eigene Projekte", "Own projects"), L2("Foto & Video", "Photo & video")]],
    [L2("Sozial", "Social"), [L2("Freunde treffen", "Seeing friends"), L2("Familie", "Family"), L2("Telefonieren & Chatten", "Calls & chats"), L2("Ausgehen", "Going out")]],
    [L2("Essenzielles", "Essentials"), [L2("Schlafen", "Sleep"), L2("Essen", "Eating"), L2("Kochen", "Cooking"), L2("Körperpflege", "Personal care")]],
    [L2("Fortbewegung", "Getting around"), [L2("Auto", "Car"), L2("Bahn & Bus", "Train & bus"), L2("Fahrrad", "Bike"), L2("Zu Fuß", "Walking")]],
    [L2("Alltag", "Everyday"), [L2("Einkaufen", "Shopping"), L2("Haushalt", "Housework"), L2("Erledigungen", "Errands"), L2("Termine", "Appointments")]],
    [L2("Erholung", "Leisure"), [L2("Sport", "Sport"), L2("Serien & Filme", "Shows & films"), L2("Gaming", "Gaming"), L2("Abschalten", "Downtime")]]
  ];
  var RANGES = [["week", L2("Diese Woche", "This week")], ["lweek", L2("Letzte Woche", "Last week")], ["7", L2("7 Tage", "7 days")], ["month", L2("Dieser Monat", "This month")],
    ["lmonth", L2("Letzter Monat", "Last month")], ["30", L2("30 Tage", "30 days")], ["90", L2("90 Tage", "90 days")], ["year", L2("Dieses Jahr", "This year")],
    ["365", L2("12 Monate", "12 months")], ["all", L2("Alles", "All")], ["custom", L2("Eigener Zeitraum", "Custom")]];
  var PERIODS = [["week", L2("Diese Woche", "This week")], ["lweek", L2("Letzte Woche", "Last week")], ["7", L2("Letzte 7 Tage", "Last 7 days")], ["p7", L2("7 Tage davor", "The 7 days before")],
    ["month", L2("Dieser Monat", "This month")], ["lmonth", L2("Letzter Monat", "Last month")], ["30", L2("Letzte 30 Tage", "Last 30 days")], ["p30", L2("30 Tage davor", "The 30 days before")],
    ["year", L2("Dieses Jahr", "This year")], ["lyear", L2("Letztes Jahr", "Last year")], ["custom", L2("Eigener Zeitraum", "Custom")]];
  var DUR = [5, 15, 30, 45, 60, 90, 120, 180, 480];

  var D = null, U = null, F = null, V = null, CH = {}, undoSnap = null, tickT = 0, toastT = 0, rsT = 0;

  // ---------- Hilfen ----------
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function ds(dt) { return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()); }
  function pd(s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2], 12); }
  function addD(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return ds(d); }
  function dayOf(t) { return ds(new Date(+t - TAG_START * 3600e3)); }   // Kalendertag, zu dem ein Zeitpunkt gehört (Tagwechsel um 5:00)
  function today() { return dayOf(Date.now()); }
  function dow(s) { return (pd(s).getDay() + 6) % 7; }
  function wkStart(s) { return addD(s, -dow(s)); }
  function monthEnd(s) { var d = pd(s); d.setMonth(d.getMonth() + 1); d.setDate(0); return ds(d); }
  function nDays(a, b) { return Math.round((pd(b) - pd(a)) / 864e5) + 1; }
  function loc() { return lang === "en" ? "en-GB" : "de-DE"; }
  function fd(s, o) { return pd(s).toLocaleDateString(loc(), o || { weekday: "short", day: "numeric", month: "short" }); }
  function num(x, k) { var f = Math.pow(10, k == null ? 1 : k); return (Math.round(x * f) / f).toLocaleString(loc(), { maximumFractionDigits: k == null ? 1 : k }); }
  function fm(m) { if (m > 0 && m < 0.5) return "< 1 min"; m = Math.round(m); if (m < 60) return m + " min"; var h = Math.floor(m / 60), r = m % 60; return h.toLocaleString(loc()) + " h" + (r ? " " + pad(r) + " min" : ""); }
  function hm2m(s) { if (!/^\d\d?:\d\d$/.test(s || "")) return null; var p = s.split(":"); var m = +p[0] * 60 + +p[1]; return m < 1440 ? m : null; }
  function m2hm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function sortKey(s) { var m = hm2m(s); return m == null ? null : (m - TAG_START * 60 + 1440) % 1440; }   // 0:30 kommt nach 23:30
  function pnum(s) { s = String(s == null ? "" : s).trim().replace(/\s/g, ""); if (!s) return NaN; if (/,/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else if (lang !== "en" && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); return +s; }   // 8.432 = 8432 (deutsch), 12,5 = 12.5
  function isoWeek(s) { var d = pd(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); var w1 = new Date(d.getFullYear(), 0, 4, 12); return 1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7); }
  function mix(hex, t) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, o = t < 0 ? 0 : 255, k = Math.abs(t);
    function c(v) { return pad(Math.round(v + (o - v) * k).toString(16)); }
    return "#" + c(r) + c(g) + c(b);
  }
  function actCol(c, k) { var n = c.a.length; return n < 2 ? c.c : mix(c.c, (k / (n - 1)) * 0.75 - 0.3); }

  // ---------- Einheiten ----------
  function cu(c) { return c && UNITS[c.u] ? c.u : "time"; }
  function isTime(c) { return cu(c) === "time"; }
  function isAvg(c) { return !isTime(c) && c.g === "avg"; }
  function ukey(c) { var u = cu(c); return u === "time" ? "time" : u === "custom" ? "x:" + String(c.cu || "").trim().toLowerCase() + ":" + c.g : u + ":" + c.g; }
  function sym(c) { var u = cu(c); return u === "custom" ? String(c.cu || "").trim() : UNITS[u].sym || ""; }
  function unitName(c) { var u = cu(c); return u === "custom" ? (String(c.cu || "").trim() || UNITS.custom.n[lang]) : (UNITS[u].s || UNITS[u].n)[lang]; }
  function hOf(c, a) { return a && a.u ? a : c; }   // wer die Einheit bestimmt: Tätigkeit mit eigener Einheit, sonst Kategorie
  function single(c) { return c.a.length === 1 && c.a[0].n === c.n && !isTime(hOf(c, c.a[0])); }   // Werte-Kategorie mit genau einer gleichnamigen Tätigkeit
  function fv(c, v) {   // Wert im Format der Einheit
    var u = cu(c);
    if (u === "time") return fm(v);
    if (u === "clock") return m2hm(v);
    if (u === "eur") { var big = Math.abs(v) >= 1000; return v.toLocaleString(loc(), { style: "currency", currency: "EUR", minimumFractionDigits: big ? 0 : 2, maximumFractionDigits: big ? 0 : 2 }); }
    var a = Math.abs(v), d = u === "custom" ? (a >= 100 ? 0 : a >= 10 ? 1 : 2) : u === "count" ? (a < 10 && v % 1 ? 1 : 0) : UNITS[u].dec, s = sym(c);
    return num(v, d) + (s ? " " + s : "");
  }
  // In Auswertungen werden Uhrzeiten ab 5:00 gezählt (verschoben), damit Durchschnitte über Mitternacht stimmen
  function shiftIn(c, v) { return cu(c) === "clock" ? (v - TAG_START * 60 + 1440) % 1440 : v; }
  function actsOf(key) { var o = []; D.cats.forEach(function (c) { c.a.forEach(function (a) { if (ukey(hOf(c, a)) === key) o.push({ c: c, a: a, h: hOf(c, a) }); }); }); return o; }
  function catsOf(key) { return D.cats.filter(function (c) { return c.a.some(function (a) { return ukey(hOf(c, a)) === key; }); }); }
  function holderOf(key) { var x = actsOf(key)[0]; return x ? x.h : null; }
  function fmtKey(key) { var c = holderOf(key); if (!c) return function (v) { return num(v); }; return cu(c) === "clock" ? function (v) { return m2hm(v + TAG_START * 60); } : function (v) { return fv(c, v); }; }
  function fmtDiff(key) { var c = holderOf(key); if (!c || isTime(c) || cu(c) === "clock") return fm; return function (v) { return fv(c, v); }; }
  function keyLabel(key) {
    if (key === "time") return L("Zeit", "Time");
    var xs = actsOf(key), cs = catsOf(key); if (!xs.length) return key;
    if (cs.length === 1 && xs.length === cs[0].a.length) return cs[0].n;   // ganze Kategorie in dieser Einheit
    if (xs.length === 1) return xs[0].a.n;
    return unitName(xs[0].h) + (xs[0].h.g === "avg" ? " (Ø)" : "");
  }
  function keys() { var o = [], s = {}; D.cats.forEach(function (c) { c.a.forEach(function (a) { var k = ukey(hOf(c, a)); if (!s[k]) { s[k] = 1; o.push(k); } }); }); var i = o.indexOf("time"); if (i > 0) { o.splice(i, 1); o.unshift("time"); } return o; }
  function validVal(c, v) {
    var u = cu(c);
    if (!isFinite(v)) return false;
    if (u === "time") return v >= 1 && v <= 1440;
    if (u === "clock") return v >= 0 && v < 1440;
    return c.g === "avg" ? true : v !== 0;   // Durchschnitts-Werte (z. B. Grad) dürfen 0 oder negativ sein
  }

  // ---------- Daten ----------
  function fresh() {
    var t = today();
    return { v: 1, cats: DEF.map(function (c, i) { return { i: uid() + i, n: c[0][lang], c: PAL[i], u: "time", g: "sum", cu: "", iv: "none", ivn: 7, t0: t, a: c[1].map(function (a, k) { return { i: uid() + i + "_" + k, n: a[lang] }; }) }; }), e: [], tm: null, bk: 0, ask: {} };
  }
  function clean(o) {
    if (!o || !Array.isArray(o.cats) || !Array.isArray(o.e)) return null;
    var ids = {}, seen = {}, td = today();
    var cats = o.cats.filter(function (c) { return c && typeof c.i === "string" && !seen[c.i] && (seen[c.i] = 1); }).map(function (c) {
      var u = UNITS[c.u] ? c.u : "time", r = { i: c.i, n: String(c.n || "?").slice(0, 60), c: /^#[0-9a-f]{6}$/i.test(c.c) ? c.c : OTHER, u: u,
        g: u === "time" ? "sum" : c.g === "avg" || c.g === "sum" ? c.g : UNITS[u].g, cu: String(c.cu || "").slice(0, 20),
        iv: ["day", "week", "month", "n", "none"].indexOf(c.iv) >= 0 ? c.iv : "none", ivn: Math.max(1, Math.min(366, Math.round(+c.ivn) || 7)), t0: /^\d{4}-\d\d-\d\d$/.test(c.t0) ? c.t0 : td, a: [] };
      r.a = (Array.isArray(c.a) ? c.a : []).filter(function (a) { return a && typeof a.i === "string" && !ids[a.i]; }).map(function (a) {
        var x = { i: a.i, n: String(a.n || "?").slice(0, 60) };
        if (UNITS[a.u]) { x.u = a.u; x.g = a.u === "time" ? "sum" : a.g === "avg" || a.g === "sum" ? a.g : UNITS[a.u].g; x.cu = String(a.cu || "").slice(0, 20); normAct(x, r); }
        ids[a.i] = hOf(r, x); return x;
      });
      return r;
    });
    var eid = {};
    var e = o.e.filter(function (x) { return x && ids[x.a] && /^\d{4}-\d\d-\d\d$/.test(x.d) && isFinite(+x.m); }).map(function (x) {
      var c = ids[x.a], r = { i: String(x.i || uid()), d: x.d, a: x.a, m: isTime(c) || cu(c) === "clock" ? Math.round(+x.m) : Math.round(+x.m * 1e4) / 1e4 };
      if (isTime(c)) r.m = Math.min(1440, r.m);
      if (eid[r.i]) r.i = uid(); eid[r.i] = 1;
      if (isTime(c) && /^\d\d:\d\d$/.test(x.s || "")) r.s = x.s; if (x.n) r.n = String(x.n).slice(0, 300); if (x.z) r.z = 1; return r;
    }).filter(function (x) { return validVal(ids[x.a], x.m); });
    var ask = {}; if (o.ask && typeof o.ask === "object") Object.keys(o.ask).forEach(function (k) { if (seen[k] && /^\d{4}-\d\d-\d\d$/.test(o.ask[k])) ask[k] = o.ask[k]; });
    return { v: 1, cats: cats, e: e, tm: o.tm && ids[o.tm.a] && isTime(ids[o.tm.a]) && +o.tm.t ? { a: o.tm.a, t: +o.tm.t } : null, bk: +o.bk || 0, ask: ask };
  }
  function load() {
    var raw = null, o = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) { try { o = clean(JSON.parse(raw)); } catch (e) { o = null; } if (!o) { try { localStorage.setItem(KEY + "-defekt", raw); } catch (e) {} } }
    D = o || fresh(); reindex(); if (!raw) save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); return true; }
    catch (e) { toast(L("Speichern hat nicht geklappt (Browser-Speicher voll oder gesperrt). Bitte gleich unter „Daten“ ein Backup exportieren!", "Saving failed (browser storage full or blocked). Please export a backup under “Data” right away!"), null, 9000); return false; }
  }
  function saveUI() { try { var o = Object.assign({}, U); delete o.day; localStorage.setItem(UIKEY, JSON.stringify(o)); } catch (e) {} }
  var IX = {};
  function reindex() { IX = {}; D.cats.forEach(function (c, ci) { c.a.forEach(function (a, ai) { IX[a.i] = { a: a, c: c, ai: ai, ci: ci, h: hOf(c, a) }; }); }); }
  function sameUnit(a, b) { return cu(a) === cu(b) && (cu(a) === "time" || a.g === b.g) && (cu(a) !== "custom" || String(a.cu || "").trim().toLowerCase() === String(b.cu || "").trim().toLowerCase()); }
  function normAct(a, c) { if (a.u && sameUnit(a, c)) { delete a.u; delete a.g; delete a.cu; } }   // eigene Einheit = Kategorie-Einheit → weglassen
  function catById(id) { for (var i = 0; i < D.cats.length; i++) if (D.cats[i].i === id) return D.cats[i]; return null; }
  function snap() { undoSnap = JSON.stringify(D); }
  function undo() { if (!undoSnap) return; D = clean(JSON.parse(undoSnap)); undoSnap = null; reindex(); save(); render(); toast(L("Rückgängig gemacht.", "Undone.")); }

  // ---------- Abfrage (Tagwechsel um 5:00) ----------
  function periodOf(c, d) {
    var a, b;
    if (c.iv === "week") { a = wkStart(d); b = addD(a, 6); }
    else if (c.iv === "month") { a = d.slice(0, 8) + "01"; b = monthEnd(d); }
    else if (c.iv === "n") { var n = c.ivn || 7, off = Math.round((pd(d) - pd(c.t0)) / 864e5), k = Math.floor(off / n); a = addD(c.t0, k * n); b = addD(a, n - 1); }
    else { a = b = d; }
    return { a: a, b: b };
  }
  function periodName(c, p) {
    var y = addD(today(), -1), o = { day: "numeric", month: "short" };
    if (c.iv === "day" || p.a === p.b) return (p.b === y ? L("Gestern", "Yesterday") + " · " : "") + fd(p.b, { weekday: "short", day: "numeric", month: "short" });
    if (c.iv === "week") return L("Woche ", "Week ") + isoWeek(p.a) + " · " + fd(p.a, o) + " – " + fd(p.b, o);
    if (c.iv === "month") return pd(p.a).toLocaleDateString(loc(), { month: "long", year: "numeric" });
    return fd(p.a, o) + " – " + fd(p.b, { day: "numeric", month: "short", year: "numeric" });
  }
  function dueFor(c) {   // abgelaufene, noch nicht abgefragte Zeiträume (höchstens die letzten 7)
    if (!c.iv || c.iv === "none" || !c.a.length) return [];
    var td = today(), last = D.ask[c.i] || "", out = [], p = periodOf(c, addD(td, -1));
    while (p.b >= td) p = periodOf(c, addD(p.a, -1));   // laufender Zeitraum (z. B. diese Woche) ist noch nicht dran
    while (p.b < td && p.b > last && p.b >= c.t0 && out.length < 7) { out.push(p); p = periodOf(c, addD(p.a, -1)); }
    return out.reverse();
  }
  function dueAll() { var o = []; D.cats.forEach(function (c) { dueFor(c).forEach(function (p) { o.push({ c: c, p: p }); }); }); return o; }

  // ---------- Zeiträume und Auswertung ----------
  function range(k, f, t) {
    var td = today(), a = addD(td, -29), b = td, d;
    switch (k) {
      case "7": a = addD(td, -6); break;
      case "p7": a = addD(td, -13); b = addD(td, -7); break;
      case "30": a = addD(td, -29); break;
      case "p30": a = addD(td, -59); b = addD(td, -30); break;
      case "90": a = addD(td, -89); break;
      case "365": a = addD(td, -364); break;
      case "week": a = wkStart(td); break;
      case "lweek": a = addD(wkStart(td), -7); b = addD(a, 6); break;
      case "month": a = td.slice(0, 8) + "01"; break;
      case "lmonth": d = pd(td); d.setDate(1); d.setMonth(d.getMonth() - 1); a = ds(d); b = monthEnd(a); break;
      case "year": a = td.slice(0, 5) + "01-01"; break;
      case "lyear": a = (+td.slice(0, 4) - 1) + "-01-01"; b = (+td.slice(0, 4) - 1) + "-12-31"; break;
      case "all": a = td; D.e.forEach(function (x) { if (x.d < a) a = x.d; if (x.d > b) b = x.d; }); break;
      case "custom": a = f || addD(td, -29); b = t || td; if (a > b) { d = a; a = b; b = d; } break;
    }
    return { a: a, b: b, n: nDays(a, b) };
  }
  function rangeName(k, r) {
    var lab = (RANGES.concat(PERIODS).filter(function (x) { return x[0] === k; })[0] || ["", L2("", "")])[1][lang];
    return lab + " · " + fd(r.a, { day: "numeric", month: "short", year: "numeric" }) + " – " + fd(r.b, { day: "numeric", month: "short", year: "numeric" });
  }
  // Gruppen (Kategorien oder Tätigkeiten) einer Einheit im Zeitraum r. Bei Durchschnitts-Einheiten ist by[d] der Tagesmittelwert.
  function agg(r, key, by, off) {
    var G = {}, rec = {}, nrec = 0, avg = key !== "time" && /:avg$/.test(key);
    D.e.forEach(function (x) {
      if (x.d < r.a || x.d > r.b) return;
      var ix = IX[x.a]; if (!ix || ukey(ix.h) !== key) return;
      if (!rec[x.d]) { rec[x.d] = 1; nrec++; }
      if (off[ix.c.i] || (by === "act" && off[x.a])) return;
      var g = by === "act" ? x.a : ix.c.i, o = G[g] || (G[g] = { id: g, tot: 0, cnt: 0, nd: 0, by: {}, k: {} });
      var v = shiftIn(ix.h, x.m); o.cnt++; if (o.by[x.d] == null) { o.nd++; o.by[x.d] = 0; o.k[x.d] = 0; } o.by[x.d] += v; o.k[x.d]++;
    });
    var list = [];
    D.cats.forEach(function (c) {
      if (by === "act") c.a.forEach(function (a, k) { if (G[a.i]) list.push(Object.assign(G[a.i], { name: a.n, col: actCol(c, k), cat: single(c) ? "" : c.n })); });
      else if (G[c.i]) {   // gemischte Kategorie mit nur einer Tätigkeit in dieser Einheit → nach der Tätigkeit benennen
        var inK = c.a.filter(function (a) { return ukey(hOf(c, a)) === key; }), nm = inK.length === 1 && inK.length < c.a.length ? inK[0].n : c.n;
        list.push(Object.assign(G[c.i], { name: nm, col: c.c, cat: nm !== c.n ? c.n : "" }));
      }
    });
    list.forEach(function (g) {
      var dsx = Object.keys(g.by).sort();
      if (avg) dsx.forEach(function (d) { g.by[d] = g.by[d] / g.k[d]; });
      g.tot = dsx.reduce(function (s, d) { return s + g.by[d]; }, 0); g.mean = g.tot / Math.max(1, g.nd);
      g.min = Infinity; g.max = -Infinity; dsx.forEach(function (d) { if (g.by[d] < g.min) g.min = g.by[d]; if (g.by[d] > g.max) g.max = g.by[d]; });
      g.first = g.by[dsx[0]]; g.last = g.by[dsx[dsx.length - 1]]; g.d0 = dsx[0]; g.d1 = dsx[dsx.length - 1];
    });
    return { list: list, rec: rec, nrec: nrec, avg: avg, tot: list.reduce(function (s, g) { return s + g.tot; }, 0) };
  }
  function baseDays(r, A) { return Math.max(1, U.base === "rec" ? A.nrec : r.n); }
  function buckets(r, step) {
    if (step === "auto") step = r.n <= 35 ? "day" : r.n <= 220 ? "week" : "month";
    var B = [], d = r.a, idx = {};
    while (d <= r.b && B.length < 2000) {
      var end, lab, full;
      if (step === "day") { end = d; lab = r.n <= 14 ? fd(d, { weekday: "short", day: "numeric" }) : fd(d, { day: "numeric", month: "numeric" }); full = fd(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
      else if (step === "week") { end = addD(wkStart(d), 6); lab = L("KW ", "W") + isoWeek(d); }
      else { end = monthEnd(d); lab = pd(d).toLocaleDateString(loc(), { month: "short", year: "2-digit" }); }
      if (end > r.b) end = r.b;
      if (step !== "day") full = lab + " · " + fd(d, { day: "numeric", month: "short" }) + " – " + fd(end, { day: "numeric", month: "short", year: "numeric" });
      var i = B.length; B.push({ a: d, b: end, lab: lab, full: full, n: nDays(d, end), nrec: 0 });
      for (var x = d; x <= end; x = addD(x, 1)) idx[x] = i;
      d = addD(end, 1);
    }
    return { B: B, idx: idx, step: step };
  }
  function series(list, BK, A, val) {
    Object.keys(A.rec).forEach(function (d) { var i = BK.idx[d]; if (i != null) BK.B[i].nrec++; });
    return list.map(function (g) {
      var v = BK.B.map(function () { return 0; }), k = BK.B.map(function () { return 0; });
      Object.keys(g.by).forEach(function (d) { var i = BK.idx[d]; if (i != null) { v[i] += g.by[d]; k[i]++; } });
      if (A.avg) v = v.map(function (x, i) { return k[i] ? x / k[i] : null; });
      else if (val === "avg") v = v.map(function (x, i) { var b = BK.B[i], n = U.base === "rec" ? b.nrec : b.n; return n ? x / n : 0; });
      return { id: g.id, name: g.name, col: g.col, v: v, tot: g.tot };
    });
  }
  function foldTop(S, k) {
    if (S.length <= k + 1) return S;
    var s = S.slice().sort(function (p, q) { return q.tot - p.tot; }), keep = s.slice(0, k), rest = s.slice(k), ids = {};
    keep.forEach(function (x) { ids[x.id] = 1; });
    var o = { id: "_rest", name: L("Andere", "Other") + " (" + rest.length + ")", col: OTHER, tot: 0, v: S[0].v.map(function () { return 0; }) };
    rest.forEach(function (x) { o.tot += x.tot; x.v.forEach(function (y, i) { o.v[i] += y || 0; }); });
    return S.filter(function (x) { return ids[x.id]; }).concat([o]);
  }

  // ---------- Oberfläche: Grundgerüst ----------
  var ICO = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" fill="currentColor"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    dup: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
  };
  var TABS = [["log", L2("Eintragen", "Log")], ["stats", L2("Übersicht", "Overview")], ["cmp", L2("Vergleich", "Compare")], ["cats", L2("Kategorien", "Categories")], ["data", L2("Daten & Backup", "Data & backup")]];

  function html() {
    return '<h1 class="ptitle">OvrView<span class="ov-ver">v' + VERSION + "</span></h1>" +
      '<p class="pintro">' + L("Trag ein, wofür du deine Zeit verwendest, und alles, was du sonst messen willst: Schritte, Ausgaben, Gewicht, Wasser, Kilometer, Aufstehzeit. Kategorien und Tätigkeiten legst du selbst an, auf Wunsch fragt OvrView sie dich jeden Tag, jede Woche oder jeden Monat ab. So entsteht Stück für Stück ein Überblick mit Verläufen, Durchschnittswerten und Vergleichen. Alles bleibt in deinem Browser, ein Backup sicherst du als Datei.",
        "Log what you spend your time on and anything else you want to measure: steps, spending, weight, water, kilometres, wake-up time. You create the categories and activities yourself; if you like, OvrView asks you about them every day, week or month. Bit by bit you get an overview with trends, averages and comparisons. Everything stays in your browser; you save a backup as a file.") + "</p>" +
      '<div class="ov-app"><div class="ov-top"><div class="ov-tabrow"><nav class="ov-tabs" id="ov-tabs" role="tablist"></nav><span id="ov-askbtn"></span></div><div id="ov-tmbar"></div></div><div id="ov-main"></div></div>' +
      '<div id="ov-modal"></div><input type="file" id="ov-file" accept=".json,application/json,.txt" hidden><div class="ov-tip" id="ov-tip" hidden></div><div class="ov-toast" id="ov-toast" hidden></div>';
  }
  function render() {
    if (!V) return;
    V.root.querySelector("#ov-tabs").innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-x="tab" data-k="' + t[0] + '" aria-selected="' + (U.tab === t[0]) + '">' + t[1][lang] + "</button>"; }).join("");
    var due = dueAll().length;
    V.root.querySelector("#ov-askbtn").innerHTML = due ? '<button type="button" class="ov-pri ov-askb" data-x="askopen">' + ICO.bell + L("Abfrage", "Check-in") + " <b>" + due + "</b></button>" : "";
    renderTimer();
    var m = V.root.querySelector("#ov-main"), tip = V.root.querySelector("#ov-tip"); CH = {}; tip.hidden = true; tip.removeAttribute("data-k");
    m.innerHTML = U.tab === "stats" ? statsHTML() : U.tab === "cmp" ? cmpHTML() : U.tab === "cats" ? catsHTML() : U.tab === "data" ? dataHTML() : logHTML();
    drawCharts();
  }
  function seg(f, opts, cur) {
    return '<div class="ov-seg" role="group">' + opts.map(function (o) { return '<button type="button" data-x="set" data-f="' + f + '" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1][lang] + "</button>"; }).join("") + "</div>";
  }
  function keyChips(f) {
    var ks = keys(); if (ks.length < 2) return "";
    return '<div class="ov-kc"><span class="ov-fl">' + L("Was anzeigen?", "What to show?") + '</span><div class="ov-rng">' + ks.map(function (k) { return '<button type="button" data-x="set" data-f="' + f + '" data-v="' + esc(k) + '" aria-pressed="' + (U[f] === k) + '">' + esc(keyLabel(k)) + "</button>"; }).join("") + "</div></div>";
  }
  function actOptions(sel, withEmpty) {
    return (withEmpty ? '<option value="">' + L("– Tätigkeit oder Wert wählen –", "– choose activity or value –") + "</option>" : "") +
      D.cats.filter(function (c) { return c.a.length; }).map(function (c) { return '<optgroup label="' + esc(c.n) + (isTime(c) ? "" : " · " + esc(unitName(c))) + '">' + c.a.map(function (a) { return '<option value="' + a.i + '"' + (a.i === sel ? " selected" : "") + ">" + esc(a.n) + "</option>"; }).join("") + "</optgroup>"; }).join("");
  }

  // ---------- Stoppuhr (nur Zeit-Kategorien) ----------
  function renderTimer() {
    var el = V && V.root.querySelector("#ov-tmbar"); if (!el) return;
    if (!D.tm || !IX[D.tm.a]) { el.innerHTML = ""; return; }
    var ix = IX[D.tm.a];
    el.innerHTML = '<div class="ov-timer" style="--c:' + ix.c.c + '"><span class="ov-pulse"></span><span class="ov-tmn"><b>' + esc(ix.a.n) + "</b><small>" + esc(ix.c.n) + " · " + L("seit", "since") + " " + new Date(D.tm.t).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }) + "</small></span>" +
      '<span class="ov-tmt" id="ov-tmt">' + elapsed() + '</span><button type="button" class="ov-pri" data-x="tstop">' + ICO.stop + L("Stopp & eintragen", "Stop & log") + '</button><button type="button" class="ov-ghost" data-x="tdrop">' + L("Verwerfen", "Discard") + "</button></div>";
  }
  function elapsed() { var s = Math.max(0, Math.floor((Date.now() - D.tm.t) / 1000)); return Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60); }
  function tick() {
    if (!V) return;
    var el = D.tm && V.root.querySelector("#ov-tmt"); if (el) el.textContent = elapsed();
    var td = today();
    if (td !== V.day0) {   // 5:00 Uhr: neuer Tag → Ansicht weiterschalten und abfragen
      if (U.day === V.day0) U.day = td;
      V.day0 = td; V.later = null;
      if (!V.qopen) { readForm(); render(); }
      autoAsk();
    }
  }
  function timerStart(a) {
    if (!IX[a] || !isTime(IX[a].h)) return;
    if (D.tm) timerStop(true);
    D.tm = { a: a, t: Date.now() }; save(); render();
    toast(L("Stoppuhr läuft: ", "Timer running: ") + IX[a].a.n);
  }
  function timerStop(quiet) {
    if (!D.tm) return;
    var t0 = D.tm.t, t1 = Date.now(), a = D.tm.a, made = 0, tot = 0; D.tm = null;
    if (t1 - t0 >= 30000) {
      var cur = t0;
      while (cur < t1 && made < 40) {   // an der Tagesgrenze (5:00) aufteilen
        var c0 = new Date(cur), b = new Date(c0.getFullYear(), c0.getMonth(), c0.getDate(), TAG_START, 0, 0).getTime(); if (b <= cur) b = new Date(c0.getFullYear(), c0.getMonth(), c0.getDate() + 1, TAG_START, 0, 0).getTime();
        var e = Math.min(t1, b), m = Math.round((e - cur) / 60000);
        if (m >= 1) { D.e.push({ i: uid(), d: dayOf(cur), a: a, m: Math.min(1440, m), s: pad(c0.getHours()) + ":" + pad(c0.getMinutes()) }); made++; tot += m; }
        cur = b;
      }
    }
    save(); render();
    if (!quiet) toast(made ? L("Eingetragen: ", "Logged: ") + IX[a].a.n + " · " + fm(tot) : L("Unter einer Minute – nichts eingetragen.", "Under a minute – nothing logged."));
  }

  // ---------- Abfrage-Fenster ----------
  function autoAsk() { if (V && !V.qopen && V.later !== today() && dueAll().length) openAsk(); }
  function openAsk() { V.qopen = true; V.qskip = {}; V.qv = {}; renderAsk(); }
  function closeAsk() { V.qopen = false; V.root.querySelector("#ov-modal").innerHTML = ""; document.documentElement.classList.remove("ov-noscroll"); }
  function qField(c, p, a, label) {
    var h = hOf(c, a), k = c.i + "|" + p.b + "|" + a.i, v = V.qv[k] || {}, u = cu(h), lab = label ? '<span class="ov-ql">' + esc(a.n) + "</span>" : "", f;
    if (u === "time") f = '<span class="ov-qt"><input type="number" min="0" max="24" inputmode="numeric" placeholder="0" data-q="' + k + '" data-qt="h" value="' + esc(v.h || "") + '" aria-label="' + esc(a.n) + " " + L("Stunden", "hours") + '"><span>h</span><input type="number" min="0" max="1440" inputmode="numeric" placeholder="0" data-q="' + k + '" data-qt="m" value="' + esc(v.m || "") + '" aria-label="' + esc(a.n) + " " + L("Minuten", "minutes") + '"><span>min</span></span>';
    else if (u === "clock") f = '<span class="ov-qt"><input type="time" data-q="' + k + '" data-qt="v" value="' + esc(v.v || "") + '" aria-label="' + esc(a.n) + '"></span>';
    else f = '<span class="ov-qt"><input type="text" inputmode="decimal" placeholder="' + L("Wert", "value") + '" data-q="' + k + '" data-qt="v" value="' + esc(v.v || "") + '" aria-label="' + esc(a.n) + '">' + (sym(h) ? "<span>" + esc(sym(h)) + "</span>" : "") + "</span>";
    return '<label class="ov-qf' + (label ? "" : " ov-qf1") + '">' + lab + f + "</label>";
  }
  function renderAsk() {
    var m = V.root.querySelector("#ov-modal"), list = dueAll().filter(function (q) { return !V.qskip[q.c.i + "|" + q.p.b]; });
    if (!list.length) { closeAsk(); render(); return; }
    document.documentElement.classList.add("ov-noscroll");
    var G = [], gi = {}; list.forEach(function (q) { if (gi[q.c.i] == null) { gi[q.c.i] = G.length; G.push({ c: q.c, ps: [] }); } G[gi[q.c.i]].ps.push(q.p); });
    var hr = new Date().getHours(), morning = hr >= TAG_START && hr < 12;
    m.innerHTML = '<div class="ov-modal" role="dialog" aria-modal="true" aria-labelledby="ov-qh"><form class="ov-dlg" id="ov-qform" autocomplete="off"><div class="ov-dlgh"><h2 id="ov-qh">' + (morning ? L("Guten Morgen! ", "Good morning! ") : "") + L("Kurze Abfrage", "Quick check-in") + "</h2>" +
      "<p>" + L("Trag ein, was du weißt. Leere Felder bleiben leer, „Überspringen“ lässt eine Kategorie für diese Zeiträume aus.", "Fill in what you know. Empty fields stay empty, “Skip” leaves a category out for these periods.") + "</p></div><div class=\"ov-dlgb\">" +
      G.map(function (g) {
        var c = g.c, one = single(c);
        return '<section class="ov-qi" style="--c:' + c.c + '"><div class="ov-qih"><span class="ov-sw"></span><b>' + esc(c.n) + "</b><small>" + (one ? esc(unitName(hOf(c, c.a[0]))) + " · " : "") + IVS.filter(function (x) { return x[0] === c.iv; })[0][1][lang] + '</small><button type="button" class="ov-ghost ov-sm" data-x="qskip" data-c="' + c.i + '" data-p="' + g.ps.map(function (p) { return p.b; }).join(",") + '">' + L("Überspringen", "Skip") + "</button></div>" +
          g.ps.map(function (p) {
            var pl = '<span class="ov-qp">' + esc(periodName(c, p)) + "</span>";
            return one ? '<div class="ov-qrow">' + pl + qField(c, p, c.a[0], false) + "</div>" : '<div class="ov-qblk">' + pl + '<div class="ov-qfs">' + c.a.map(function (a) { return qField(c, p, a, true); }).join("") + "</div></div>";
          }).join("") + "</section>";
      }).join("") + '</div><p class="ov-fmsg" id="ov-qmsg"></p><div class="ov-dlgf"><button type="submit" class="ov-pri ov-big">' + L("Eintragen", "Save") + '</button><button type="button" class="ov-ghost" data-x="qlater">' + L("Später", "Later") + "</button><small>" + list.length + " " + (list.length === 1 ? L("Frage", "question") : L("Fragen", "questions")) + "</small></div></form></div>";
    var f = m.querySelector("[data-q]"); if (f && window.innerWidth > 860) f.focus();
  }
  function readQ() { if (!V.qopen) return; V.root.querySelectorAll("[data-q]").forEach(function (el) { var k = el.getAttribute("data-q"), o = V.qv[k] || (V.qv[k] = {}); o[el.getAttribute("data-qt")] = el.value; }); }
  function saveAsk() {
    readQ();
    var list = dueAll().filter(function (q) { return !V.qskip[q.c.i + "|" + q.p.b]; }), add = [], bad = "";
    list.forEach(function (q) {
      q.c.a.forEach(function (a) {
        var o = V.qv[q.c.i + "|" + q.p.b + "|" + a.i]; if (!o) return; var h = hOf(q.c, a), u = cu(h), v = null;
        if (u === "time") { if ((o.h || "") === "" && (o.m || "") === "") return; v = (+pnum(o.h) || 0) * 60 + (+pnum(o.m) || 0); }
        else if (u === "clock") { if (!o.v) return; v = hm2m(o.v); }
        else { if (!String(o.v || "").trim()) return; v = pnum(o.v); }
        if (v == null || !validVal(h, v)) { bad = bad || a.n; return; }
        add.push({ i: uid(), d: q.p.b, a: a.i, m: u === "time" ? Math.round(v) : v });
      });
    });
    if (bad) { var el = V.root.querySelector("#ov-qmsg"); if (el) el.textContent = L("Bitte prüfen: ", "Please check: ") + bad; return; }
    snap(); add.forEach(function (x) { D.e.push(x); });
    list.forEach(function (q) { if (!D.ask[q.c.i] || D.ask[q.c.i] < q.p.b) D.ask[q.c.i] = q.p.b; });
    Object.keys(V.qskip).forEach(function (k) { var p = k.split("|"); if (!D.ask[p[0]] || D.ask[p[0]] < p[1]) D.ask[p[0]] = p[1]; });
    save(); closeAsk(); render();
    toast(add.length ? add.length + L(" Werte eingetragen.", " values logged.") : L("Abfrage erledigt.", "Check-in done."), add.length > 0);
  }

  // ---------- Tab: Eintragen ----------
  function dayEntries(d) {
    return D.e.filter(function (x) { return x.d === d && IX[x.a]; }).sort(function (p, q) { var a = sortKey(p.s), b = sortKey(q.s); if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; return a - b; });
  }
  function dayVal(c, list) { if (!list.length) return null; var s = 0; list.forEach(function (x) { s += shiftIn(c, x.m); }); if (isAvg(c)) { s /= list.length; return cu(c) === "clock" ? (s + TAG_START * 60) % 1440 : s; } return s; }
  function logHTML() {
    var d = U.day, E = dayEntries(d), tot = 0, byCat = {}, byT = {};
    E.forEach(function (x) { var ix = IX[x.a], c = ix.c; if (ukey(ix.h) === ukey(c)) (byCat[c.i] || (byCat[c.i] = [])).push(x); if (isTime(ix.h)) { tot += x.m; byT[c.i] = (byT[c.i] || 0) + x.m; } });
    var bar = D.cats.filter(function (c) { return byT[c.i]; }).map(function (c) { var m = byT[c.i]; return '<span style="--c:' + c.c + ";width:" + Math.min(100, m / 14.4) + '%" title="' + esc(c.n) + " · " + fm(m) + '"></span>'; }).join("");
    var warn = "";
    if (D.e.length >= 10 && Date.now() - D.bk > 7 * 864e5) warn = '<div class="ov-warn"><span>' + (D.bk ? L("Dein letztes Backup ist ", "Your last backup was ") + Math.floor((Date.now() - D.bk) / 864e5) + L(" Tage alt.", " days ago.") : L("Du hast noch kein Backup gemacht.", "You haven't made a backup yet.")) + " " + L("Sicher deine Einträge als Datei, falls der Browser mal Daten verliert.", "Save your entries as a file in case the browser ever loses data.") + '</span><button type="button" class="ov-pri" data-x="exp">' + L("Backup speichern", "Save backup") + "</button></div>";
    var left =
      '<section class="ov-card ov-cform"><div class="ov-dnav"><button type="button" class="ov-ico" data-x="dprev" aria-label="' + L("Tag zurück", "Previous day") + '">' + ICO.prev + '</button>' +
      '<label class="ov-dlab"><b>' + (d === today() ? L("Heute", "Today") + ", " : d === addD(today(), -1) ? L("Gestern", "Yesterday") + ", " : "") + fd(d, { weekday: "long", day: "numeric", month: "long" }) + '</b><input type="date" id="ov-day" value="' + d + '"></label>' +
      '<button type="button" class="ov-ico" data-x="dnext" aria-label="' + L("Tag vor", "Next day") + '">' + ICO.next + "</button>" + (d !== today() ? '<button type="button" class="ov-ghost ov-sm" data-x="dtoday">' + L("Heute", "Today") + "</button>" : "") + "</div>" +
      '<div class="ov-daybar" aria-hidden="true">' + bar + '</div><p class="ov-dsum">' + L("Zeit erfasst ", "Time logged ") + "<b>" + fm(tot) + "</b> · " + (tot > 1440 ? '<span class="ov-bad">' + L("mehr als 24 h – bitte prüfen", "more than 24 h – please check") + "</span>" : L("nicht erfasst ", "not logged ") + fm(1440 - tot)) + " · " + L("Tag läuft bis 5:00", "day runs until 5:00") + "</p>" +
      formHTML() + "</section>" +
      '<section class="ov-card ov-cents"><div class="ov-h"><h3>' + L("Einträge an diesem Tag", "Entries on this day") + "</h3>" + '<button type="button" class="ov-ghost ov-sm" data-x="copyprev" title="' + L("Alle Einträge vom Vortag auf diesen Tag kopieren", "Copy all entries from the day before to this day") + '">' + L("Vortag übernehmen", "Copy previous day") + "</button></div>" +
      (E.length ? '<ul class="ov-ents">' + E.map(entHTML).join("") + "</ul>" : '<p class="ov-empty">' + L("Noch nichts eingetragen. Wähl eine Tätigkeit oder starte die Stoppuhr mit ▶.", "Nothing logged yet. Pick an activity or start the timer with ▶.") + "</p>") + "</section>";
    function badge(c) { return c.iv && c.iv !== "none" ? '<span class="ov-ivb" title="' + L("Abfrage", "Check-in") + '">' + ICO.bell + IVS.filter(function (x) { return x[0] === c.iv; })[0][1][lang] + (c.iv === "n" ? " · " + c.ivn + L(" Tage", " days") : "") + "</span>" : ""; }
    var singles = D.cats.filter(single);
    var tiles = '<section class="ov-card ov-ctiles"><div class="ov-h"><h3>' + L("Tätigkeiten und Werte", "Activities and values") + '</h3><small>' + L("Antippen = auswählen · ▶ = Stoppuhr", "Tap = select · ▶ = timer") + "</small></div>" +
      (singles.length ? '<div class="ov-tg"><div class="ov-tgh"><b>' + L("Werte", "Values") + '</b></div><div class="ov-tiles">' + singles.map(function (c) {
        var a = c.a[0], h = hOf(c, a), mine = E.filter(function (x) { return x.a === a.i; }), at = mine.length ? dayVal(h, mine) : null;
        return '<div class="ov-tile ov-vt' + (F.a === a.i ? " sel" : "") + '" style="--c:' + c.c + '"><button type="button" class="ov-tb" data-x="pick" data-a="' + a.i + '"><span class="ov-vtn"><span class="ov-sw"></span>' + esc(c.n) + "</span>" +
          "<small>" + (at != null ? "<b>" + esc(fv(h, at)) + "</b>" : esc(unitName(h))) + (c.iv !== "none" ? " · " + ICO.bell : "") + "</small></button></div>";
      }).join("") + "</div></div>" : "") +
      D.cats.filter(function (c) { return !single(c); }).map(function (c) {
        var ct = byCat[c.i] ? dayVal(c, byCat[c.i]) : null, timeC = isTime(c);   // Summe nur über Tätigkeiten in der Kategorie-Einheit
        return '<div class="ov-tg" style="--c:' + c.c + '"><div class="ov-tgh"><span class="ov-sw"></span><b>' + esc(c.n) + "</b>" + (timeC ? "" : '<span class="ov-ub">' + esc(unitName(c)) + "</span>") + badge(c) + (ct != null ? "<small>" + fv(c, ct) + "</small>" : "") +
          '<button type="button" class="ov-ico ov-sm" data-x="addact" data-c="' + c.i + '" aria-label="' + L("Tätigkeit hinzufügen", "Add activity") + '" title="' + L("Tätigkeit hinzufügen", "Add activity") + '">' + ICO.plus + "</button></div>" +
          '<div class="ov-tiles">' + c.a.map(function (a) {
            var h = hOf(c, a), mine = E.filter(function (x) { return x.a === a.i; }), at = mine.length ? dayVal(h, mine) : null, run = D.tm && D.tm.a === a.i, own = !sameUnit(h, c);
            return '<div class="ov-tile' + (F.a === a.i ? " sel" : "") + (run ? " run" : "") + '"><button type="button" class="ov-tb" data-x="pick" data-a="' + a.i + '">' + esc(a.n) + (at != null ? "<small>" + esc(fv(h, at)) + "</small>" : own ? '<small class="ov-tu">' + esc(unitName(h)) + "</small>" : "") + "</button>" +
              (isTime(h) ? '<button type="button" class="ov-tp" data-x="' + (run ? "tstop" : "tstart") + '" data-a="' + a.i + '" aria-label="' + (run ? L("Stoppuhr stoppen", "Stop timer") : L("Stoppuhr starten", "Start timer")) + '" title="' + (run ? L("Stoppuhr stoppen", "Stop timer") : L("Stoppuhr starten", "Start timer")) + '">' + (run ? ICO.stop : ICO.play) + "</button>" : "") + "</div>";
          }).join("") + (V.addAct === c.i ? '<div class="ov-tile ov-tnew"><input type="text" id="ov-newact" maxlength="60" placeholder="' + L("Neue Tätigkeit …", "New activity …") + '" data-c="' + c.i + '"></div>' : "") + "</div></div>";
      }).join("") + '<p class="ov-note">' + L("Neue Kategorien (auch für Werte wie Schritte oder Geld) legst du unter „Kategorien“ an. 🔔 = wird abgefragt.", "Create new categories (also for values like steps or money) under “Categories”. 🔔 = gets a check-in.").replace("🔔", ICO.bell) + "</p></section>";
    return warn + '<div class="ov-log"><div class="ov-col">' + left + '</div><div class="ov-col">' + tiles + "</div></div>";
  }
  function recentVals(a) {
    var o = [], s = {}; D.e.filter(function (x) { return x.a === a; }).sort(function (p, q) { return p.d < q.d ? 1 : -1; }).some(function (x) { var k = String(x.m); if (!s[k]) { s[k] = 1; o.push(x.m); } return o.length >= 5; });
    return o;
  }
  function formHTML() {
    var ed = F.edit, ix = F.a && IX[F.a], c = ix ? ix.h : null, u = c ? cu(c) : "time", body;
    if (u === "time") body = '<div class="ov-f2"><label class="ov-f">' + L("Stunden", "Hours") + '<input type="number" id="ov-fh" min="0" max="24" step="1" inputmode="numeric" value="' + esc(F.h) + '" placeholder="0"></label>' +
      '<label class="ov-f">' + L("Minuten", "Minutes") + '<input type="number" id="ov-fm" min="0" max="1440" step="1" inputmode="numeric" value="' + esc(F.m) + '" placeholder="0"></label></div>' +
      '<div class="ov-chips">' + DUR.map(function (m) { return '<button type="button" data-x="dur" data-m="' + m + '">' + (m < 60 ? m + " min" : num(m / 60) + " h") + "</button>"; }).join("") + "</div>" +
      '<div class="ov-f2"><label class="ov-f">' + L("Von (optional)", "From (optional)") + '<input type="time" id="ov-fs" value="' + esc(F.s) + '"></label><label class="ov-f">' + L("Bis (optional)", "To (optional)") + '<input type="time" id="ov-fe" value="' + esc(F.e) + '"></label></div>';
    else if (u === "clock") body = '<label class="ov-f">' + L("Uhrzeit", "Time of day") + '<input type="time" id="ov-fv" value="' + esc(F.v) + '"></label>';
    else {
      var rv = recentVals(F.a);
      body = '<label class="ov-f">' + L("Wert", "Value") + " (" + esc(unitName(c)) + ')<span class="ov-fvw"><input type="text" id="ov-fv" inputmode="decimal" value="' + esc(F.v) + '" placeholder="0">' + (sym(c) ? "<span>" + esc(sym(c)) + "</span>" : "") + "</span></label>" +
        (rv.length ? '<div class="ov-chips"><span class="ov-fl">' + L("Zuletzt", "Recent") + "</span>" + rv.map(function (v) { return '<button type="button" data-x="val" data-v="' + v + '">' + esc(fv(c, v)) + "</button>"; }).join("") + "</div>" : "");
    }
    return '<form class="ov-form" id="ov-form" autocomplete="off"><h3>' + (ed ? L("Eintrag bearbeiten", "Edit entry") : L("Neuer Eintrag", "New entry")) + "</h3>" +
      '<label class="ov-f">' + L("Tätigkeit / Wert", "Activity / value") + '<select id="ov-fa">' + actOptions(F.a, true) + "</select></label>" + body +
      '<label class="ov-f">' + L("Notiz (optional)", "Note (optional)") + '<input type="text" id="ov-fn" maxlength="300" value="' + esc(F.n) + '"></label>' +
      (ed ? "" : '<label class="ov-f">' + L("Täglich wiederholen bis (optional)", "Repeat daily until (optional)") + '<input type="date" id="ov-fr" value="' + esc(F.r) + '" min="' + addD(U.day, 1) + '"></label>') +
      '<p class="ov-fmsg" id="ov-fmsg"></p><div class="ov-btns"><button type="submit" class="ov-pri ov-big">' + (ed ? L("Speichern", "Save") : L("Eintragen", "Log it")) + "</button>" +
      (ed ? '<button type="button" class="ov-ghost" data-x="fcancel">' + L("Abbrechen", "Cancel") + "</button>" : "") + "</div></form>";
  }
  function entHTML(x) {
    var ix = IX[x.a], s = hm2m(x.s), meta = [esc(single(ix.c) ? unitName(ix.h) : ix.c.n)];
    if (s != null) meta.push(x.s + "–" + m2hm(s + x.m));
    if (x.n) meta.push(esc(x.n));
    return '<li class="ov-ent' + (F.edit === x.i ? " sel" : "") + '" style="--c:' + actCol(ix.c, ix.ai) + '"><span class="ov-et"><b>' + esc(ix.a.n) + (x.z ? ' <span class="ov-demo">' + L("Beispiel", "Sample") + "</span>" : "") + "</b><small>" + meta.join(" · ") + "</small></span>" +
      '<b class="ov-em">' + esc(fv(ix.h, x.m)) + "</b><span class=\"ov-eb\">" +
      '<button type="button" class="ov-ico ov-sm" data-x="eedit" data-e="' + x.i + '" aria-label="' + L("Bearbeiten", "Edit") + '" title="' + L("Bearbeiten", "Edit") + '">' + ICO.edit + "</button>" +
      '<button type="button" class="ov-ico ov-sm" data-x="edup" data-e="' + x.i + '" aria-label="' + L("Noch einmal eintragen", "Log again") + '" title="' + L("Noch einmal eintragen", "Log again") + '">' + ICO.dup + "</button>" +
      '<button type="button" class="ov-ico ov-sm" data-x="edel" data-e="' + x.i + '" aria-label="' + L("Löschen", "Delete") + '" title="' + L("Löschen", "Delete") + '">' + ICO.del + "</button></span></li>";
  }
  function formMsg(s) { var el = V.root.querySelector("#ov-fmsg"); if (el) el.textContent = s || ""; }
  function readForm() {
    if (!V || !V.root.querySelector("#ov-form")) return;
    var q = function (id, old) { var e = V.root.querySelector(id); return e ? e.value : old; };
    F.a = q("#ov-fa", F.a); F.h = q("#ov-fh", F.h); F.m = q("#ov-fm", F.m); F.s = q("#ov-fs", F.s); F.e = q("#ov-fe", F.e); F.v = q("#ov-fv", F.v); F.n = q("#ov-fn", F.n); F.r = q("#ov-fr", F.r);
  }
  function formValue(c) {
    var u = cu(c);
    if (u === "time") { var m = (+F.h || 0) * 60 + (+F.m || 0), s = hm2m(F.s), e = hm2m(F.e); if (!m && s != null && e != null) m = (e - s + 1440) % 1440; return Math.round(m); }
    if (u === "clock") return hm2m(F.v);
    return pnum(F.v);
  }
  function submitForm() {
    readForm();
    if (!F.a || !IX[F.a]) { formMsg(L("Bitte eine Tätigkeit oder einen Wert wählen.", "Please choose an activity or a value.")); return; }
    var c = IX[F.a].h, u = cu(c), m = formValue(c);
    if (m == null || !validVal(c, m)) {
      formMsg(u === "time" ? (m > 1440 ? L("Höchstens 24 Stunden pro Eintrag.", "At most 24 hours per entry.") : L("Bitte eine Dauer eingeben (Stunden/Minuten oder Von–Bis).", "Please enter a duration (hours/minutes or from–to).")) : u === "clock" ? L("Bitte eine Uhrzeit eingeben.", "Please enter a time.") : L("Bitte eine Zahl eingeben (z. B. 12,5).", "Please enter a number (e.g. 12.5)."));
      return;
    }
    var base = { a: F.a, m: m }; if (u === "time" && hm2m(F.s) != null) base.s = F.s; if (F.n.trim()) base.n = F.n.trim().slice(0, 300);
    if (F.edit) {
      var x = D.e.filter(function (y) { return y.i === F.edit; })[0];
      if (x) { snap(); delete x.s; delete x.n; delete x.z; Object.assign(x, base, { d: U.day }); }
      F.edit = null; save(); clearForm(true); render(); toast(L("Gespeichert.", "Saved.")); return;
    }
    var days = [U.day];
    if (F.r && F.r > U.day) { for (var d = addD(U.day, 1); d <= F.r && days.length < 366; d = addD(d, 1)) days.push(d); }
    days.forEach(function (d) { D.e.push(Object.assign({ i: uid(), d: d }, base)); });
    save(); clearForm(true); render();
    toast((days.length > 1 ? days.length + " × " : "") + IX[base.a].a.n + " · " + fv(c, m) + L(" eingetragen.", " logged."));
  }
  function clearForm(keepAct) { var a = F ? F.a : ""; F = { a: keepAct ? a : "", h: "", m: "", s: "", e: "", v: "", n: "", r: "", edit: null }; }
  function syncTimes(src) {
    readForm();
    var s = hm2m(F.s), e = hm2m(F.e), dur = (+F.h || 0) * 60 + (+F.m || 0);
    if (src === "t" && s != null && e != null) { var m = (e - s + 1440) % 1440; F.h = String(Math.floor(m / 60)); F.m = String(m % 60); setVal("#ov-fh", F.h); setVal("#ov-fm", F.m); }
    else if (s != null && dur > 0 && (src === "d" || e == null)) { F.e = m2hm(s + dur); setVal("#ov-fe", F.e); }
  }
  function setVal(id, v) { var e = V.root.querySelector(id); if (e) e.value = v; }
  function focusForm() {
    var f = V.root.querySelector("#ov-fh") || V.root.querySelector("#ov-fv");
    if (!f) return;
    if (window.innerWidth > 860) f.focus(); else V.root.querySelector("#ov-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---------- Tab: Übersicht ----------
  function rangeControls(kf, ff, tf, list) {
    var k = U[kf];
    return '<div class="ov-rng">' + list.map(function (r) { return '<button type="button" data-x="set" data-f="' + kf + '" data-v="' + r[0] + '" aria-pressed="' + (k === r[0]) + '">' + r[1][lang] + "</button>"; }).join("") + "</div>" +
      (k === "custom" ? '<div class="ov-f2 ov-cust"><label class="ov-f">' + L("Von", "From") + '<input type="date" data-u="' + ff + '" value="' + esc(U[ff] || addD(today(), -29)) + '"></label><label class="ov-f">' + L("Bis", "To") + '<input type="date" data-u="' + tf + '" value="' + esc(U[tf] || today()) + '"></label></div>' : "");
  }
  function filterChips(key) {
    var by = gBy(), cs = catsOf(key); if (by === "cat" && cs.length < 2) return "";
    var o = '<div class="ov-filt"><span class="ov-fl">' + L("Anzeigen:", "Show:") + "</span>";
    if (by === "cat") o += cs.map(function (c) { return '<button type="button" class="ov-chip" data-x="off" data-id="' + c.i + '" aria-pressed="' + !U.off[c.i] + '" style="--c:' + c.c + '"><span class="ov-sw"></span>' + esc(c.n) + "</button>"; }).join("");
    else o += cs.map(function (c) {
      return '<span class="ov-fgrp"><button type="button" class="ov-chip ov-chipc" data-x="off" data-id="' + c.i + '" aria-pressed="' + !U.off[c.i] + '" style="--c:' + c.c + '"><span class="ov-sw"></span>' + esc(c.n) + "</button>" +
        (U.off[c.i] || single(c) ? "" : c.a.map(function (a, k) { if (ukey(hOf(c, a)) !== key) return ""; return '<button type="button" class="ov-chip ov-chipa" data-x="off" data-id="' + a.i + '" aria-pressed="' + !U.off[a.i] + '" style="--c:' + actCol(c, k) + '"><span class="ov-sw"></span>' + esc(a.n) + "</button>"; }).join("")) + "</span>";
    }).join("");
    return o + (Object.keys(U.off).some(function (k) { return U.off[k]; }) ? '<button type="button" class="ov-ghost ov-sm" data-x="allon">' + L("Alle zeigen", "Show all") + "</button>" : "") + "</div>";
  }
  // Gruppierung und Darstellung werden je Bereich gemerkt (U.byk, U.modek). Werte-Bereiche starten mit „Tätigkeiten“ nebeneinander, Zeit mit „Kategorien“ gestapelt.
  function gBy() { var k = U.uk; return (U.byk || {})[k] || (k === "time" ? "cat" : "act"); }
  function gMode() { var k = U.uk, d = k === "time" ? "stack" : /:avg$/.test(k) ? "line" : "group"; return (U.modek || {})[k] || d; }
  function fixKey(f) { var ks = keys(); if (ks.indexOf(U[f]) < 0) U[f] = ks[0] || "time"; return U[f]; }
  function statsHTML() {
    var key = fixKey("uk"), r = range(U.rng, U.rf, U.rt), A = agg(r, key, gBy(), U.off), nb = baseDays(r, A), BK = buckets(r, U.step), Fm = fmtKey(key), isT = key === "time";
    var head = '<section class="ov-card ov-ctl">' + keyChips("uk") + rangeControls("rng", "rf", "rt", RANGES) +
      '<div class="ov-ctlrow"><div><span class="ov-fl">' + L("Gruppieren", "Group by") + "</span>" + seg("by", [["cat", L2("Kategorien", "Categories")], ["act", L2("Tätigkeiten", "Activities")]], gBy()) + "</div>" +
      (A.avg ? "" : "<div><span class=\"ov-fl\">" + L("Durchschnitt über", "Average over") + "</span>" + seg("base", [["all", L2("alle Tage", "all days")], ["rec", L2("nur erfasste Tage", "logged days only")]], U.base) + "</div>") + "</div>" + filterChips(key) + "</section>";
    var more = valueCards(r, key);
    if (!A.list.length) return head + '<section class="ov-card"><p class="ov-empty">' + L("In diesem Zeitraum gibt es (mit diesem Filter) noch keine Einträge.", "There are no entries in this period (with this filter) yet.") + "</p></section>" + more;
    return (A.avg ? head + statsLevel(A, r, BK, key, Fm) : head + statsSum(A, r, nb, BK, key, Fm, isT)) + more;
  }
  // Jede Werte-Tätigkeit (Schritte, Liter, kg …) bekommt einen eigenen kleinen Graphen – unabhängig vom gewählten Bereich
  function valueCards(r, key) {
    var BK = buckets(r, U.step), cards = [];
    D.cats.forEach(function (c) {
      c.a.forEach(function (a, ai) {
        var h = hOf(c, a), k = ukey(h); if (isTime(h) || (k === key && actsOf(key).length < 2)) return;
        var dv = {}, cnt = 0;
        D.e.forEach(function (x) { if (x.a !== a.i || x.d < r.a || x.d > r.b) return; var o = dv[x.d] || (dv[x.d] = [0, 0]); o[0] += shiftIn(h, x.m); o[1]++; cnt++; });
        var days = Object.keys(dv).sort(); if (!days.length) return;
        var avg = isAvg(h), Fm = cu(h) === "clock" ? function (v) { return m2hm(v + TAG_START * 60); } : function (v) { return fv(h, v); };
        var v = BK.B.map(function () { return 0; }), kk = BK.B.map(function () { return 0; }), tot = 0, mn = Infinity, mx = -Infinity;
        days.forEach(function (d) { var o = dv[d], val = avg ? o[0] / o[1] : o[0], i = BK.idx[d]; v[i] += val; kk[i]++; tot += val; if (val < mn) mn = val; if (val > mx) mx = val; });
        if (avg) v = v.map(function (x, i) { return kk[i] ? x / kk[i] : null; });
        var id = "v_" + a.i, name = single(c) ? c.n : a.n;
        CH[id] = { labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: [{ id: a.i, name: name, col: actCol(c, ai), v: v, tot: tot }], mode: avg ? "line" : "stack", level: avg, mean: avg, fmt: Fm, h: 190 };
        var first = dv[days[0]], last = dv[days[days.length - 1]], fv0 = avg ? first[0] / first[1] : first[0], fv1 = avg ? last[0] / last[1] : last[0], Fd = cu(h) === "clock" ? fm : function (x) { return fv(h, x); };
        var kpi = avg ? "<b>Ø " + esc(Fm(tot / days.length)) + "</b><small>Min " + esc(Fm(mn)) + " · Max " + esc(Fm(mx)) + (days.length > 1 ? " · " + L("Veränderung ", "change ") + (fv1 - fv0 >= 0 ? "+" : "−") + esc(Fd(Math.abs(fv1 - fv0))) : "") + "</small>"
          : "<b>" + esc(Fm(tot)) + "</b><small>Ø " + esc(Fm(tot / r.n)) + L(" pro Tag", " per day") + " · Ø " + esc(Fm(tot / r.n * 7)) + L(" pro Woche", " per week") + " · " + days.length + L(" Tage mit Wert", " days with a value") + "</small>";
        cards.push('<section class="ov-card ov-vc"><div class="ov-h"><h3><span class="ov-sw" style="--c:' + actCol(c, ai) + '"></span>' + esc(name) + "</h3><small>" + (single(c) ? "" : esc(c.n) + " · ") + esc(unitName(h)) + (avg ? " · Ø" : "") + "</small>" +
          '<button type="button" class="ov-ghost ov-sm" data-x="vgo" data-k="' + esc(k) + '" data-a="' + a.i + '">' + L("Genauer ansehen", "Look closer") + "</button></div>" +
          '<div class="ov-vk">' + kpi + '</div><div class="ov-chart ov-chs" data-ch="' + id + '"></div></section>');
      });
    });
    if (!cards.length) return "";
    return '<div class="ov-vh"><h3>' + (key === "time" ? L("Werte", "Values") : L("Alle Werte einzeln", "All values one by one")) + "</h3><small>" + L("Jeder Wert mit eigenem Graphen, gleicher Zeitraum wie oben", "Each value with its own chart, same period as above") + '</small></div><div class="ov-two ov-vcs">' + cards.join("") + "</div>";
  }
  function stepSeg(f) { return seg(f, [["auto", L2("Auto", "Auto")], ["day", L2("Tage", "Days")], ["week", L2("Wochen", "Weeks")], ["month", L2("Monate", "Months")]], U[f]); }
  function statsSum(A, r, nb, BK, key, Fm, isT) {
    var top = A.list.slice().sort(function (p, q) { return Math.abs(q.tot) - Math.abs(p.tot); })[0], neg = A.list.some(function (g) { return g.tot < 0; }), pos = A.list.some(function (g) { return g.tot > 0; }), absT = A.list.reduce(function (t, g) { return t + Math.abs(g.tot); }, 0) || 1;
    var kpi = '<div class="ov-kpis">' +
      kpiHTML(isT ? L("Erfasst", "Logged") : neg && pos ? L("Saldo", "Balance") : L("Summe", "Total"), Fm(A.tot), neg && pos ? A.list.map(function (g) { return esc(g.name) + " " + Fm(g.tot); }).join(" · ") : rangeName(U.rng, r)) +
      kpiHTML(L("Ø pro Tag", "Avg per day"), Fm(A.tot / nb), U.base === "rec" ? L("über ", "over ") + nb + L(" erfasste Tage", " logged days") : L("über ", "over ") + nb + L(" Tage", " days")) +
      kpiHTML(L("Erfasste Tage", "Logged days"), A.nrec + " / " + r.n, num(A.nrec / r.n * 100, 0) + " % " + L("des Zeitraums", "of the period")) +
      (A.list.length > 1 ? kpiHTML(L("Größter Posten", "Biggest item"), esc(top.name), Fm(top.tot) + " · " + num(Math.abs(top.tot) / absT * 100, 0) + " %") : kpiHTML(L("Ø pro Woche", "Avg per week"), Fm(A.tot / nb * 7), L("Ø pro Monat ", "Avg per month ") + Fm(A.tot / nb * 30.44))) + "</div>";
    var S = foldTop(series(A.list, BK, A, U.val), 8), mode = gMode();
    CH.time = { labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: S, mode: mode, avg: U.val === "avg", time: isT, fmt: Fm };
    var stepName = { day: L("Tag", "day"), week: L("Woche", "week"), month: L("Monat", "month") }[BK.step];
    var time = '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Verlauf", "Over time") + "</h3>" +
      '<div class="ov-hctl">' + stepSeg("step") + seg("val", [["sum", L2("Summe", "Total")], ["avg", L2("Ø pro Tag", "Avg/day")]], U.val) +
      seg("mode", [["group", L2("Nebeneinander", "Side by side")], ["stack", L2("Gestapelt", "Stacked")], ["line", L2("Linien", "Lines")], ["pct", L2("Anteile", "Shares")]], mode) + "</div></div>" +
      legendHTML(S) + '<div class="ov-chart" data-ch="time"></div><p class="ov-note">' +
      (mode === "pct" ? L("Anteil jeder Gruppe je ", "Share of each group per ") + stepName : U.val === "avg" ? L("Ø pro Tag je ", "Avg per day per ") + stepName : L("Summe je ", "Total per ") + stepName) + ". " + L("Fahr über eine Spalte für die genauen Werte.", "Hover a column for exact values.") + "</p></section>";
    var sorted = A.list.slice().sort(function (p, q) { return Math.abs(q.tot) - Math.abs(p.tot); }), mx = Math.abs(sorted[0].tot) || 1;
    var dist = '<section class="ov-card"><div class="ov-h"><h3>' + L("Verteilung", "Breakdown") + "</h3><small>" + L("Ø pro Tag rechts", "avg per day on the right") + "</small></div>" + '<div class="ov-hb">' + sorted.map(function (g) {
      return '<div class="ov-hbr"><span class="ov-hbn"><span class="ov-sw" style="--c:' + g.col + '"></span>' + esc(g.name) + (g.cat ? "<small>" + esc(g.cat) + "</small>" : "") + '</span><span class="ov-hbt"><span style="--c:' + g.col + ";width:" + Math.max(0.6, Math.abs(g.tot) / mx * 100) + '%"></span></span>' +
        '<span class="ov-hbv"><b>' + Fm(g.tot) + "</b><small>" + num(Math.abs(g.tot) / absT * 100, 0) + " % · Ø " + Fm(g.tot / nb) + "</small></span></div>";
    }).join("") + "</div></section>";
    var W = weekdays(A, r, false);
    CH.wd = { labels: W.lab, full: W.full, series: foldTop(W.S, 8), mode: "stack", avg: true, time: isT, fmt: Fm };
    var wd = '<section class="ov-card"><div class="ov-h"><h3>' + L("Wochentage", "Weekdays") + "</h3><small>" + L("Ø pro Wochentag", "avg per weekday") + "</small></div>" + legendHTML(CH.wd.series) + '<div class="ov-chart" data-ch="wd"></div></section>';
    return kpi + time + '<div class="ov-two">' + (A.list.length > 1 ? dist : "") + wd + "</div>" + tableSum(A, nb, Fm);
  }
  function weekdays(A, r, level) {
    var wdN = [0, 0, 0, 0, 0, 0, 0];
    for (var d = r.a; d <= r.b; d = addD(d, 1)) if (U.base !== "rec" || A.rec[d]) wdN[dow(d)]++;
    var S = A.list.map(function (g) {
      var v = [0, 0, 0, 0, 0, 0, 0], k = [0, 0, 0, 0, 0, 0, 0]; Object.keys(g.by).forEach(function (d) { v[dow(d)] += g.by[d]; k[dow(d)]++; });
      return { id: g.id, name: g.name, col: g.col, tot: g.tot, v: v.map(function (x, i) { return level ? (k[i] ? x / k[i] : null) : wdN[i] ? x / wdN[i] : 0; }) };
    });
    var lab = lang === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], full = lang === "en" ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] : ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
    return { S: S, lab: lab, full: level ? full : full.map(function (n, i) { return n + " · Ø " + L("aus ", "from ") + wdN[i] + " " + (wdN[i] === 1 ? L("Tag", "day") : L("Tagen", "days")); }) };
  }
  function statsLevel(A, r, BK, key, Fm) {
    var Fd = fmtDiff(key), g0 = A.list[0];
    var kpi = '<div class="ov-kpis">' + A.list.slice(0, 4).map(function (g) {
      var ch = g.last - g.first;
      return kpiHTML(esc(g.name) + " · Ø", Fm(g.mean), "Min " + Fm(g.min) + " · Max " + Fm(g.max) + (g.nd > 1 ? " · " + L("Veränderung ", "change ") + (ch >= 0 ? "+" : "−") + Fd(Math.abs(ch)) : ""));
    }).join("") + (A.list.length === 1 ? kpiHTML(L("Messtage", "Days measured"), g0.nd + " / " + r.n, g0.cnt + " " + L("Einträge", "entries")) + kpiHTML(L("Letzter Wert", "Latest value"), Fm(g0.last), fd(g0.d1, { day: "numeric", month: "long" })) : "") + "</div>";
    var S = series(A.list, BK, A, "sum"), lm = gMode() === "group" ? "group" : "line";
    CH.time = { labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: S, mode: lm, level: true, fmt: Fm, avg: false, mean: true };
    var stepName = { day: L("Tag", "day"), week: L("Woche", "week"), month: L("Monat", "month") }[BK.step];
    var time = '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Verlauf", "Over time") + "</h3>" +
      '<div class="ov-hctl">' + stepSeg("step") + seg("mode", [["line", L2("Linien", "Lines")], ["group", L2("Balken", "Bars")]], lm) + "</div></div>" +
      legendHTML(S) + '<div class="ov-chart" data-ch="time"></div><p class="ov-note">' + L("Durchschnitt je ", "Average per ") + stepName + L(" (Tage ohne Wert werden ausgelassen). ", " (days without a value are left out). ") + L("Fahr über eine Spalte für die genauen Werte.", "Hover a column for exact values.") + "</p></section>";
    var W = weekdays(A, r, true);
    CH.wd = { labels: W.lab, full: W.full, series: W.S, mode: "line", level: true, fmt: Fm, mean: true };
    var wd = '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Wochentage", "Weekdays") + "</h3><small>" + L("Ø pro Wochentag", "avg per weekday") + "</small></div>" + legendHTML(W.S) + '<div class="ov-chart" data-ch="wd"></div></section>';
    var rows = A.list.map(function (g) { return "<tr><td class=\"ov-tn\"><span class=\"ov-sw\" style=\"--c:" + g.col + '"></span>' + esc(g.name) + (g.cat ? "<small>" + esc(g.cat) + "</small>" : "") + "</td><td><b>" + Fm(g.mean) + "</b></td><td>" + Fm(g.min) + "</td><td>" + Fm(g.max) + "</td><td>" + Fm(g.first) + "</td><td>" + Fm(g.last) + "</td><td>" + (g.last - g.first >= 0 ? "+" : "−") + Fd(Math.abs(g.last - g.first)) + "</td><td>" + g.cnt + "</td><td>" + g.nd + "</td></tr>"; }).join("");
    var tab = '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Werte", "Values") + '</h3></div><div class="ov-tw"><table class="ov-tab"><thead><tr><th>' + L("Name", "Name") + "</th><th>Ø</th><th>Min</th><th>Max</th><th>" + L("Erster", "First") + "</th><th>" + L("Letzter", "Latest") + "</th><th>" + L("Veränderung", "Change") + "</th><th>" + L("Einträge", "Entries") + "</th><th>" + L("Messtage", "Days") + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<p class="ov-note">' + L("Bei Durchschnitts-Werten (z. B. Gewicht, Uhrzeit) zählt pro Tag der Mittelwert der Einträge. Ø ist der Mittelwert über alle Tage mit Wert, Veränderung = letzter minus erster Wert im Zeitraum.", "For average values (e.g. weight, time of day) each day counts with the mean of its entries. Avg is the mean over all days with a value, change = latest minus first value in the period.") + "</p></section>";
    return kpi + time + wd + tab;
  }
  function kpiHTML(h, v, s) { return '<div class="ov-kpi"><span>' + h + "</span><b>" + v + "</b><small>" + s + "</small></div>"; }
  function legendHTML(S) { return S.length < 2 ? "" : '<div class="ov-leg">' + S.map(function (s) { return '<span><span class="ov-sw" style="--c:' + s.col + '"></span>' + esc(s.name) + "</span>"; }).join("") + "</div>"; }
  function tableSum(A, nb, Fm) {
    var cols = [["name", L2("Name", "Name")], ["tot", L2("Gesamt", "Total")], ["pct", L2("Anteil", "Share")], ["day", L2("Ø pro Tag", "Avg/day")], ["week", L2("Ø pro Woche", "Avg/week")],
      ["cnt", L2("Einträge", "Entries")], ["freq", L2("Häufigkeit", "Frequency")], ["per", L2("Ø je Eintrag", "Avg/entry")], ["nd", L2("Tage aktiv", "Active days")]];
    var rows = A.list.map(function (g) { return { g: g, name: g.name, tot: g.tot, pct: Math.abs(g.tot) / (A.list.reduce(function (t, x) { return t + Math.abs(x.tot); }, 0) || 1), day: g.tot / nb, week: g.tot / nb * 7, cnt: g.cnt, freq: g.cnt / nb * 7, per: g.tot / g.cnt, nd: g.nd }; });
    var sk = U.sort[0], sd = U.sort[1];
    rows.sort(function (p, q) { var a = p[sk], b = q[sk]; return (typeof a === "string" ? a.localeCompare(b) : a - b) * sd; });
    function cell(rw, k) {
      switch (k) {
        case "name": return '<td class="ov-tn"><span class="ov-sw" style="--c:' + rw.g.col + '"></span>' + esc(rw.name) + (rw.g.cat ? "<small>" + esc(rw.g.cat) + "</small>" : "") + "</td>";
        case "tot": return "<td>" + Fm(rw.tot) + "</td>";
        case "pct": return "<td>" + num(rw.pct * 100, 1) + " %</td>";
        case "day": return "<td><b>" + Fm(rw.day) + "</b></td>";
        case "week": return "<td>" + Fm(rw.week) + "</td>";
        case "cnt": return "<td>" + rw.cnt + "</td>";
        case "freq": return "<td>" + num(rw.freq, 1) + L("× / Woche", "× / week") + "</td>";
        case "per": return "<td>" + Fm(rw.per) + "</td>";
        case "nd": return "<td>" + rw.nd + "</td>";
      }
    }
    var cnt = rows.reduce(function (s, x) { return s + x.cnt; }, 0);
    return '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Durchschnittswerte", "Averages") + "</h3></div>" +
      '<div class="ov-tw"><table class="ov-tab"><thead><tr>' + cols.map(function (c) { return '<th><button type="button" data-x="sort" data-k="' + c[0] + '"' + (sk === c[0] ? ' class="on"' : "") + ">" + c[1][lang] + (sk === c[0] ? (sd < 0 ? " ↓" : " ↑") : "") + "</button></th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (rw) { return "<tr>" + cols.map(function (c) { return cell(rw, c[0]); }).join("") + "</tr>"; }).join("") +
      '</tbody><tfoot><tr><td class="ov-tn">' + L("Summe", "Total") + "</td><td>" + Fm(A.tot) + "</td><td>100 %</td><td><b>" + Fm(A.tot / nb) + "</b></td><td>" + Fm(A.tot / nb * 7) + "</td><td>" + cnt + "</td><td>" + num(cnt / nb * 7, 1) + L("× / Woche", "× / week") + "</td><td>" + Fm(A.tot / Math.max(1, cnt)) + "</td><td>" + A.nrec + "</td></tr></tfoot></table></div>" +
      '<p class="ov-note">' + (U.base === "rec"
        ? L("Ø pro Tag = Summe ÷ " + nb + " erfasste Tage (Tage, an denen du in diesem Bereich überhaupt etwas eingetragen hast). ", "Avg per day = total ÷ " + nb + " logged days (days on which you logged anything in this area). ")
        : L("Ø pro Tag = Summe ÷ " + nb + " Tage im Zeitraum. Beispiel: 4 × 30 min Einkaufen in einer Woche = 120 min ÷ 7 Tage ≈ 17 min pro Tag. ", "Avg per day = total ÷ " + nb + " days in the period. Example: 4 × 30 min shopping in a week = 120 min ÷ 7 days ≈ 17 min per day. ")) +
      L("Häufigkeit = wie oft pro Woche du im Schnitt etwas einträgst. Klick auf eine Spaltenüberschrift sortiert.", "Frequency = how often per week you log it on average. Click a column header to sort.") + "</p></section>";
  }

  // ---------- Tab: Vergleich ----------
  function itemKey(it) {
    if (it === "all") return keys().indexOf("time") >= 0 ? "time" : null;
    var id = it.slice(2);
    if (it[0] === "c") { var c = catById(id); if (!c || !c.a.length) return null; var ks = c.a.map(function (a) { return ukey(hOf(c, a)); }); return ks.indexOf(ukey(c)) >= 0 ? ukey(c) : ks[0]; }
    return IX[id] ? ukey(IX[id].h) : null;
  }
  function itemOptions(sel, key) {
    var cs = key ? catsOf(key) : D.cats.filter(function (c) { return c.a.length; });
    return (!key || key === "time" ? '<option value="all"' + (sel === "all" ? " selected" : "") + ">" + L("Alle Zeit", "All time logged") + "</option>" : "") +
      '<optgroup label="' + L("Kategorien", "Categories") + '">' + cs.map(function (c) { return '<option value="c:' + c.i + '"' + (sel === "c:" + c.i ? " selected" : "") + ">" + esc(c.n) + (key || isTime(c) ? "" : " (" + esc(unitName(c)) + ")") + "</option>"; }).join("") + "</optgroup>" +
      cs.filter(function (c) { return !single(c); }).map(function (c) { return '<optgroup label="' + esc(c.n) + '">' + c.a.map(function (a) { var h = hOf(c, a); if (key && ukey(h) !== key) return ""; return '<option value="a:' + a.i + '"' + (sel === "a:" + a.i ? " selected" : "") + ">" + esc(a.n) + (key || sameUnit(h, c) ? "" : " (" + esc(unitName(h)) + ")") + "</option>"; }).join("") + "</optgroup>"; }).join("");
  }
  function itemName(it) { if (it === "all") return L("Alle Zeit", "All time logged"); var id = it.slice(2); if (it[0] === "c") { var c = catById(id); return c ? c.n : "?"; } return IX[id] ? IX[id].a.n : "?"; }
  function itemMatch(it, x) { var ix = IX[x.a]; if (!ix) return false; if (it === "all") return isTime(ix.h); return it[0] === "c" ? ix.c.i === it.slice(2) : x.a === it.slice(2); }
  function cmpHTML() {
    var head = '<section class="ov-card ov-ctl"><div class="ov-ctlrow"><div><span class="ov-fl">' + L("Was vergleichen?", "What to compare?") + "</span>" + seg("ck", [["items", L2("Dinge gegenüberstellen", "Compare things")], ["per", L2("Zeiträume vergleichen", "Compare periods")]], U.ck) + "</div>" +
      "<div><span class=\"ov-fl\">" + L("Durchschnitt über", "Average over") + "</span>" + seg("base", [["all", L2("alle Tage", "all days")], ["rec", L2("nur erfasste Tage", "logged days only")]], U.base) + "</div></div>";
    return U.ck === "per" ? head + perHTML() : head + itemsHTML();
  }
  function itemsHTML() {
    U.ci = (U.ci || []).filter(function (it) { return itemKey(it); });
    if (!U.ci.length) { var k0 = keys()[0]; U.ci = k0 ? catsOf(k0).slice(0, 2).map(function (c) { return "c:" + c.i; }) : []; }
    if (!U.ci.length) return '</section><section class="ov-card"><p class="ov-empty">' + L("Noch keine Kategorien mit Tätigkeiten.", "No categories with activities yet.") + "</p></section>";
    var key = itemKey(U.ci[0]); U.ci = U.ci.filter(function (it, k) { return k === 0 || itemKey(it) === key; });
    var level = key !== "time" && /:avg$/.test(key), Fm = fmtKey(key), Fd = fmtDiff(key), c0 = holderOf(key);
    var r = range(U.crng, U.crf, U.crt), BK = buckets(r, U.cstep), recAll = {}, nrec = 0;
    var S = U.ci.map(function (it, k) { return { id: it, name: itemName(it), col: PAL[k % PAL.length], v: BK.B.map(function () { return 0; }), tot: 0, cnt: 0, days: {}, dv: {} }; });
    D.e.forEach(function (x) {
      if (x.d < r.a || x.d > r.b) return; var ix = IX[x.a]; if (!ix || ukey(ix.h) !== key) return;
      if (!recAll[x.d]) { recAll[x.d] = 1; nrec++; }
      var v = shiftIn(ix.h, x.m);
      S.forEach(function (s) { if (itemMatch(s.id, x)) { s.cnt++; var o = s.dv[x.d] || (s.dv[x.d] = [0, 0]); o[0] += v; o[1]++; } });
    });
    S.forEach(function (s) {   // Tageswerte (Summe oder Mittel) → Eimer
      var k = BK.B.map(function () { return 0; }), mn = Infinity, mx = -Infinity, last = null, ld = "";
      Object.keys(s.dv).forEach(function (d) { var o = s.dv[d], dv = level ? o[0] / o[1] : o[0], i = BK.idx[d]; s.days[d] = 1; s.tot += dv; s.v[i] += dv; k[i]++; if (dv < mn) mn = dv; if (dv > mx) mx = dv; if (d > ld) { ld = d; last = dv; } });
      s.nd = Object.keys(s.days).length; s.mean = s.tot / Math.max(1, s.nd); s.min = mn; s.max = mx; s.last = last;
      if (level) s.v = s.v.map(function (x, i) { return k[i] ? x / k[i] : null; });
    });
    BK.B.forEach(function (b) { for (var d = b.a; d <= b.b; d = addD(d, 1)) if (recAll[d]) b.nrec++; });
    var nb = Math.max(1, U.base === "rec" ? nrec : r.n);
    if (!level && U.cval === "avg") S.forEach(function (s) { s.v = s.v.map(function (x, i) { var b = BK.B[i], n = U.base === "rec" ? b.nrec : b.n; return n ? x / n : 0; }); });
    CH.cmp = { labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: S, mode: U.cmode, avg: !level && U.cval === "avg", level: level, mean: level, time: key === "time", fmt: Fm };
    var slots = '<div class="ov-slots">' + U.ci.map(function (it, k) {
      return '<span class="ov-slot" style="--c:' + PAL[k % PAL.length] + '"><span class="ov-sw"></span><select data-ci="' + k + '">' + itemOptions(it, k ? key : null) + "</select>" + (U.ci.length > 1 ? '<button type="button" class="ov-ico ov-sm" data-x="crem" data-i="' + k + '" aria-label="' + L("Entfernen", "Remove") + '">' + ICO.del + "</button>" : "") + "</span>";
    }).join("") + (U.ci.length < 6 ? '<button type="button" class="ov-ghost ov-sm" data-x="cadd">' + ICO.plus + L("Hinzufügen", "Add") + "</button>" : "") + "</div>" +
      (key !== "time" ? '<p class="ov-note">' + L("Gegenübergestellt werden nur Dinge mit derselben Einheit wie das erste (", "Only things with the same unit as the first one can be compared (") + esc(unitName(c0)) + ").</p>" : "");
    var first = S[0], tab;
    if (level) tab = '<div class="ov-tw"><table class="ov-tab"><thead><tr><th>' + L("Name", "Name") + "</th><th>Ø</th><th>Min</th><th>Max</th><th>" + L("Letzter", "Latest") + "</th><th>" + L("Messtage", "Days") + "</th><th>" + L("Unterschied zu ", "Difference to ") + esc(first.name) + "</th></tr></thead><tbody>" +
      S.map(function (s, k) { return '<tr><td class="ov-tn"><span class="ov-sw" style="--c:' + s.col + '"></span>' + esc(s.name) + "</td><td><b>" + (s.nd ? Fm(s.mean) : "–") + "</b></td><td>" + (s.nd ? Fm(s.min) : "–") + "</td><td>" + (s.nd ? Fm(s.max) : "–") + "</td><td>" + (s.nd ? Fm(s.last) : "–") + "</td><td>" + s.nd + "</td><td>" + (k && s.nd && first.nd ? (s.mean >= first.mean ? "+" : "−") + Fd(Math.abs(s.mean - first.mean)) : "–") + "</td></tr>"; }).join("") + "</tbody></table></div>";
    else {
      var fd0 = first.tot / nb;
      tab = '<div class="ov-tw"><table class="ov-tab"><thead><tr><th>' + L("Name", "Name") + "</th><th>" + L("Gesamt", "Total") + "</th><th>" + L("Ø pro Tag", "Avg/day") + "</th><th>" + L("Ø pro Woche", "Avg/week") + "</th><th>" + L("Einträge", "Entries") + "</th><th>" + L("Ø je Eintrag", "Avg/entry") + "</th><th>" + L("Tage aktiv", "Active days") + "</th><th>" + L("Im Verhältnis zu ", "Relative to ") + esc(first.name) + "</th></tr></thead><tbody>" +
        S.map(function (s, k) {
          var dd = s.tot / nb;
          return '<tr><td class="ov-tn"><span class="ov-sw" style="--c:' + s.col + '"></span>' + esc(s.name) + "</td><td>" + Fm(s.tot) + "</td><td><b>" + Fm(dd) + "</b></td><td>" + Fm(dd * 7) + "</td><td>" + s.cnt + "</td><td>" + (s.cnt ? Fm(s.tot / s.cnt) : "–") + "</td><td>" + s.nd + "</td><td>" +
            (k === 0 ? "–" : fd0 > 0 ? "× " + num(dd / fd0, 2) + " (" + (dd >= fd0 ? "+" : "−") + Fm(Math.abs(dd - fd0)) + L(" pro Tag", " per day") + ")" : "–") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    return rangeControls("crng", "crf", "crt", RANGES) + slots + "</section>" +
      '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Gegenüberstellung", "Side by side") + '</h3><div class="ov-hctl">' + stepSeg("cstep") +
      (level ? "" : seg("cval", [["sum", L2("Summe", "Total")], ["avg", L2("Ø pro Tag", "Avg/day")]], U.cval)) + seg("cmode", [["line", L2("Linien", "Lines")], ["group", L2("Balken", "Bars")]], U.cmode) + "</div></div>" +
      legendHTML(S) + '<div class="ov-chart" data-ch="cmp"></div>' + tab + '<p class="ov-note">' + L("Tipp: Kategorien und einzelne Tätigkeiten lassen sich frei mischen, z. B. „Kreativ“ gegen „Geldarbeit“ oder „Einkaufen“ gegen „Kochen“.", "Tip: categories and single activities can be mixed freely, e.g. “Creative” vs “Paid work” or “Shopping” vs “Cooking”.") + "</p></section>";
  }
  function perHTML() {
    var key = fixKey("pk"), ra = range(U.pa, U.paf, U.pat), rb = range(U.pb, U.pbf, U.pbt), A = agg(ra, key, U.pby, {}), B = agg(rb, key, U.pby, {}), na = baseDays(ra, A), nbb = baseDays(rb, B), Fm = fmtKey(key), Fd = fmtDiff(key), level = A.avg;
    var ids = {}, rows = [];
    A.list.concat(B.list).forEach(function (g) { if (ids[g.id]) return; ids[g.id] = 1; rows.push(g); });
    var ord = {}; (U.pby === "act" ? Object.keys(IX).map(function (k) { return IX[k]; }).sort(function (p, q) { return p.ci - q.ci || p.ai - q.ai; }).map(function (x) { return x.a.i; }) : D.cats.map(function (c) { return c.i; })).forEach(function (id, i) { ord[id] = i; });
    rows.sort(function (p, q) { return ord[p.id] - ord[q.id]; });
    function get(X, id, n) { for (var i = 0; i < X.list.length; i++) if (X.list[i].id === id) return level ? X.list[i].mean : X.list[i].tot / n; return level ? null : 0; }
    var R = rows.map(function (g) { var a = get(A, g.id, na), b = get(B, g.id, nbb); return { g: g, a: a, b: b, d: a == null || b == null ? 0 : a - b, miss: a == null || b == null }; });
    var mx = R.reduce(function (m, x) { return Math.max(m, Math.abs(x.d)); }, 0) || 1;
    function sel(k, f, t, lab) {
      return '<div class="ov-pbox"><span class="ov-fl">' + lab + '</span><select data-u="' + k + '">' + PERIODS.map(function (p) { return '<option value="' + p[0] + '"' + (U[k] === p[0] ? " selected" : "") + ">" + p[1][lang] + "</option>"; }).join("") + "</select>" +
        (U[k] === "custom" ? '<div class="ov-f2"><input type="date" data-u="' + f + '" value="' + esc(U[f] || addD(today(), -29)) + '"><input type="date" data-u="' + t + '" value="' + esc(U[t] || today()) + '"></div>' : "") + "<small>" + rangeName(U[k], range(U[k], U[f], U[t])) + "</small></div>";
    }
    var h = keyChips("pk") + '<div class="ov-pers">' + sel("pa", "paf", "pat", L("Zeitraum A", "Period A")) + '<span class="ov-vs">vs.</span>' + sel("pb", "pbf", "pbt", L("Zeitraum B", "Period B")) + "</div>" +
      '<div class="ov-ctlrow"><div><span class="ov-fl">' + L("Gruppieren", "Group by") + "</span>" + seg("pby", [["cat", L2("Kategorien", "Categories")], ["act", L2("Tätigkeiten", "Activities")]], U.pby) + "</div></div></section>";
    if (!R.length) return h + '<section class="ov-card"><p class="ov-empty">' + L("In beiden Zeiträumen gibt es noch keine Einträge.", "There are no entries in either period yet.") + "</p></section>";
    return h + '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + (level ? L("Durchschnitt: A gegen B", "Average: A vs B") : L("Ø pro Tag: A gegen B", "Avg per day: A vs B")) + '</h3><small>' + L("Balken = Unterschied", "bar = difference") + (level ? "" : L(" pro Tag", " per day")) + "</small></div>" +
      '<div class="ov-dv"><div class="ov-dvh"><span></span><span class="ov-dvm"><span>' + L("weniger in A", "less in A") + "</span><span>" + L("mehr in A", "more in A") + "</span></span><span></span></div>" + R.map(function (x) {
        var w = Math.abs(x.d) / mx * 50;
        return '<div class="ov-dvr"><span class="ov-hbn"><span class="ov-sw" style="--c:' + x.g.col + '"></span>' + esc(x.g.name) + (x.g.cat ? "<small>" + esc(x.g.cat) + "</small>" : "") + "</span>" +
          '<span class="ov-dvt"><span class="ov-dvb ' + (x.d >= 0 ? "pos" : "neg") + '" style="' + (x.d >= 0 ? "left:50%" : "right:50%") + ";width:" + Math.max(x.d ? 0.5 : 0, w) + '%"></span></span>' +
          '<span class="ov-hbv"><b>' + (x.miss ? "–" : Math.abs(x.d) < 1e-9 ? "±0" : (x.d > 0 ? "+" : "−") + Fd(Math.abs(x.d))) + "</b><small>A " + (x.a == null ? "–" : Fm(x.a)) + " · B " + (x.b == null ? "–" : Fm(x.b)) + "</small></span></div>";
      }).join("") + "</div>" +
      '<p class="ov-note">' + (level ? L("Verglichen wird der Durchschnitt aller Tage mit Wert.", "Compared by the average over all days with a value.") :
        L("Verglichen wird der Durchschnitt pro Tag, damit unterschiedlich lange Zeiträume fair sind (A: ", "Compared by average per day so that periods of different length are fair (A: ") + na + L(" Tage, B: ", " days, B: ") + nbb + L(" Tage). Insgesamt: A ", " days). In total: A ") + Fm(A.tot / na) + L(" pro Tag, B ", " per day, B ") + Fm(B.tot / nbb) + L(" pro Tag.", " per day.")) + "</p></section>";
  }

  // ---------- Tab: Kategorien ----------
  function counts() { var o = {}; D.e.forEach(function (x) { var c = o[x.a] || (o[x.a] = { n: 0, m: 0 }); c.n++; c.m += x.m; }); return o; }
  function unitSel(attr, id, u) { return '<select ' + attr + (id ? ' data-c="' + id + '"' : "") + ' aria-label="' + L("Einheit", "Unit") + '">' + UORDER.map(function (k) { return '<option value="' + k + '"' + (u === k ? " selected" : "") + ">" + UNITS[k].n[lang] + "</option>"; }).join("") + "</select>"; }
  function ivSel(attr, id, iv) { return '<select ' + attr + (id ? ' data-c="' + id + '"' : "") + ' aria-label="' + L("Abfrage", "Check-in") + '">' + IVS.map(function (x) { return '<option value="' + x[0] + '"' + (iv === x[0] ? " selected" : "") + ">" + x[1][lang] + "</option>"; }).join("") + "</select>"; }
  function gSel(attr, id, g) { return '<select ' + attr + (id ? ' data-c="' + id + '"' : "") + ' aria-label="' + L("Auswertung", "Evaluation") + '"><option value="sum"' + (g === "sum" ? " selected" : "") + ">" + L("Summe (z. B. Schritte, Ausgaben)", "Total (e.g. steps, spending)") + '</option><option value="avg"' + (g === "avg" ? " selected" : "") + ">" + L("Durchschnitt (z. B. Gewicht)", "Average (e.g. weight)") + "</option></select>"; }
  function catsHTML() {
    var C = counts(), N = V.nc;
    var newc = '<section class="ov-card ov-newc"><div class="ov-h"><h3>' + L("Neue Kategorie", "New category") + "</h3></div>" +
      '<div class="ov-ncg"><label class="ov-f">' + L("Name", "Name") + '<input type="text" id="ov-ncat" maxlength="60" data-nc="n" value="' + esc(N.n) + '" placeholder="' + L("z. B. Schritte, Ausgaben, Gewicht", "e.g. Steps, Spending, Weight") + '"></label>' +
      '<label class="ov-f">' + L("Was wird gemessen?", "What is measured?") + unitSel('data-nc="u"', "", N.u) + "</label>" +
      (N.u === "custom" ? '<label class="ov-f">' + L("Name der Einheit", "Unit name") + '<input type="text" maxlength="20" data-nc="cu" value="' + esc(N.cu) + '" placeholder="' + L("z. B. Seiten, Tassen, Punkte", "e.g. pages, cups, points") + '"></label>' : "") +
      (N.u !== "time" ? '<label class="ov-f">' + L("Auswertung", "Evaluation") + gSel('data-nc="g"', "", N.g) + "</label>" : "") +
      '<label class="ov-f">' + L("Abfrage", "Check-in") + ivSel('data-nc="iv"', "", N.iv) + "</label>" +
      (N.iv === "n" ? '<label class="ov-f">' + L("Alle … Tage", "Every … days") + '<input type="number" min="1" max="366" data-nc="ivn" value="' + esc(N.ivn) + '"></label>' : "") + "</div>" +
      '<p class="ov-note">' + (N.u === "time" ? L("Zeit-Kategorien bekommen danach eigene Tätigkeiten (z. B. „Musik“ → „Produzieren“, „Mischen“). ", "Time categories then get their own activities (e.g. “Music” → “Producing”, “Mixing”). ") : L("Werte-Kategorien sind sofort fertig; du kannst später Unterpunkte anlegen (z. B. „Ausgaben“ → „Essen“, „Freizeit“). ", "Value categories are ready right away; you can add sub-items later (e.g. “Spending” → “Food”, “Leisure”). ")) +
      (N.iv !== "none" ? L("Ab morgen fragt OvrView jeden neuen Zeitraum ab (der Tag wechselt um 5:00).", "From tomorrow OvrView asks for each new period (the day changes at 5:00).") : "") + "</p>" +
      '<div class="ov-btns"><button type="button" class="ov-pri" data-x="addcat">' + ICO.plus + L("Kategorie anlegen", "Create category") + "</button></div></section>";
    return newc + '<section class="ov-card"><div class="ov-h"><h3>' + L("Deine Kategorien", "Your categories") + "</h3></div><p class=\"ov-note\">" + L("Namen, Farben, Einheit und Abfrage änderst du direkt im Feld. Die Einheit der Kategorie gilt für alle Tätigkeiten darin – jede Tätigkeit kann aber ihre eigene bekommen (z. B. in „Alltag“: Einkaufen als Zeit, Schritte als Anzahl, Wasser in Litern). Tätigkeiten lassen sich in andere Kategorien verschieben, ihre Einträge und ihre Einheit wandern mit.", "Change names, colours, unit and check-in right in the field. The category's unit applies to all its activities – but each activity can have its own (e.g. in “Everyday”: shopping as time, steps as a count, water in litres). Activities can be moved to other categories; their entries and unit move with them.") + "</p>" +
      '<div class="ov-mgr">' + D.cats.map(function (c, ci) {
        var cn = 0, cm = 0; c.a.forEach(function (a) { if (C[a.i]) { cn += C[a.i].n; if (isTime(hOf(c, a))) cm += C[a.i].m; } });
        var same = D.cats;
        return '<div class="ov-mc" style="--c:' + c.c + '"><div class="ov-mch"><input type="color" value="' + c.c + '" data-mc="col" data-c="' + c.i + '" aria-label="' + L("Farbe", "Colour") + '"><input type="text" class="ov-mn" value="' + esc(c.n) + '" maxlength="60" data-mc="name" data-c="' + c.i + '" aria-label="' + L("Name der Kategorie", "Category name") + '">' +
          "<small>" + cn + " " + L("Einträge", "entries") + (cm ? " · " + fm(cm) : "") + "</small>" +
          '<span class="ov-eb"><button type="button" class="ov-ico ov-sm" data-x="cup" data-c="' + c.i + '"' + (ci ? "" : " disabled") + ' aria-label="' + L("Nach oben", "Move up") + '">' + ICO.up + '</button><button type="button" class="ov-ico ov-sm" data-x="cdown" data-c="' + c.i + '"' + (ci < D.cats.length - 1 ? "" : " disabled") + ' aria-label="' + L("Nach unten", "Move down") + '">' + ICO.down + '</button><button type="button" class="ov-ico ov-sm" data-x="cdel" data-c="' + c.i + '" aria-label="' + L("Kategorie löschen", "Delete category") + '" title="' + L("Kategorie löschen", "Delete category") + '">' + ICO.del + "</button></span></div>" +
          '<div class="ov-mset"><label class="ov-f">' + L("Einheit (Standard)", "Unit (default)") + unitSel('data-mc="u"', c.i, cu(c)) + "</label>" +
          (cu(c) === "custom" ? '<label class="ov-f">' + L("Name der Einheit", "Unit name") + '<input type="text" maxlength="20" data-mc="cu" data-c="' + c.i + '" value="' + esc(c.cu) + '"></label>' : "") +
          (isTime(c) ? "" : '<label class="ov-f">' + L("Auswertung", "Evaluation") + gSel('data-mc="g"', c.i, c.g) + "</label>") +
          '<label class="ov-f">' + L("Abfrage", "Check-in") + ivSel('data-mc="iv"', c.i, c.iv) + "</label>" +
          (c.iv === "n" ? '<label class="ov-f">' + L("Alle … Tage", "Every … days") + '<input type="number" min="1" max="366" data-mc="ivn" data-c="' + c.i + '" value="' + c.ivn + '"></label>' : "") + "</div>" +
          '<ul class="ov-mal">' + c.a.map(function (a, ai) {
            var k = C[a.i], h = hOf(c, a);
            return '<li><span class="ov-sw" style="--c:' + actCol(c, ai) + '"></span><input type="text" value="' + esc(a.n) + '" maxlength="60" data-ma="name" data-a="' + a.i + '" aria-label="' + L("Name der Tätigkeit", "Activity name") + '">' +
              "<small>" + (k ? k.n + L(" Einträge", " entries") + " · " + (isTime(h) ? fm(k.m) : esc(unitName(h))) : L("noch leer", "empty") + (a.u ? " · " + esc(unitName(h)) : "")) + "</small>" +
              '<span class="ov-mau">' + (same.length > 1 ? '<select data-ma="move" data-a="' + a.i + '" aria-label="' + L("In Kategorie verschieben", "Move to category") + '">' + same.map(function (o) { return '<option value="' + o.i + '"' + (o.i === c.i ? " selected" : "") + ">" + esc(o.n) + "</option>"; }).join("") + "</select>" : "") + actUnitSel(c, a) + (a.u === "custom" ? '<input type="text" maxlength="20" data-ma="cu" data-a="' + a.i + '" value="' + esc(a.cu) + '" placeholder="' + L("Name der Einheit", "Unit name") + '">' : "") +
              (a.u && a.u !== "time" ? gSel('data-ma="g" data-a="' + a.i + '"', "", a.g) : "") + "</span>" +
              '<span class="ov-eb"><button type="button" class="ov-ico ov-sm" data-x="aup" data-a="' + a.i + '"' + (ai ? "" : " disabled") + ' aria-label="' + L("Nach oben", "Move up") + '">' + ICO.up + '</button><button type="button" class="ov-ico ov-sm" data-x="adown" data-a="' + a.i + '"' + (ai < c.a.length - 1 ? "" : " disabled") + ' aria-label="' + L("Nach unten", "Move down") + '">' + ICO.down + '</button><button type="button" class="ov-ico ov-sm" data-x="adel" data-a="' + a.i + '" aria-label="' + L("Tätigkeit löschen", "Delete activity") + '">' + ICO.del + "</button></span></li>";
          }).join("") + '<li class="ov-madd"><input type="text" maxlength="60" placeholder="' + (isTime(c) ? L("Neue Tätigkeit …", "New activity …") : L("Neuer Unterpunkt …", "New sub-item …")) + '" data-newin="' + c.i + '">' + newUnitSel(c) + '<button type="button" class="ov-ghost ov-sm" data-x="addact2" data-c="' + c.i + '">' + ICO.plus + L("Hinzufügen", "Add") + "</button></li></ul></div>";
      }).join("") + "</div></section>";
  }
  function actUnitSel(c, a) {   // Einheit einer Tätigkeit: leer = wie die Kategorie
    return '<select data-ma="u" data-a="' + a.i + '" aria-label="' + L("Einheit", "Unit") + '"><option value=""' + (a.u ? "" : " selected") + ">" + L("Einheit wie Kategorie (", "Unit as category (") + esc(unitName(c)) + ")</option>" +
      UORDER.map(function (k) { return '<option value="' + k + '"' + (a.u === k ? " selected" : "") + ">" + UNITS[k].n[lang] + "</option>"; }).join("") + "</select>";
  }
  function newUnitSel(c) {
    return '<select data-newu="' + c.i + '" aria-label="' + L("Einheit", "Unit") + '"><option value="">' + L("wie Kategorie", "as category") + "</option>" +
      UORDER.map(function (k) { return '<option value="' + k + '">' + UNITS[k].n[lang] + "</option>"; }).join("") + "</select>";
  }
  function addAct(cid, name, u) {
    var c = catById(cid); name = String(name || "").trim().slice(0, 60); if (!c || !name) return null;
    var a = { i: uid(), n: name };
    if (u && UNITS[u]) { a.u = u; a.g = UNITS[u].g; a.cu = ""; normAct(a, c); }
    c.a.push(a); reindex(); save(); return a;
  }
  function newUnitOf(cid) { var s = V.root.querySelector('[data-newu="' + cid + '"]'); return s ? s.value : ""; }
  function moveIn(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  function addCat() {
    var N = V.nc, nm = String(N.n || "").trim().slice(0, 60);
    if (!nm) { var nc = V.root.querySelector("#ov-ncat"); if (nc) nc.focus(); toast(L("Gib der Kategorie einen Namen.", "Give the category a name.")); return; }
    if (N.u === "custom" && !String(N.cu || "").trim()) { toast(L("Gib der eigenen Einheit einen Namen (z. B. Seiten).", "Give the custom unit a name (e.g. pages).")); return; }
    var used = {}; D.cats.forEach(function (c) { used[c.c.toLowerCase()] = 1; }); var col = PAL.filter(function (p) { return !used[p]; })[0] || "#" + ((Math.random() * 0xffffff) | 0).toString(16).padStart(6, "0");
    var c = { i: uid(), n: nm, c: col, u: N.u, g: N.u === "time" ? "sum" : N.g, cu: String(N.cu || "").trim().slice(0, 20), iv: N.iv, ivn: Math.max(1, Math.min(366, +N.ivn || 7)), t0: today(), a: [] };
    if (N.u !== "time") c.a.push({ i: uid(), n: nm });
    D.cats.push(c); reindex(); save();
    V.nc = { n: "", u: N.u, cu: "", g: UNITS[N.u].g, iv: N.iv, ivn: N.ivn };
    render();
    if (N.u === "time") { var last = V.root.querySelectorAll("[data-newin]"); if (last.length) last[last.length - 1].focus(); toast(L("Kategorie angelegt – jetzt Tätigkeiten hinzufügen.", "Category created – now add activities.")); }
    else toast(L("„", "“") + nm + L("“ angelegt. ", "” created. ") + (c.iv !== "none" ? L("OvrView fragt ab morgen danach.", "OvrView will ask for it from tomorrow.") : L("Eintragen unter „Eintragen“.", "Log it under “Log”.")), false, 5000);
  }

  // ---------- Tab: Daten ----------
  function dataHTML() {
    var first = null, nAct = 0, demo = 0; D.e.forEach(function (x) { if (!first || x.d < first) first = x.d; if (x.z) demo++; }); D.cats.forEach(function (c) { nAct += c.a.length; });
    var size = 0; try { size = (localStorage.getItem(KEY) || "").length; } catch (e) {}
    return '<div class="ov-two"><section class="ov-card"><div class="ov-h"><h3>' + L("Backup", "Backup") + "</h3></div>" +
      '<p>' + L("Deine Daten liegen nur in diesem Browser auf diesem Gerät. Wenn du den Browser-Speicher löschst, den Browser wechselst oder etwas schiefgeht, sind sie weg. Ein Backup ist eine Datei mit allem: Kategorien, Tätigkeiten, Einträge.", "Your data lives only in this browser on this device. If you clear browser storage, switch browsers or something goes wrong, it's gone. A backup is a file with everything: categories, activities, entries.") + "</p>" +
      '<p class="ov-bk">' + L("Letztes Backup: ", "Last backup: ") + "<b>" + (D.bk ? new Date(D.bk).toLocaleString(loc(), { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : L("noch keins", "none yet")) + "</b></p>" +
      '<div class="ov-btns"><button type="button" class="ov-pri ov-big" data-x="exp">' + L("Backup speichern (.json)", "Save backup (.json)") + "</button></div>" +
      '<h4>' + L("Backup laden", "Load backup") + "</h4><p class=\"ov-note\">" + L("„Ersetzen“ tauscht alles gegen das Backup (der jetzige Stand lässt sich danach noch rückgängig machen). „Zusammenführen“ fügt nur hinzu, was hier noch fehlt – praktisch, um Einträge von einem zweiten Gerät zu übernehmen.", "“Replace” swaps everything for the backup (the current state can still be undone afterwards). “Merge” only adds what is missing here – handy for bringing in entries from a second device.") + "</p>" +
      '<div class="ov-btns"><button type="button" class="ov-ghost" data-x="imp" data-k="rep">' + L("Ersetzen …", "Replace …") + '</button><button type="button" class="ov-ghost" data-x="imp" data-k="mer">' + L("Zusammenführen …", "Merge …") + "</button></div>" +
      '<h4>' + L("Tabelle", "Spreadsheet") + "</h4><p class=\"ov-note\">" + L("Alle Einträge als CSV für Excel, Numbers oder Google Tabellen.", "All entries as CSV for Excel, Numbers or Google Sheets.") + '</p><div class="ov-btns"><button type="button" class="ov-ghost" data-x="csv">' + L("CSV exportieren", "Export CSV") + "</button></div></section>" +
      '<section class="ov-card"><div class="ov-h"><h3>' + L("Stand", "Status") + "</h3></div>" +
      '<div class="ov-kpis ov-kpis2">' + kpiHTML(L("Einträge", "Entries"), D.e.length.toLocaleString(loc()), first ? L("seit ", "since ") + fd(first, { day: "numeric", month: "long", year: "numeric" }) : "–") +
      kpiHTML(L("Kategorien", "Categories"), D.cats.length, nAct + " " + L("Tätigkeiten", "activities")) + kpiHTML(L("Speicher", "Storage"), num(size / 1024, 0) + " KB", V.persist == null ? "" : V.persist ? L("vom Browser geschützt", "protected by the browser") : L("nicht dauerhaft geschützt", "not persistently protected")) + "</div>" +
      '<h4>' + L("Ausprobieren", "Try it out") + "</h4><p class=\"ov-note\">" + L("Beispieldaten füllen die letzten 60 Tage, damit du die Diagramme siehst. Sie sind markiert und lassen sich mit einem Klick wieder entfernen, deine eigenen Einträge bleiben.", "Sample data fills the last 60 days so you can see the charts. It is marked and can be removed with one click; your own entries stay.") + "</p>" +
      '<div class="ov-btns">' + (demo ? '<button type="button" class="ov-ghost" data-x="demodel">' + L("Beispieldaten entfernen", "Remove sample data") + " (" + demo + ")</button>" : '<button type="button" class="ov-ghost" data-x="demo">' + L("Beispieldaten laden", "Load sample data") + "</button>") + "</div>" +
      '<h4>' + L("Neu anfangen", "Start over") + '</h4><div class="ov-btns"><button type="button" class="ov-ghost ov-danger" data-x="wipe">' + L("Alle Einträge löschen", "Delete all entries") + '</button><button type="button" class="ov-ghost ov-danger" data-x="reset">' + L("Alles zurücksetzen", "Reset everything") + "</button></div></section></div>";
  }
  function download(name, text, type) {
    var b = new Blob([text], { type: type }), u = URL.createObjectURL(b), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function exportBackup() {
    D.bk = Date.now(); save();
    var o = { typ: "ovrview-backup", app: "OvrView", version: VERSION, datum: new Date().toISOString(), daten: D };
    download("OvrView_Backup_" + today() + ".json", JSON.stringify(o, null, 1), "application/json");
    render(); toast(L("Backup gespeichert. Leg die Datei am besten auch in eine Cloud oder auf einen Stick.", "Backup saved. Best also keep the file in a cloud or on a stick."));
  }
  function exportCSV() {
    var de = lang !== "en", sep = de ? ";" : ",", q = function (s) { s = String(s == null ? "" : s); return /[";,\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var dn = function (v) { var s = String(Math.round(v * 1e4) / 1e4); return de ? s.replace(".", ",") : s; };
    var rows = [[L("Datum", "Date"), L("Von", "From"), L("Bis", "To"), L("Wert", "Value"), L("Einheit", "Unit"), L("Stunden", "Hours"), L("Kategorie", "Category"), L("Tätigkeit", "Activity"), L("Notiz", "Note")].join(sep)];
    D.e.slice().sort(function (p, q2) { return p.d < q2.d ? -1 : p.d > q2.d ? 1 : (sortKey(p.s) || 0) - (sortKey(q2.s) || 0); }).forEach(function (x) {
      var ix = IX[x.a]; if (!ix) return; var c = ix.h, u = cu(c), s = hm2m(x.s);
      rows.push([x.d, x.s || "", s != null ? m2hm(s + x.m) : "", u === "clock" ? m2hm(x.m) : dn(x.m), q(u === "time" ? "min" : u === "clock" ? L("Uhrzeit", "time of day") : sym(c) || unitName(c)), u === "time" ? dn(Math.round(x.m / 60 * 100) / 100) : "", q(ix.c.n), q(ix.a.n), q(x.n || "")].join(sep));
    });
    download("OvrView_Eintraege_" + today() + ".csv", "\ufeff" + rows.join("\r\n"), "text/csv");
  }
  function importFile(file, mode) {
    var rd = new FileReader();
    rd.onload = function () {
      var o = null; try { o = JSON.parse(rd.result); } catch (e) {}
      var data = o && o.typ === "ovrview-backup" ? clean(o.daten) : clean(o);
      if (!data) { toast(L("Das ist keine gültige OvrView-Backup-Datei.", "This is not a valid OvrView backup file."), null, 6000); return; }
      snap();
      if (mode === "rep") { var bk = D.bk; D = data; D.bk = Math.max(bk, data.bk); reindex(); save(); render(); toast(L("Backup geladen: ", "Backup loaded: ") + D.e.length + L(" Einträge.", " entries."), true, 9000); return; }
      var map = {}, addC = 0, addA = 0, addE = 0;
      data.cats.forEach(function (c) {
        var mine = catById(c.i) || D.cats.filter(function (x) { return x.n.toLowerCase() === c.n.toLowerCase(); })[0];
        if (!mine) { mine = Object.assign({}, c, { a: [] }); D.cats.push(mine); addC++; }
        if (data.ask[c.i] && (!D.ask[mine.i] || D.ask[mine.i] < data.ask[c.i])) D.ask[mine.i] = data.ask[c.i];
        c.a.forEach(function (a) {
          var ma = IX[a.i] && IX[a.i].c === mine ? IX[a.i].a : mine.a.filter(function (x) { return x.n.toLowerCase() === a.n.toLowerCase(); })[0];
          if (!ma) { ma = { i: IX[a.i] ? uid() : a.i, n: a.n }; var ah = hOf(c, a); if (!sameUnit(ah, mine)) { ma.u = ah.u; ma.g = ah.g; ma.cu = ah.cu; } mine.a.push(ma); addA++; }
          map[a.i] = ma.i;
        });
        reindex();
      });
      var have = {}; D.e.forEach(function (x) { have[x.i] = 1; });
      data.e.forEach(function (x) { if (have[x.i] || !map[x.a]) return; D.e.push(Object.assign({}, x, { a: map[x.a] })); addE++; });
      reindex(); save(); render();
      toast(L("Zusammengeführt: ", "Merged: ") + addE + L(" Einträge, ", " entries, ") + addA + L(" Tätigkeiten, ", " activities, ") + addC + L(" Kategorien neu.", " categories new."), true, 9000);
    };
    rd.readAsText(file);
  }
  function demoData() {
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(4242);
    var tc = D.cats.filter(isTime);
    function act(ci, ai) { var c = tc[ci]; return c && c.a[ai] ? c.a[ai].i : null; }
    var td = today(), n = 0;
    for (var k = 59; k >= 0; k--) {
      var d = addD(td, -k), w = dow(d), we = w >= 5;
      var plan = [[3, 0, 400 + rnd() * 90, "23:30"], [3, 1, 25 + rnd() * 20, "07:30"], [3, 1, 30 + rnd() * 25, "13:00"], [3, 1, 35 + rnd() * 25, "19:30"], [3, 3, 30 + rnd() * 15, "07:00"]];
      if (!we) { plan.push([0, 0, 420 + rnd() * 80, "09:00"]); plan.push([4, 1, 25 + rnd() * 15, "08:25"]); plan.push([4, 1, 25 + rnd() * 20, "17:10"]); }
      if (rnd() < (we ? 0.8 : 0.55)) plan.push([1, rnd() < 0.6 ? 0 : 1, 60 + rnd() * 150, "20:30"]);
      if (rnd() < 0.4) plan.push([1, 2, 45 + rnd() * 90, "18:00"]);
      if (rnd() < (we ? 0.7 : 0.3)) plan.push([2, rnd() < 0.5 ? 0 : 3, 90 + rnd() * 150, "19:00"]);
      if (rnd() < 0.5) plan.push([2, 2, 15 + rnd() * 30, "21:45"]);
      if (rnd() < 0.55) plan.push([5, 0, 20 + rnd() * 25, "18:15"]);
      if (rnd() < 0.35) plan.push([5, 1, 30 + rnd() * 40, "11:00"]);
      if (rnd() < 0.4) plan.push([3, 2, 30 + rnd() * 30, "18:45"]);
      if (rnd() < 0.45) plan.push([6, 0, 45 + rnd() * 45, "17:30"]);
      if (rnd() < 0.6) plan.push([6, 1, 40 + rnd() * 80, "21:30"]);
      if (rnd() < 0.3) plan.push([4, 3, 20 + rnd() * 40, "16:00"]);
      if (!we && rnd() < 0.3) plan.push([0, 2, 30 + rnd() * 40, "16:30"]);
      var sum = 0; plan = plan.filter(function (p) { sum += p[2]; return sum <= 1260; });
      plan.forEach(function (p) { var a = act(p[0], p[1]); if (!a) return; D.e.push({ i: uid() + n, d: d, a: a, m: Math.round(p[2] / 5) * 5, s: p[3], z: 1 }); n++; });
      D.cats.forEach(function (cat) { cat.a.forEach(function (aa) {   // Werte-Tätigkeiten bekommen plausible Beispielwerte
        var c = hOf(cat, aa); if (isTime(c) || rnd() < 0.12) return; var u = cu(c), v;
        if (u === "clock") v = 390 + Math.round(rnd() * 90 / 5) * 5 + (we ? 60 : 0); else if (u === "count") v = Math.round(4000 + rnd() * 9000 + (we ? 2000 : 0)); else if (u === "eur") v = Math.round((8 + rnd() * 40) * 100) / 100;
        else if (u === "kg") v = Math.round((76 + Math.sin(k / 9) * 0.8 + rnd() * 0.6) * 10) / 10; else if (u === "l") v = Math.round((1.2 + rnd() * 1.4) * 10) / 10; else if (u === "km") v = Math.round(rnd() * 25 * 10) / 10; else if (u === "m") v = Math.round(rnd() * 3000); else if (u === "temp") v = Math.round((19 + rnd() * 4) * 10) / 10; else if (u === "pct") v = Math.round(40 + rnd() * 50); else v = Math.round(rnd() * 10 * 10) / 10;
        if (!validVal(c, v)) return; D.e.push({ i: uid() + n, d: d, a: aa.i, m: v, z: 1 }); n++;
      }); });
    }
    return n;
  }

  // ---------- Diagramme (SVG, Breite = Platz im Kasten) ----------
  function nice(x) { if (!(x > 0)) return 1; var p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function axTime(max) {
    if (!(max > 0)) max = 60;
    if (max < 90) { var st = [5, 10, 15, 20, 30].filter(function (s) { return max / s <= 5; })[0] || 30; return { min: 0, step: st, max: Math.ceil(max / st) * st, fmt: function (v) { return v ? v + " min" : "0"; } }; }
    var h = max / 60, sh = [0.5, 1, 2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].filter(function (s) { return h / s <= 5; })[0] || 10000;
    return { min: 0, step: sh * 60, max: Math.ceil(h / sh) * sh * 60, fmt: function (v) { return v ? num(v / 60) + " h" : "0"; } };
  }
  function axis(C, vals) {
    if (C.mode === "pct") return { min: 0, max: 100, step: 25, fmt: function (v) { return v + " %"; } };
    var lo = Infinity, hi = -Infinity; vals.forEach(function (v) { if (v == null) return; if (v < lo) lo = v; if (v > hi) hi = v; });
    if (lo === Infinity) { lo = 0; hi = 1; }
    if (!C.level) { if (C.time) return axTime(hi); lo = Math.min(0, lo); var st = nice((hi - lo) / 4 || 1); return { min: Math.floor(lo / st) * st, max: Math.max(st, Math.ceil(hi / st) * st), step: st, fmt: function (v) { return v ? C.fmt(v) : "0"; } }; }
    var clock = /^\d\d:\d\d$/.test(C.fmt(0));
    var span = hi - lo, padv = span ? span * 0.2 : (clock ? 30 : Math.max(Math.abs(hi) * 0.05, 1)); lo -= padv; hi += padv;
    var s2 = clock ? ([5, 10, 15, 30, 60, 120, 180, 240, 360].filter(function (s) { return (hi - lo) / s <= 5; })[0] || 360) : nice((hi - lo) / 4);
    var mn = Math.floor(lo / s2) * s2, mxv = Math.ceil(hi / s2) * s2; if (!clock && lo + padv >= 0 && mn < 0) mn = 0;
    return { min: mn, max: mxv, step: s2, fmt: C.fmt };
  }
  function drawCharts() {
    if (!V) return;
    V.root.querySelectorAll("[data-ch]").forEach(function (el) { var C = CH[el.getAttribute("data-ch")]; if (C) drawCol(el, C, el.getAttribute("data-ch")); });
  }
  function drawCol(el, C, id) {
    var w = Math.max(260, el.clientWidth || 600), h = C.h || (w < 520 ? 220 : 270), ml = 62, mr = 8, mt = 12, mb = 28, pw = w - ml - mr, ph = h - mt - mb, n = C.labels.length, S = C.series;
    var tot = C.labels.map(function (_, i) { return S.reduce(function (s, x) { return s + Math.abs(x.v[i] || 0); }, 0); }), vals = [];
    if (C.mode === "line" || C.mode === "group") S.forEach(function (s) { s.v.forEach(function (v) { vals.push(v); }); });
    else C.labels.forEach(function (_, i) { var p = 0, q = 0; S.forEach(function (x) { var v = x.v[i] || 0; if (v > 0) p += v; else q += v; }); vals.push(C.mode === "pct" ? 100 : p, q); });
    var ax = axis(C, vals);
    var y = function (v) { return mt + ph - ((v - ax.min) / (ax.max - ax.min)) * ph; }, bw = pw / n, x0 = function (i) { return ml + i * bw; }, base = y(Math.max(ax.min, 0));
    var o = "";
    for (var v = ax.min, guard = 0; v <= ax.max + 1e-6 && guard < 30; v += ax.step, guard++) o += '<line class="ov-gl" x1="' + ml + '" x2="' + (w - mr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="ov-yl" x="' + (ml - 7) + '" y="' + (y(v) + 4).toFixed(1) + '">' + esc(ax.fmt(Math.round(v * 1e6) / 1e6)) + "</text>";
    var bar = Math.max(2, Math.min(56, bw * (n > 40 ? 0.86 : 0.68))), gap = n > 60 ? 0 : 1;
    if (C.mode === "line") {
      S.forEach(function (s) {
        var sg = [], segs = [];
        s.v.forEach(function (val, i) { if (val == null) { if (!C.level && sg.length) { segs.push(sg); sg = []; } return; }   /* Durchschnitts-Werte: Lücken überbrücken */ sg.push((x0(i) + bw / 2).toFixed(1) + "," + y(val).toFixed(1)); });
        if (sg.length) segs.push(sg);
        segs.forEach(function (q) { if (q.length > 1) o += '<polyline class="ov-ln" points="' + q.join(" ") + '" style="stroke:' + s.col + '"/>'; });
        s.v.forEach(function (val, i) { if (val == null) return; var lone = (i === 0 || s.v[i - 1] == null) && (i === n - 1 || s.v[i + 1] == null); if (n <= 45 || lone) o += '<circle class="ov-dt" cx="' + (x0(i) + bw / 2).toFixed(1) + '" cy="' + y(val).toFixed(1) + '" r="4" style="fill:' + s.col + '"/>'; });
      });
    } else if (C.mode === "group") {
      var k = S.length, gw = k === 1 ? bar : Math.min(bw * 0.8, 22 * k + 4), sw = gw / k, yb = C.level ? mt + ph : base;
      C.labels.forEach(function (_, i) { S.forEach(function (s, j) { var val = s.v[i]; if (val == null || (!C.level && !val)) return; var yy = y(val), top = Math.min(yy, yb), hh = Math.abs(yb - yy); o += '<rect x="' + (x0(i) + (bw - gw) / 2 + j * sw + 0.5).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + Math.max(1, sw - 1).toFixed(1) + '" height="' + Math.max(1, hh).toFixed(1) + '" rx="2" style="fill:' + s.col + '"/>'; }); });
    } else {
      C.labels.forEach(function (_, i) {
        var accP = 0, accN = 0, bx = x0(i) + (bw - bar) / 2;
        S.forEach(function (s) {
          var val = C.mode === "pct" ? (tot[i] ? Math.abs(s.v[i] || 0) / tot[i] * 100 : 0) : (s.v[i] || 0); if (!val) return;
          var y1, y0; if (val > 0) { y1 = y(accP + val); y0 = y(accP); accP += val; } else { y1 = y(accN); y0 = y(accN + val); accN += val; }
          o += '<rect x="' + bx.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bar.toFixed(1) + '" height="' + Math.max(0.5, y0 - y1 - gap).toFixed(1) + '" style="fill:' + s.col + '"/>';
        });
      });
    }
    o += '<line class="ov-ax" x1="' + ml + '" x2="' + (w - mr) + '" y1="' + (mt + ph) + '" y2="' + (mt + ph) + '"/>';
    var maxL = Math.max(2, Math.floor(pw / 62)), step = Math.ceil(n / maxL);
    C.labels.forEach(function (l, i) { if (i % step === 0) o += '<text class="ov-xl" x="' + (x0(i) + bw / 2).toFixed(1) + '" y="' + (h - 8) + '">' + esc(l) + "</text>"; });
    C.labels.forEach(function (_, i) { o += '<rect class="ov-hit" data-hit="' + id + ":" + i + '" x="' + x0(i).toFixed(1) + '" y="' + mt + '" width="' + bw.toFixed(1) + '" height="' + ph + '"/>'; });
    el.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + L("Diagramm", "Chart") + '">' + o + "</svg>";
  }
  function tipFor(key) {
    var p = key.split(":"), C = CH[p[0]], i = +p[1]; if (!C) return "";
    var tot = C.series.reduce(function (s, x) { return s + Math.abs(x.v[i] || 0); }, 0), sal = C.series.reduce(function (s, x) { return s + (x.v[i] || 0); }, 0), sum = !C.level;
    var rows = C.series.map(function (s) { return { s: s, v: s.v[i] }; }).filter(function (r) { return r.v != null && (C.level || r.v !== 0); }).sort(function (a, b) { return b.v - a.v; });
    return "<b>" + esc(C.full[i]) + "</b>" + (C.avg ? '<span class="ov-tsub">' + L("Ø pro Tag", "avg per day") + "</span>" : C.mean ? '<span class="ov-tsub">' + L("Durchschnitt", "average") + "</span>" : "") +
      (rows.length ? rows.map(function (r) { return '<span class="ov-tr"><span class="ov-sw" style="--c:' + r.s.col + '"></span><span>' + esc(r.s.name) + "</span><b>" + esc(C.fmt(r.v)) + (sum && C.series.length > 1 && (C.mode === "pct" || C.mode === "stack") && tot ? " · " + num(Math.abs(r.v) / tot * 100, 0) + " %" : "") + "</b></span>"; }).join("") : '<span class="ov-tr">' + L("nichts erfasst", "nothing logged") + "</span>") +
      (sum && rows.length > 1 ? '<span class="ov-tr ov-tt"><span></span><span>' + (sal !== tot ? L("Saldo", "Balance") : L("Summe", "Total")) + "</span><b>" + esc(C.fmt(sal)) + "</b></span>" : "");
  }

  // ---------- Hinweise ----------
  function toast(msg, withUndo, ms) {
    var el = V && V.root.querySelector("#ov-toast"); if (!el) return;
    el.innerHTML = "<span>" + esc(msg) + "</span>" + (withUndo && undoSnap ? '<button type="button" data-x="undo">' + L("Rückgängig", "Undo") + "</button>" : "");
    el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, ms || 3800);
  }

  // ---------- Ereignisse ----------
  function onClick(e) {
    var b = e.target.closest("[data-x]"); if (!b || !V.root.contains(b)) return;
    var x = b.getAttribute("data-x"), A = function (k) { return b.getAttribute("data-" + k); };
    switch (x) {
      case "tab": readForm(); U.tab = A("k"); V.addAct = null; saveUI(); render(); window.scrollTo({ top: Math.min(window.scrollY, V.root.querySelector(".ov-app").offsetTop - 20) }); break;
      case "set": readForm(); if (U.tab === "stats" && (A("f") === "by" || A("f") === "mode")) { var fk = A("f") + "k"; U[fk] = Object.assign({}, U[fk]); U[fk][U.uk] = A("v"); } else U[A("f")] = A("v"); saveUI(); render(); break;
      case "dprev": readForm(); U.day = addD(U.day, -1); render(); break;
      case "dnext": readForm(); U.day = addD(U.day, 1); render(); break;
      case "dtoday": readForm(); U.day = today(); render(); break;
      case "dur": { var m = +A("m"); setVal("#ov-fh", Math.floor(m / 60) || ""); setVal("#ov-fm", m % 60 || ""); syncTimes("d"); formMsg(""); break; }
      case "val": setVal("#ov-fv", (+A("v")).toLocaleString(loc(), { maximumFractionDigits: 4, useGrouping: false })); readForm(); formMsg(""); break;
      case "pick": readForm(); var old = F.a && IX[F.a] ? cu(IX[F.a].h) : "time"; F.a = A("a"); if (cu(IX[F.a].h) !== old) F.v = ""; render(); focusForm(); break;
      case "tstart": readForm(); timerStart(A("a")); break;
      case "tstop": readForm(); timerStop(); break;
      case "tdrop": if (confirm(L("Stoppuhr verwerfen, ohne einzutragen?", "Discard the timer without logging?"))) { D.tm = null; save(); render(); } break;
      case "fcancel": clearForm(true); render(); break;
      case "eedit": { var ent = D.e.filter(function (y) { return y.i === A("e"); })[0]; if (!ent) break; var eu = cu(IX[ent.a].h);
        F = { a: ent.a, h: eu === "time" ? String(Math.floor(ent.m / 60) || "") : "", m: eu === "time" ? String(ent.m % 60 || "") : "", s: ent.s || "", e: ent.s ? m2hm(hm2m(ent.s) + ent.m) : "", v: eu === "time" ? "" : eu === "clock" ? m2hm(ent.m) : ent.m.toLocaleString(loc(), { maximumFractionDigits: 4, useGrouping: false }), n: ent.n || "", r: "", edit: ent.i };
        U.day = ent.d; render(); V.root.querySelector("#ov-form").scrollIntoView({ behavior: "smooth", block: "center" }); break; }
      case "edup": { var en = D.e.filter(function (y) { return y.i === A("e"); })[0]; if (!en) break; var cp = Object.assign({}, en, { i: uid() }); delete cp.z; D.e.push(cp); save(); render(); toast(IX[cp.a].a.n + " · " + fv(IX[cp.a].h, cp.m) + L(" noch einmal eingetragen.", " logged again.")); break; }
      case "edel": snap(); D.e = D.e.filter(function (y) { return y.i !== A("e"); }); if (F.edit === A("e")) clearForm(true); save(); render(); toast(L("Eintrag gelöscht.", "Entry deleted."), true); break;
      case "copyprev": { var pv = dayEntries(addD(U.day, -1)); if (!pv.length) { toast(L("Am Vortag gibt es keine Einträge.", "There are no entries on the day before.")); break; }
        snap(); pv.forEach(function (y) { var c2 = Object.assign({}, y, { i: uid(), d: U.day }); delete c2.z; D.e.push(c2); }); save(); render(); toast(pv.length + L(" Einträge vom Vortag übernommen.", " entries copied from the day before."), true); break; }
      case "addact": V.addAct = V.addAct === A("c") ? null : A("c"); readForm(); render(); var ni = V.root.querySelector("#ov-newact"); if (ni) ni.focus(); break;
      case "off": U.off[A("id")] = !U.off[A("id")]; saveUI(); render(); break;
      case "allon": U.off = {}; saveUI(); render(); break;
      case "sort": { var k = A("k"); U.sort = [k, U.sort[0] === k ? -U.sort[1] : (k === "name" ? 1 : -1)]; saveUI(); render(); break; }
      case "cadd": { var key = itemKey(U.ci[0]), used = {}; U.ci.forEach(function (it) { used[it] = 1; }); var cand = catsOf(key).filter(function (c) { return !used["c:" + c.i]; })[0];
        var nxt = cand ? "c:" + cand.i : (function () { for (var id in IX) if (ukey(IX[id].h) === key && !single(IX[id].c) && !used["a:" + id]) return "a:" + id; return null; })();
        if (nxt) { U.ci.push(nxt); saveUI(); render(); } else toast(L("Keine weiteren Dinge mit dieser Einheit.", "No more things with this unit.")); break; }
      case "crem": U.ci.splice(+A("i"), 1); saveUI(); render(); break;
      case "cup": case "cdown": { var ci = D.cats.indexOf(catById(A("c"))); moveIn(D.cats, ci, x === "cup" ? -1 : 1); reindex(); save(); render(); break; }
      case "cdel": { var cc = catById(A("c")); if (!cc) break; var ids = {}; cc.a.forEach(function (a) { ids[a.i] = 1; }); var ne = D.e.filter(function (y) { return ids[y.a]; }).length;
        if (!confirm(ne ? L("Kategorie „" + cc.n + "“ mit " + cc.a.length + " Tätigkeiten und " + ne + " Einträgen löschen? Tipp: Verschieb vorher die Tätigkeiten, die du behalten willst.", "Delete category “" + cc.n + "” with " + cc.a.length + " activities and " + ne + " entries? Tip: move the activities you want to keep first.") : L("Kategorie „" + cc.n + "“ löschen?", "Delete category “" + cc.n + "”?"))) break;
        snap(); D.cats = D.cats.filter(function (c) { return c !== cc; }); D.e = D.e.filter(function (y) { return !ids[y.a]; }); delete D.ask[cc.i]; if (D.tm && ids[D.tm.a]) D.tm = null; reindex(); save(); render(); toast(L("Kategorie gelöscht.", "Category deleted."), true); break; }
      case "aup": case "adown": { var ix = IX[A("a")]; if (!ix) break; moveIn(ix.c.a, ix.ai, x === "aup" ? -1 : 1); reindex(); save(); render(); break; }
      case "adel": { var ia = IX[A("a")]; if (!ia) break; var na = D.e.filter(function (y) { return y.a === ia.a.i; }).length;
        if (!confirm(na ? L("„" + ia.a.n + "“ und die " + na + " Einträge löschen?", "Delete “" + ia.a.n + "” and its " + na + " entries?") : L("„" + ia.a.n + "“ löschen?", "Delete “" + ia.a.n + "”?"))) break;
        snap(); ia.c.a.splice(ia.ai, 1); D.e = D.e.filter(function (y) { return y.a !== ia.a.i; }); if (D.tm && D.tm.a === ia.a.i) D.tm = null; reindex(); save(); render(); toast(L("Gelöscht.", "Deleted."), true); break; }
      case "addact2": { var inp = V.root.querySelector('[data-newin="' + A("c") + '"]'); if (inp && addAct(A("c"), inp.value, newUnitOf(A("c")))) { render(); var again = V.root.querySelector('[data-newin="' + A("c") + '"]'); if (again) again.focus(); } break; }
      case "addcat": addCat(); break;
      case "vgo": U.uk = A("k"); U.byk = Object.assign({}, U.byk); U.byk[U.uk] = "act"; U.off = {}; saveUI(); render(); window.scrollTo({ top: V.root.querySelector(".ov-app").offsetTop - 10, behavior: "smooth" }); break;
      case "askopen": readForm(); openAsk(); break;
      case "qlater": readQ(); V.later = today(); closeAsk(); render(); toast(L("Die Abfrage wartet oben unter „Abfrage“.", "The check-in is waiting at the top under “Check-in”.")); break;
      case "qskip": readQ(); A("p").split(",").forEach(function (p) { V.qskip[A("c") + "|" + p] = 1; }); renderAsk(); break;
      case "exp": exportBackup(); break;
      case "csv": exportCSV(); break;
      case "imp": V.impMode = A("k"); V.root.querySelector("#ov-file").click(); break;
      case "demo": { var nn = demoData(); save(); render(); toast(nn + L(" Beispiel-Einträge geladen. Schau dir die Übersicht an!", " sample entries loaded. Have a look at the overview!")); break; }
      case "demodel": snap(); D.e = D.e.filter(function (y) { return !y.z; }); save(); render(); toast(L("Beispieldaten entfernt.", "Sample data removed."), true); break;
      case "wipe": if (!confirm(L("Wirklich alle " + D.e.length + " Einträge löschen? Kategorien und Tätigkeiten bleiben.", "Really delete all " + D.e.length + " entries? Categories and activities stay."))) break; snap(); D.e = []; D.tm = null; save(); render(); toast(L("Alle Einträge gelöscht.", "All entries deleted."), true, 9000); break;
      case "reset": if (!confirm(L("Alles zurücksetzen? Einträge, eigene Kategorien und Tätigkeiten werden gelöscht und die Grundkategorien neu angelegt.", "Reset everything? Entries, your own categories and activities are deleted and the default categories are created again."))) break; snap(); D = fresh(); reindex(); save(); clearForm(); render(); toast(L("Zurückgesetzt.", "Reset done."), true, 9000); break;
      case "undo": undo(); break;
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === "ov-fh" || t.id === "ov-fm") { syncTimes("d"); formMsg(""); }
    else if (t.id === "ov-fn" || t.id === "ov-fv") { readForm(); formMsg(""); }
    else if (t.hasAttribute("data-nc") && t.tagName === "INPUT") V.nc[t.getAttribute("data-nc")] = t.value;
    else if (t.hasAttribute("data-q")) { var m = V.root.querySelector("#ov-qmsg"); if (m) m.textContent = ""; }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === "ov-day" && t.value) { readForm(); U.day = t.value; render(); return; }
    if (t.id === "ov-fs" || t.id === "ov-fe") { syncTimes("t"); return; }
    if (t.id === "ov-fa") { var old = F.a && IX[F.a] ? cu(IX[F.a].h) : "time"; readForm(); if (F.a && IX[F.a] && cu(IX[F.a].h) !== old) F.v = ""; render(); focusForm(); return; }
    if (t.id === "ov-file") { if (t.files[0]) importFile(t.files[0], V.impMode || "mer"); t.value = ""; return; }
    if (t.hasAttribute("data-nc")) { var k0 = t.getAttribute("data-nc"); V.nc[k0] = t.value; if (k0 === "u") V.nc.g = UNITS[t.value].g; if (k0 === "u" || k0 === "iv") render(); return; }
    if (t.hasAttribute("data-u")) { U[t.getAttribute("data-u")] = t.value; saveUI(); render(); return; }
    if (t.hasAttribute("data-ci")) { U.ci[+t.getAttribute("data-ci")] = t.value; saveUI(); render(); return; }
    if (t.hasAttribute("data-mc")) {
      var c = catById(t.getAttribute("data-c")), f = t.getAttribute("data-mc"); if (!c) return;
      if (f === "col") c.c = t.value;
      else if (f === "name") { if (t.value.trim()) { var was = c.n, one = single(c); c.n = t.value.trim().slice(0, 60); if (one && c.a[0].n === was) c.a[0].n = c.n; } }
      else if (f === "u") {
        var ids = {}; c.a.forEach(function (a) { if (!a.u) ids[a.i] = 1; }); var ne = D.e.filter(function (y) { return ids[y.a]; }).length;
        if (ne && !confirm(L("„" + c.n + "“ hat schon " + ne + " Einträge. Die Zahlen bleiben gleich, werden aber in der neuen Einheit gelesen (z. B. 30 Minuten → 30 €). Trotzdem ändern?", "“" + c.n + "” already has " + ne + " entries. The numbers stay the same but are read in the new unit (e.g. 30 minutes → €30). Change anyway?"))) { render(); return; }
        snap(); c.u = t.value; c.g = UNITS[c.u].g; if (D.tm && ids[D.tm.a] && !isTime(c)) D.tm = null;
        D.e = D.e.filter(function (y) { if (!ids[y.a]) return true; if (!isTime(c)) delete y.s; if (isTime(c) || cu(c) === "clock") y.m = Math.round(y.m); return validVal(c, y.m); });
        c.a.forEach(function (a) { normAct(a, c); });
      }
      else if (f === "cu") { c.cu = t.value.trim().slice(0, 20); c.a.forEach(function (a) { normAct(a, c); }); }
      else if (f === "g") { c.g = t.value === "avg" ? "avg" : "sum"; c.a.forEach(function (a) { normAct(a, c); }); }
      else if (f === "iv") { c.iv = t.value; c.t0 = today(); toast(c.iv === "none" ? L("Keine Abfrage mehr für ", "No more check-in for ") + c.n + "." : L("Abfrage für „", "Check-in for “") + c.n + L("“ startet ab morgen.", "” starts tomorrow."), false, 4000); }
      else if (f === "ivn") { c.ivn = Math.max(1, Math.min(366, Math.round(+t.value) || 7)); c.t0 = today(); }
      reindex(); save(); render(); return;
    }
    if (t.hasAttribute("data-ma")) {
      var ix = IX[t.getAttribute("data-a")]; if (!ix) return;
      var fa = t.getAttribute("data-ma"), a = ix.a;
      if (fa === "name") { if (t.value.trim()) a.n = t.value.trim().slice(0, 60); }
      else if (fa === "u") {
        var nu = t.value, test = nu ? { u: nu, g: UNITS[nu].g, cu: "" } : ix.c, ne = D.e.filter(function (y) { return y.a === a.i; }).length;
        if (ne && !sameUnit(test, ix.h) && !confirm(L("„" + a.n + "“ hat schon " + ne + " Einträge. Die Zahlen bleiben gleich, werden aber in der neuen Einheit gelesen. Trotzdem ändern?", "“" + a.n + "” already has " + ne + " entries. The numbers stay the same but are read in the new unit. Change anyway?"))) { render(); return; }
        snap();
        if (nu) { a.u = nu; a.g = UNITS[nu].g; a.cu = ""; normAct(a, ix.c); } else { delete a.u; delete a.g; delete a.cu; }
        var h = hOf(ix.c, a); if (D.tm && D.tm.a === a.i && !isTime(h)) D.tm = null;
        D.e = D.e.filter(function (y) { if (y.a !== a.i) return true; if (!isTime(h)) delete y.s; if (isTime(h) || cu(h) === "clock") y.m = Math.round(y.m); return validVal(h, y.m); });
      }
      else if (fa === "cu") { a.cu = t.value.trim().slice(0, 20); normAct(a, ix.c); }
      else if (fa === "g") { a.g = t.value === "avg" ? "avg" : "sum"; normAct(a, ix.c); }
      else {
        var to = catById(t.value);
        if (to && to !== ix.c) {
          if (!a.u && !sameUnit(ix.c, to)) { a.u = cu(ix.c); a.g = ix.c.g; a.cu = ix.c.cu || ""; }   // Einheit wandert mit
          normAct(a, to); ix.c.a.splice(ix.ai, 1); to.a.push(a); toast(a.n + L(" verschoben nach ", " moved to ") + to.n + ".");
        }
      }
      reindex(); save(); render();
    }
  }
  function onKey(e) {
    var t = e.target;
    if (e.key === "Escape" && V.qopen) { var lb = V.root.querySelector('[data-x="qlater"]'); if (lb) lb.click(); return; }
    if (e.key === "Enter" && t.id === "ov-newact") { e.preventDefault(); var a = addAct(t.getAttribute("data-c"), t.value); if (a) { F.a = a.i; V.addAct = null; render(); toast(L("Tätigkeit angelegt und ausgewählt.", "Activity created and selected.")); } return; }
    if (e.key === "Escape" && t.id === "ov-newact") { V.addAct = null; render(); return; }
    if (e.key === "Enter" && t.hasAttribute && t.hasAttribute("data-newin")) { e.preventDefault(); var c = t.getAttribute("data-newin"); if (addAct(c, t.value, newUnitOf(c))) { render(); var ag = V.root.querySelector('[data-newin="' + c + '"]'); if (ag) ag.focus(); } return; }
    if (e.key === "Enter" && t.hasAttribute && t.hasAttribute("data-nc") && t.tagName === "INPUT") { e.preventDefault(); V.nc[t.getAttribute("data-nc")] = t.value; addCat(); }
  }
  function onSubmit(e) { if (e.target.id === "ov-form") { e.preventDefault(); submitForm(); } else if (e.target.id === "ov-qform") { e.preventDefault(); saveAsk(); } }
  function onMove(e) {
    var tip = V.root.querySelector("#ov-tip"), h = e.target.closest && e.target.closest("[data-hit]");
    if (!h) { tip.hidden = true; return; }
    var k = h.getAttribute("data-hit"); if (tip.getAttribute("data-k") !== k) { tip.innerHTML = tipFor(k); tip.setAttribute("data-k", k); }
    tip.hidden = false;
    var tw = tip.offsetWidth, th = tip.offsetHeight, x = e.clientX + 16, y = e.clientY + 14;
    if (x + tw > window.innerWidth - 8) x = e.clientX - tw - 16; if (y + th > window.innerHeight - 8) y = Math.max(8, e.clientY - th - 14);
    tip.style.left = Math.max(8, x) + "px"; tip.style.top = y + "px";
  }
  function onLeave() { var tip = V && V.root.querySelector("#ov-tip"); if (tip) tip.hidden = true; }
  function onResize() { clearTimeout(rsT); rsT = setTimeout(drawCharts, 150); }
  function onVis() {   // anderer Tab hat etwas geändert → neu laden; beim Zurückkommen ggf. abfragen
    if (document.hidden || !V) return; var raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw && raw !== JSON.stringify(D)) { readForm(); load(); if (V.qopen) { readQ(); renderAsk(); } render(); } else renderTimer();
    tick(); autoAsk();
  }

  // ---------- Aussehen (Farbwelt wie WeFX: Stein, Sand, Schwarz, Koralle, Salbei) ----------
  var CSS = [
    "body.ov-theme{--bg:#D7D0C8;--head:#D7D0C8;--edge:#D7D0C8;--card:#C8C6AF;--ink:#0A0908;--soft:rgba(10,9,8,.62);--line:rgba(10,9,8,.16);--accent:#F87666;--sage:#95A78D;--sf:#F3EFEA;color-scheme:light}",
    "body.ov-theme .rate,body.ov-theme .back{color:var(--soft)}html.ov-noscroll,html.ov-noscroll body{overflow:hidden}",
    ".ov-ver{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:999px;background:var(--ink);font:600 .75rem var(--f-body);color:var(--bg);vertical-align:middle}",
    ".ov-app{margin-top:22px;display:flex;flex-direction:column;gap:14px}#ov-main{display:flex;flex-direction:column;gap:14px;min-width:0}",
    ".ov-top{position:sticky;top:0;z-index:5;display:flex;flex-direction:column;gap:8px;padding:8px 0;background:var(--bg)}",
    ".ov-tabrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#ov-askbtn{margin-left:auto}#ov-askbtn:empty{display:none}.ov-tabs{display:flex;gap:6px;flex-wrap:wrap}.ov-tabs button{font:600 .95rem var(--f-body);padding:9px 16px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}",
    ".ov-tabs button:hover{background:#BDBBA3}.ov-tabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}",
    ".ov-askb{animation:ovNudge 2.4s ease-in-out infinite}.ov-askb b{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:var(--ink);color:var(--bg);font-size:.78rem}",
    "@keyframes ovNudge{0%,80%,100%{transform:none}85%{transform:rotate(-4deg)}90%{transform:rotate(4deg)}95%{transform:rotate(-2deg)}}",
    ".ov-card{background:var(--sf);border-radius:16px;padding:18px;min-width:0;box-shadow:0 1px 0 rgba(10,9,8,.05)}",
    ".ov-card h3{font:600 1.1rem/1.2 var(--f-display);margin:0}.ov-card h4{font:600 .95rem var(--f-display);margin:18px 0 6px}.ov-card p{margin:0 0 10px}",
    ".ov-h{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin-bottom:12px}.ov-h>small{color:var(--soft);font-size:.8rem}.ov-hctl{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto}",
    ".ov-log{display:grid;grid-template-columns:minmax(300px,420px) minmax(0,1fr);gap:14px;align-items:start}.ov-col{display:flex;flex-direction:column;gap:14px;min-width:0}",
    ".ov-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;align-items:start}",
    "@media (max-width:860px){.ov-log{display:flex;flex-direction:column;align-items:stretch}.ov-col{display:contents}.ov-cform{order:1}.ov-ctiles{order:2}.ov-cents{order:3}.ov-card{padding:14px}}",
    ".ov-app button,.ov-modal button{font-family:var(--f-body)}",
    ".ov-pri{display:inline-flex;align-items:center;gap:6px;font:600 .92rem var(--f-body);padding:9px 16px;border:0;border-radius:999px;background:var(--accent);color:var(--ink);cursor:pointer}.ov-pri:hover{background:#FA8C7E}",
    ".ov-ghost{display:inline-flex;align-items:center;gap:6px;font:600 .88rem var(--f-body);padding:8px 14px;border:1.5px solid rgba(10,9,8,.25);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ov-ghost:hover{background:rgba(10,9,8,.06)}",
    ".ov-danger{border-color:#C0392B;color:#9E2A1E}.ov-danger:hover{background:rgba(192,57,43,.08)}",
    ".ov-big{padding:12px 24px;font-size:1rem}.ov-sm{padding:5px 10px;font-size:.8rem}",
    ".ov-pri svg,.ov-ghost svg{width:16px;height:16px}",
    ".ov-ico{display:inline-grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ov-ico:hover{background:rgba(10,9,8,.08)}.ov-ico svg{width:20px;height:20px}",
    ".ov-ico.ov-sm{width:28px;height:28px}.ov-ico.ov-sm svg{width:16px;height:16px}.ov-ico:disabled{opacity:.25;cursor:default;background:transparent}",
    ".ov-sw{display:inline-block;flex:none;width:12px;height:12px;border-radius:4px;background:var(--c,#999)}",
    ".ov-dnav{display:flex;align-items:center;gap:4px;margin-bottom:10px}.ov-dlab{position:relative;flex:1;text-align:center;cursor:pointer}.ov-dlab b{font:600 1.05rem var(--f-display)}",
    ".ov-dlab input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}",
    ".ov-daybar{display:flex;height:14px;border-radius:999px;overflow:hidden;background:rgba(10,9,8,.08)}.ov-daybar span{background:var(--c);height:100%}.ov-daybar span+span{border-left:2px solid var(--sf)}",
    ".ov-dsum{font-size:.85rem;color:var(--soft);margin:6px 0 14px!important}.ov-dsum b{color:var(--ink)}.ov-bad{color:#9E2A1E;font-weight:600}",
    ".ov-form{display:flex;flex-direction:column;gap:10px;padding-top:14px;border-top:1px solid var(--line)}",
    ".ov-f{display:flex;flex-direction:column;gap:4px;font:600 .78rem var(--f-body);color:var(--soft);min-width:0}",
    ".ov-app input[type=text],.ov-app input[type=number],.ov-app input[type=time],.ov-app input[type=date],.ov-app select,.ov-modal input{font:500 1rem var(--f-body);color:var(--ink);background:#fff;border:1.5px solid rgba(10,9,8,.18);border-radius:10px;padding:9px 11px;min-width:0;width:100%;box-sizing:border-box}",
    ".ov-app input:focus,.ov-app select:focus,.ov-modal input:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}",
    ".ov-f2{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
    ".ov-fvw{display:flex;align-items:center;gap:8px}.ov-fvw input{flex:1;font-size:1.15rem!important;font-weight:600!important}.ov-fvw span{font:600 1rem var(--f-body);color:var(--ink)}",
    ".ov-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.ov-chips button{font:600 .82rem var(--f-body);padding:6px 11px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}.ov-chips button:hover{background:var(--sage)}",
    ".ov-fmsg{min-height:0;margin:0!important;color:#9E2A1E;font-size:.85rem;font-weight:600}.ov-fmsg:empty{display:none}",
    ".ov-btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}",
    ".ov-ents{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".ov-ent{display:flex;align-items:center;gap:10px;padding:9px 6px 9px 12px;border-radius:12px;background:#fff;border-left:5px solid var(--c)}.ov-ent.sel{outline:2px solid var(--accent)}",
    ".ov-et{display:flex;flex-direction:column;min-width:0;flex:1}.ov-et b{font-weight:600;line-height:1.3}.ov-et small{color:var(--soft);font-size:.8rem;line-height:1.35;overflow-wrap:anywhere}",
    ".ov-em{font:600 .95rem var(--f-body);white-space:nowrap}.ov-eb{display:flex;gap:0;flex:none}",
    ".ov-demo{font:600 .66rem var(--f-body);padding:1px 6px;border-radius:999px;background:var(--card);color:var(--soft);vertical-align:middle}",
    ".ov-empty{color:var(--soft);padding:10px 0}.ov-note{color:var(--soft);font-size:.82rem;line-height:1.5;margin-top:10px!important}",
    ".ov-tg{margin-bottom:14px}.ov-tgh{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;margin-bottom:6px}.ov-tgh .ov-sw{width:14px;height:14px}.ov-tgh b{font:600 .98rem var(--f-display)}.ov-tgh small{color:var(--soft);font-size:.8rem}.ov-tgh .ov-ico{margin-left:auto}",
    ".ov-ub,.ov-ivb{display:inline-flex;align-items:center;gap:4px;font:600 .68rem var(--f-body);padding:2px 7px;border-radius:999px;background:color-mix(in srgb,var(--c) 16%,#fff);color:var(--soft)}.ov-ivb svg{width:11px;height:11px}",
    ".ov-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}",
    ".ov-tile{display:flex;align-items:stretch;border-radius:12px;background:color-mix(in srgb,var(--c) 14%,#fff);border:1.5px solid color-mix(in srgb,var(--c) 35%,transparent);overflow:hidden}",
    ".ov-tile.sel{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.ov-tile.run{background:color-mix(in srgb,var(--c) 32%,#fff)}",
    ".ov-tb{flex:1;min-width:0;text-align:left;font:600 .88rem/1.25 var(--f-body);padding:9px 6px 9px 11px;border:0;background:transparent;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;justify-content:center;min-height:40px}",
    ".ov-tb small{font-weight:500;color:var(--soft);font-size:.75rem}.ov-tb:hover{background:color-mix(in srgb,var(--c) 12%,transparent)}",
    ".ov-tp{flex:none;width:36px;border:0;border-left:1.5px solid color-mix(in srgb,var(--c) 30%,transparent);background:transparent;color:color-mix(in srgb,var(--c) 70%,#000);cursor:pointer;display:grid;place-items:center}.ov-tp svg{width:16px;height:16px}.ov-tp:hover{background:var(--c);color:#fff}",
    ".ov-vt .ov-tb{gap:2px}.ov-vtn{display:flex;align-items:center;gap:7px}.ov-vt small{display:flex;align-items:center;gap:4px}.ov-vt small b{color:var(--ink);font-size:.85rem}.ov-vt small svg,.ov-note svg{width:11px;height:11px;vertical-align:-1px}",
    ".ov-tnew{padding:4px}.ov-tnew input{border:0!important;background:transparent!important;padding:5px 6px!important;font-size:.88rem!important}",
    ".ov-timer{display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;padding:10px 14px;border-radius:14px;background:var(--ink);color:var(--bg)}.ov-timer .ov-ghost{color:var(--bg);border-color:rgba(215,208,200,.4)}",
    ".ov-pulse{width:12px;height:12px;border-radius:999px;background:var(--c);box-shadow:0 0 0 0 var(--c);animation:ovPulse 1.6s infinite}@keyframes ovPulse{70%{box-shadow:0 0 0 10px transparent}100%{box-shadow:0 0 0 0 transparent}}",
    ".ov-tmn{display:flex;flex-direction:column;line-height:1.25}.ov-tmn small{color:rgba(215,208,200,.7);font-size:.78rem}.ov-tmt{font:600 1.5rem var(--f-display);font-variant-numeric:tabular-nums;margin-left:auto}",
    "@media (prefers-reduced-motion:reduce){.ov-pulse,.ov-askb{animation:none}}",
    ".ov-warn{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 16px;border-radius:14px;background:#F8D9B0;font-size:.9rem}.ov-warn span{flex:1;min-width:220px}",
    ".ov-ctl{display:flex;flex-direction:column;gap:12px}.ov-ctlrow{display:flex;flex-wrap:wrap;gap:12px 24px}.ov-ctlrow>div,.ov-kc{display:flex;flex-direction:column;gap:5px}",
    ".ov-fl{font:600 .75rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.04em}",
    ".ov-rng{display:flex;flex-wrap:wrap;gap:6px}.ov-rng button,.ov-seg button{font:600 .82rem var(--f-body);padding:6px 12px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}",
    ".ov-rng button:hover,.ov-seg button:hover{background:#BDBBA3}.ov-rng button[aria-pressed=true],.ov-seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}",
    ".ov-kc .ov-rng button[aria-pressed=true]{background:var(--accent);color:var(--ink)}",
    ".ov-seg{display:inline-flex;flex-wrap:wrap;gap:3px;padding:3px;border-radius:999px;background:var(--card)}.ov-seg button{background:transparent;padding:5px 11px}",
    ".ov-cust{max-width:420px}",
    ".ov-vh{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 12px;margin-top:10px}.ov-vh h3{font:600 1.3rem var(--f-display);margin:0}.ov-vh small{color:var(--soft);font-size:.82rem}",
    ".ov-vc h3{display:flex;align-items:center;gap:8px}.ov-vc .ov-h .ov-ghost{margin-left:auto}.ov-vk{display:flex;flex-direction:column;gap:2px;margin-bottom:6px}.ov-vk b{font:600 1.35rem var(--f-display)}.ov-vk small{color:var(--soft);font-size:.8rem}",
    ".ov-chs{min-height:190px}",
    ".ov-filt{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.ov-fgrp{display:contents}",
    ".ov-chip{display:inline-flex;align-items:center;gap:6px;font:600 .8rem var(--f-body);padding:5px 11px;border-radius:999px;border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 12%,#fff);color:var(--ink);cursor:pointer}",
    ".ov-chip[aria-pressed=false]{opacity:.45;background:transparent;border-style:dashed}.ov-chip[aria-pressed=false] .ov-sw{background:transparent;box-shadow:inset 0 0 0 2px var(--c)}",
    ".ov-chipc{font-weight:700}.ov-chipa{font-weight:500;font-size:.76rem;padding:4px 9px}",
    ".ov-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.ov-kpis2{margin-bottom:6px}",
    ".ov-kpi{display:flex;flex-direction:column;gap:2px;padding:14px 16px;border-radius:14px;background:var(--sf);min-width:0}.ov-kpis2 .ov-kpi{background:#fff}",
    ".ov-kpi span{font:600 .75rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.04em}.ov-kpi b{font:600 1.55rem/1.15 var(--f-display);overflow-wrap:anywhere}.ov-kpi small{color:var(--soft);font-size:.78rem;line-height:1.35}",
    ".ov-leg{display:flex;flex-wrap:wrap;gap:6px 14px;margin-bottom:8px;font-size:.82rem}.ov-leg>span{display:inline-flex;align-items:center;gap:6px}",
    ".ov-chart{width:100%;min-height:220px;position:relative}.ov-chart svg{display:block;overflow:visible}",
    ".ov-gl{stroke:rgba(10,9,8,.09);stroke-width:1}.ov-ax{stroke:rgba(10,9,8,.35);stroke-width:1}.ov-yl{font:500 11px var(--f-body);fill:rgba(10,9,8,.55);text-anchor:end}.ov-xl{font:500 11px var(--f-body);fill:rgba(10,9,8,.6);text-anchor:middle}",
    ".ov-ln{fill:none;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}.ov-dt{stroke:var(--sf);stroke-width:2}",
    ".ov-hit{fill:transparent;cursor:crosshair}.ov-hit:hover{fill:rgba(10,9,8,.06)}",
    ".ov-tip{position:fixed;z-index:90;pointer-events:none;min-width:190px;max-width:300px;padding:10px 12px;border-radius:12px;background:var(--ink);color:var(--bg);font-size:.82rem;line-height:1.35;box-shadow:0 8px 24px rgba(10,9,8,.25)}",
    ".ov-tip>b{display:block;margin-bottom:6px;font-weight:600}.ov-tsub{display:block;margin:-4px 0 6px;color:rgba(215,208,200,.65);font-size:.75rem}",
    ".ov-tr{display:grid;grid-template-columns:12px 1fr auto;gap:8px;align-items:center;padding:2px 0}.ov-tr b{font-weight:600;white-space:nowrap}.ov-tt{border-top:1px solid rgba(215,208,200,.25);margin-top:4px;padding-top:6px}",
    ".ov-hb,.ov-dv{display:flex;flex-direction:column;gap:7px}",
    ".ov-hbr,.ov-dvr{display:grid;grid-template-columns:minmax(90px,30%) 1fr 150px;gap:10px;align-items:center;font-size:.86rem}",
    ".ov-hbn{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap;line-height:1.25}.ov-hbn small{width:100%;padding-left:19px;color:var(--soft);font-size:.72rem}",
    ".ov-hbt{height:14px;border-radius:999px;background:rgba(10,9,8,.06);overflow:hidden}.ov-hbt span{display:block;height:100%;background:var(--c);border-radius:999px}",
    ".ov-hbv{display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;white-space:nowrap}.ov-hbv small{color:var(--soft);font-size:.72rem}",
    ".ov-dvh{display:grid;grid-template-columns:minmax(90px,30%) 1fr 150px;gap:0 10px;font:600 .72rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.04em}.ov-dvm{display:grid;grid-template-columns:1fr 1fr}.ov-dvm span:first-child{text-align:right;padding-right:8px}.ov-dvm span+span{padding-left:8px}",
    ".ov-dvt{position:relative;height:16px;background:linear-gradient(90deg,transparent calc(50% - 1px),rgba(10,9,8,.4) calc(50% - 1px),rgba(10,9,8,.4) calc(50% + 1px),transparent calc(50% + 1px))}",
    ".ov-dvb{position:absolute;top:2px;bottom:2px;border-radius:4px}.ov-dvb.pos{background:#2a78d6}.ov-dvb.neg{background:#eb6834}",
    ".ov-tw{overflow-x:auto;margin:0 -4px}.ov-tab{width:100%;border-collapse:collapse;font-size:.86rem;white-space:nowrap}",
    ".ov-tab th{text-align:right;padding:8px;font:600 .74rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.03em}.ov-tab th:has(button){padding:0}.ov-tab th button{width:100%;text-align:inherit;font:600 .74rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.03em;padding:8px 8px;border:0;background:none;cursor:pointer}.ov-tab th button.on{color:var(--ink)}",
    ".ov-tab th:first-child,.ov-tab td.ov-tn{text-align:left}.ov-tab td{text-align:right;padding:8px;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}",
    ".ov-tab td.ov-tn .ov-sw{vertical-align:-1px;margin-right:7px}.ov-tab td.ov-tn small{margin-left:7px;color:var(--soft);font-size:.72rem}.ov-tab tfoot td{font-weight:600;border-top:2px solid rgba(10,9,8,.3)}",
    ".ov-slots{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ov-slot{display:inline-flex;align-items:center;gap:6px;padding:4px 4px 4px 10px;border-radius:999px;background:color-mix(in srgb,var(--c) 14%,#fff);border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent)}",
    ".ov-slot select{width:auto!important;border:0!important;background:transparent!important;padding:4px!important;font-weight:600!important}",
    ".ov-pers{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:start}.ov-vs{font:600 1.1rem var(--f-display);color:var(--soft);padding-top:26px}",
    ".ov-pbox{display:flex;flex-direction:column;gap:6px;min-width:0}.ov-pbox small{color:var(--soft);font-size:.78rem}",
    "@media (max-width:640px){.ov-pers{grid-template-columns:1fr}.ov-vs{padding:0}.ov-hbr,.ov-dvr,.ov-dvh{grid-template-columns:minmax(80px,32%) 1fr 118px}}",
    ".ov-ncg{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}",
    ".ov-mgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}",
    ".ov-mc{border-radius:14px;background:#fff;border-top:6px solid var(--c);padding:12px}",
    ".ov-mch{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:4px 8px;align-items:center;margin-bottom:10px}.ov-mch small{grid-column:2;grid-row:2;color:var(--soft);font-size:.75rem}.ov-mch .ov-eb{grid-column:3;grid-row:1}",
    ".ov-mch input[type=color]{width:38px;height:38px;padding:2px;border:1.5px solid rgba(10,9,8,.18);border-radius:10px;background:#fff;cursor:pointer;flex:none}",
    ".ov-mn{font-weight:600!important}",
    ".ov-mset{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;padding:10px;margin-bottom:10px;border-radius:10px;background:color-mix(in srgb,var(--c) 8%,#fff)}.ov-mset select,.ov-mset input{padding:6px 8px!important;font-size:.85rem!important}",
    ".ov-mal{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".ov-mal li{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:4px 8px;align-items:center}.ov-mal li input[type=text]{padding:6px 9px;font-size:.92rem}",
    ".ov-mal li small{color:var(--soft);font-size:.72rem;grid-column:2;grid-row:2}.ov-mal li select{grid-column:2;grid-row:3;padding:5px 8px;font-size:.82rem}.ov-mal li .ov-eb{grid-column:3;grid-row:1/span 2}",
    ".ov-mal li+li{padding-top:8px;border-top:1px solid var(--line)}.ov-mal li.ov-madd{border-top:0}",
    ".ov-mau{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:6px}.ov-mau select,.ov-mau input{width:auto!important;min-width:0;flex:1 1 120px;padding:5px 8px!important;font-size:.8rem!important}.ov-tu{font-style:normal;opacity:.85}",
    ".ov-mal li.ov-madd{grid-template-columns:minmax(0,1fr) auto}.ov-madd input{grid-column:1/-1}.ov-madd select{grid-column:auto!important;grid-row:auto!important;width:auto!important;padding:5px 8px!important;font-size:.8rem!important}.ov-madd input{padding:6px 9px!important;font-size:.9rem!important}",
    ".ov-bk{font-size:.9rem}",
    ".ov-modal{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:16px;background:rgba(10,9,8,.45);overflow:auto}",
    ".ov-dlg{width:min(640px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;border-radius:20px;background:#F3EFEA;color:#0A0908;box-shadow:0 20px 60px rgba(10,9,8,.35);overflow:hidden}",
    ".ov-dlgh{padding:20px 22px 8px}.ov-dlgh h2{font:600 1.5rem/1.2 var(--f-display);margin:0 0 6px}.ov-dlgh p{margin:0;color:rgba(10,9,8,.62);font-size:.88rem;line-height:1.45}",
    ".ov-dlgb{padding:10px 22px;overflow:auto;display:flex;flex-direction:column;gap:10px}.ov-dlgf{display:flex;gap:8px;align-items:center;padding:14px 22px 20px;border-top:1px solid rgba(10,9,8,.16)}",
    ".ov-dlg>.ov-fmsg{padding:0 22px}",
    ".ov-qi{border-radius:14px;background:#fff;border-left:6px solid var(--c);padding:12px 14px}",
    ".ov-qih{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin-bottom:8px}.ov-qih b{font:600 1.02rem var(--f-display)}.ov-qih small{color:rgba(10,9,8,.62);font-size:.8rem}.ov-qih .ov-ghost{margin-left:auto}",
    ".ov-qrow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:4px 0}.ov-qrow+.ov-qrow,.ov-qblk+.ov-qblk{border-top:1px solid rgba(10,9,8,.08)}.ov-qp{font-size:.88rem;font-weight:500;color:rgba(10,9,8,.75)}",
    ".ov-qblk{padding:6px 0}.ov-qblk .ov-qp{display:block;margin-bottom:4px;font-weight:600}.ov-dlgf small{margin-left:auto;color:rgba(10,9,8,.55);font-size:.8rem}",
    ".ov-qfs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 14px}.ov-qfs.one{grid-template-columns:1fr}",
    ".ov-qf{display:flex;align-items:center;gap:10px;justify-content:space-between}.ov-ql{font-size:.9rem;font-weight:500}",
    ".ov-qt{display:inline-flex;align-items:center;gap:5px;flex:none}.ov-qt span{font:600 .85rem var(--f-body);color:rgba(10,9,8,.62)}",
    ".ov-qt input{width:64px!important;padding:7px 8px!important;font-size:.95rem!important;text-align:right}.ov-qt input[type=time]{width:120px!important;text-align:left}",
    ".ov-qf1 .ov-qt input{width:150px!important;font-size:1.05rem!important;font-weight:600!important;text-align:right}.ov-qf1 .ov-qt input[type=time]{width:130px!important}",
    "@media (max-width:520px){.ov-dlgh,.ov-dlgb,.ov-dlgf{padding-left:14px;padding-right:14px}.ov-qfs{grid-template-columns:1fr}}",
    ".ov-toast[hidden],.ov-tip[hidden]{display:none!important}.ov-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:80;display:flex;align-items:center;gap:14px;max-width:min(92vw,560px);padding:11px 16px;border-radius:14px;background:var(--ink);color:var(--bg);font-size:.9rem;box-shadow:0 10px 30px rgba(10,9,8,.3)}",
    ".ov-toast button{flex:none;font:600 .85rem var(--f-body);padding:6px 12px;border:0;border-radius:999px;background:var(--accent);color:var(--ink);cursor:pointer}"
  ].join("\n");
  function injectCSS() { var o = document.getElementById("ov-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "ov-css"; s.textContent = CSS; document.head.appendChild(s); }

  // ---------- Ein- und Aushängen ----------
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    load();
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) {}
    U = Object.assign({ tab: "log", rng: "30", rf: "", rt: "", by: "cat", step: "auto", val: "sum", base: "all", off: {}, mode: "stack", sort: ["tot", -1], uk: "time", pk: "time",
      ck: "items", ci: [], crng: "90", crf: "", crt: "", cstep: "auto", cval: "avg", cmode: "line", pa: "month", paf: "", pat: "", pb: "lmonth", pbf: "", pbt: "", pby: "cat" }, saved);
    if (!U.off || typeof U.off !== "object") U.off = {}; if (!Array.isArray(U.sort)) U.sort = ["tot", -1]; if (!Array.isArray(U.ci)) U.ci = [];
    U.day = today(); clearForm();
    injectCSS(); document.body.classList.add("ov-theme");
    el.innerHTML = html();
    V = { root: el, addAct: null, persist: null, impMode: "mer", day0: today(), qopen: false, later: null, qv: {}, qskip: {}, nc: { n: "", u: "count", cu: "", g: "sum", iv: "day", ivn: 7 } };
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onChange); el.addEventListener("keydown", onKey); el.addEventListener("submit", onSubmit);
    el.addEventListener("pointermove", onMove); el.addEventListener("pointerdown", onMove); el.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize); document.addEventListener("visibilitychange", onVis);
    tickT = setInterval(tick, 1000);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).then(function (p) { if (V) V.persist = !!p; }).catch(function () {}); } catch (e) {}
    render();
    autoAsk();
  }
  function unmount() {
    clearInterval(tickT); tickT = 0; clearTimeout(toastT);
    document.body.classList.remove("ov-theme"); document.documentElement.classList.remove("ov-noscroll");
    if (!V) return;
    var el = V.root;
    el.removeEventListener("click", onClick); el.removeEventListener("input", onInput); el.removeEventListener("change", onChange); el.removeEventListener("keydown", onKey); el.removeEventListener("submit", onSubmit);
    el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerdown", onMove); el.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis);
    V = null;
  }
  window.OvrView = { mount: mount, unmount: unmount, _debug: function () { return { D: D, U: U, F: F, V: V, today: today, dueAll: dueAll, save: save, reload: function () { load(); render(); } }; } };
})();
