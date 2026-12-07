/* ===== OvrView · Zeitübersicht (Color Space, seit v0.1 vom 07.12.2026) =====
   Du trägst ein, wofür du wie viel Zeit verwendest (Kategorien und Tätigkeiten selbst anlegbar), OvrView zeigt Verlauf, Verteilung,
   Wochentage, Durchschnitte und Vergleiche. Alles bleibt im Browser; Backup als JSON-Datei.
   Daten:      localStorage "ovrview-v1" = { v:1, cats:[{ i, n, c, a:[{ i, n }] }], e:[{ i, d:"JJJJ-MM-TT", a:Tätigkeit, m:Minuten, s?:"HH:MM", n?:Notiz, z?:1 (Beispiel) }], tm:{ a, t }|null (Stoppuhr), bk:letztes Backup (ms) }
   Oberfläche: localStorage "ovrview-ui" (Tab, Zeitraum, Filter …). Kaputte Daten werden nie überschrieben, sondern unter "ovrview-v1-defekt" aufgehoben.
   Debug: window.OvrView._debug() → { D, U } */
(function () {
  "use strict";

  var VERSION = "0.1", KEY = "ovrview-v1", UIKEY = "ovrview-ui";
  var lang = "de";
  function L2(de, en) { return { de: de, en: en }; }
  function L(de, en) { return lang === "en" ? en : de; }

  // Farben der Grundkategorien: geprüfte Kategorie-Palette (feste Reihenfolge, farbenblind-tauglich als Folge)
  var PAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
  var OTHER = "#9a948b";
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
  function today() { return ds(new Date()); }
  function dow(s) { return (pd(s).getDay() + 6) % 7; }
  function wkStart(s) { return addD(s, -dow(s)); }
  function nDays(a, b) { return Math.round((pd(b) - pd(a)) / 864e5) + 1; }
  function loc() { return lang === "en" ? "en-GB" : "de-DE"; }
  function fd(s, o) { return pd(s).toLocaleDateString(loc(), o || { weekday: "short", day: "numeric", month: "short" }); }
  function num(x, k) { var f = Math.pow(10, k == null ? 1 : k); return (Math.round(x * f) / f).toLocaleString(loc()); }
  function fm(m) { if (m > 0 && m < 0.5) return "< 1 min"; m = Math.round(m); if (m < 60) return m + " min"; var h = Math.floor(m / 60), r = m % 60; return h.toLocaleString(loc()) + " h" + (r ? " " + pad(r) + " min" : ""); }
  function hm2m(s) { if (!/^\d\d:\d\d$/.test(s || "")) return null; return +s.slice(0, 2) * 60 + +s.slice(3); }
  function m2hm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function isoWeek(s) { var d = pd(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); var w1 = new Date(d.getFullYear(), 0, 4, 12); return 1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7); }
  function mix(hex, t) { // t < 0 dunkler, t > 0 heller
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, o = t < 0 ? 0 : 255, k = Math.abs(t);
    function c(v) { return pad(Math.round(v + (o - v) * k).toString(16)); }
    return "#" + c(r) + c(g) + c(b);
  }
  function actCol(c, k) { var n = c.a.length; return n < 2 ? c.c : mix(c.c, (k / (n - 1)) * 0.75 - 0.3); }

  // ---------- Daten ----------
  function fresh() {
    return { v: 1, cats: DEF.map(function (c, i) { return { i: uid() + i, n: c[0][lang], c: PAL[i], a: c[1].map(function (a, k) { return { i: uid() + i + "_" + k, n: a[lang] }; }) }; }), e: [], tm: null, bk: 0 };
  }
  function clean(o) {
    if (!o || !Array.isArray(o.cats) || !Array.isArray(o.e)) return null;
    var ids = {}, seen = {};
    var cats = o.cats.filter(function (c) { return c && typeof c.i === "string" && !seen[c.i] && (seen[c.i] = 1); }).map(function (c) {
      return { i: c.i, n: String(c.n || "?").slice(0, 60), c: /^#[0-9a-f]{6}$/i.test(c.c) ? c.c : OTHER,
        a: (Array.isArray(c.a) ? c.a : []).filter(function (a) { return a && typeof a.i === "string" && !ids[a.i] && (ids[a.i] = 1); }).map(function (a) { return { i: a.i, n: String(a.n || "?").slice(0, 60) }; }) };
    });
    var eid = {};
    var e = o.e.filter(function (x) { return x && ids[x.a] && /^\d{4}-\d\d-\d\d$/.test(x.d) && +x.m > 0; }).map(function (x) {
      var r = { i: String(x.i || uid()), d: x.d, a: x.a, m: Math.min(1440, Math.max(1, Math.round(+x.m))) };
      if (eid[r.i]) r.i = uid(); eid[r.i] = 1;
      if (/^\d\d:\d\d$/.test(x.s || "")) r.s = x.s; if (x.n) r.n = String(x.n).slice(0, 300); if (x.z) r.z = 1; return r;
    });
    return { v: 1, cats: cats, e: e, tm: o.tm && ids[o.tm.a] && +o.tm.t ? { a: o.tm.a, t: +o.tm.t } : null, bk: +o.bk || 0 };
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
  function reindex() { IX = {}; D.cats.forEach(function (c, ci) { c.a.forEach(function (a, ai) { IX[a.i] = { a: a, c: c, ai: ai, ci: ci }; }); }); }
  function catById(id) { for (var i = 0; i < D.cats.length; i++) if (D.cats[i].i === id) return D.cats[i]; return null; }
  function snap() { undoSnap = JSON.stringify(D); }
  function undo() { if (!undoSnap) return; D = clean(JSON.parse(undoSnap)); undoSnap = null; reindex(); save(); render(); toast(L("Rückgängig gemacht.", "Undone.")); }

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
      case "lmonth": d = pd(td); d.setDate(1); d.setMonth(d.getMonth() - 1); a = ds(d); d = pd(td); d.setDate(0); b = ds(d); break;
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
  // Gruppen (Kategorien oder Tätigkeiten) im Zeitraum r; off = ausgeblendete IDs
  function agg(r, by, off) {
    var G = {}, rec = {}, nrec = 0;
    D.e.forEach(function (x) {
      if (x.d < r.a || x.d > r.b) return;
      if (!rec[x.d]) { rec[x.d] = 1; nrec++; }
      var ix = IX[x.a]; if (!ix || off[ix.c.i] || (by === "act" && off[x.a])) return;
      var g = by === "act" ? x.a : ix.c.i, o = G[g] || (G[g] = { id: g, tot: 0, cnt: 0, nd: 0, by: {} });
      o.tot += x.m; o.cnt++; if (!o.by[x.d]) { o.nd++; o.by[x.d] = 0; } o.by[x.d] += x.m;
    });
    var list = [];
    D.cats.forEach(function (c) {
      if (by === "act") c.a.forEach(function (a, k) { if (G[a.i]) list.push(Object.assign(G[a.i], { name: a.n, col: actCol(c, k), cat: c.n, catCol: c.c })); });
      else if (G[c.i]) list.push(Object.assign(G[c.i], { name: c.n, col: c.c }));
    });
    return { list: list, rec: rec, nrec: nrec, tot: list.reduce(function (s, g) { return s + g.tot; }, 0) };
  }
  function baseDays(r, A) { return Math.max(1, U.base === "rec" ? A.nrec : r.n); }
  function buckets(r, step) {
    if (step === "auto") step = r.n <= 35 ? "day" : r.n <= 220 ? "week" : "month";
    var B = [], d = r.a, idx = {};
    while (d <= r.b && B.length < 2000) {
      var end, lab, full;
      if (step === "day") { end = d; lab = r.n <= 14 ? fd(d, { weekday: "short", day: "numeric" }) : fd(d, { day: "numeric", month: "numeric" }); full = fd(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
      else if (step === "week") { end = addD(wkStart(d), 6); lab = L("KW ", "W") + isoWeek(d); }
      else { var m = pd(d); m.setMonth(m.getMonth() + 1); m.setDate(0); end = ds(m); lab = pd(d).toLocaleDateString(loc(), { month: "short", year: "2-digit" }); }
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
      var v = BK.B.map(function () { return 0; });
      Object.keys(g.by).forEach(function (d) { var i = BK.idx[d]; if (i != null) v[i] += g.by[d]; });
      if (val === "avg") v = v.map(function (x, i) { var b = BK.B[i], n = U.base === "rec" ? b.nrec : b.n; return n ? x / n : 0; });
      return { id: g.id, name: g.name, col: g.col, v: v, tot: g.tot };
    });
  }
  function foldTop(S, k) {
    if (S.length <= k + 1) return S;
    var s = S.slice().sort(function (p, q) { return q.tot - p.tot; }), keep = s.slice(0, k), rest = s.slice(k), ids = {};
    keep.forEach(function (x) { ids[x.id] = 1; });
    var o = { id: "_rest", name: L("Andere", "Other") + " (" + rest.length + ")", col: OTHER, tot: 0, v: S[0].v.map(function () { return 0; }) };
    rest.forEach(function (x) { o.tot += x.tot; x.v.forEach(function (y, i) { o.v[i] += y; }); });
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
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };
  var TABS = [["log", L2("Eintragen", "Log")], ["stats", L2("Übersicht", "Overview")], ["cmp", L2("Vergleich", "Compare")], ["cats", L2("Kategorien", "Categories")], ["data", L2("Daten & Backup", "Data & backup")]];

  function html() {
    return '<h1 class="ptitle">OvrView<span class="ov-ver">v' + VERSION + "</span></h1>" +
      '<p class="pintro">' + L("Trag ein, wofür du deine Zeit verwendest: Geldarbeit, Kreatives, Soziales, Essenzielles, Wege und Alltag. Kategorien und Tätigkeiten legst du selbst an. Stück für Stück entsteht so ein Überblick mit Verläufen, Durchschnittswerten und Vergleichen. Alles bleibt in deinem Browser, ein Backup sicherst du als Datei.",
        "Log what you spend your time on: paid work, creative work, social life, essentials, getting around and everyday things. You create the categories and activities yourself. Bit by bit you get an overview with trends, averages and comparisons. Everything stays in your browser; you save a backup as a file.") + "</p>" +
      '<div class="ov-app"><div class="ov-top"><nav class="ov-tabs" id="ov-tabs" role="tablist"></nav><div id="ov-tmbar"></div></div><div id="ov-main"></div></div>' +
      '<input type="file" id="ov-file" accept=".json,application/json,.txt" hidden><div class="ov-tip" id="ov-tip" hidden></div><div class="ov-toast" id="ov-toast" hidden></div>';
  }
  function render() {
    if (!V) return;
    V.root.querySelector("#ov-tabs").innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-x="tab" data-k="' + t[0] + '" aria-selected="' + (U.tab === t[0]) + '">' + t[1][lang] + "</button>"; }).join("");
    renderTimer();
    var m = V.root.querySelector("#ov-main"); CH = {};
    m.innerHTML = U.tab === "stats" ? statsHTML() : U.tab === "cmp" ? cmpHTML() : U.tab === "cats" ? catsHTML() : U.tab === "data" ? dataHTML() : logHTML();
    drawCharts();
  }
  function seg(f, opts, cur) {
    return '<div class="ov-seg" role="group">' + opts.map(function (o) { return '<button type="button" data-x="set" data-f="' + f + '" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1][lang] + "</button>"; }).join("") + "</div>";
  }
  function actOptions(sel, withEmpty) {
    return (withEmpty ? '<option value="">' + L("– Tätigkeit wählen –", "– choose activity –") + "</option>" : "") +
      D.cats.filter(function (c) { return c.a.length; }).map(function (c) { return '<optgroup label="' + esc(c.n) + '">' + c.a.map(function (a) { return '<option value="' + a.i + '"' + (a.i === sel ? " selected" : "") + ">" + esc(a.n) + "</option>"; }).join("") + "</optgroup>"; }).join("");
  }

  // ---------- Stoppuhr ----------
  function renderTimer() {
    var el = V && V.root.querySelector("#ov-tmbar"); if (!el) return;
    if (!D.tm || !IX[D.tm.a]) { el.innerHTML = ""; return; }
    var ix = IX[D.tm.a];
    el.innerHTML = '<div class="ov-timer" style="--c:' + ix.c.c + '"><span class="ov-pulse"></span><span class="ov-tmn"><b>' + esc(ix.a.n) + "</b><small>" + esc(ix.c.n) + " · " + L("seit", "since") + " " + new Date(D.tm.t).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }) + "</small></span>" +
      '<span class="ov-tmt" id="ov-tmt">' + elapsed() + '</span><button type="button" class="ov-pri" data-x="tstop">' + ICO.stop + L("Stopp & eintragen", "Stop & log") + '</button><button type="button" class="ov-ghost" data-x="tdrop">' + L("Verwerfen", "Discard") + "</button></div>";
  }
  function elapsed() { var s = Math.max(0, Math.floor((Date.now() - D.tm.t) / 1000)); return Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60); }
  function tick() { var el = V && D.tm && V.root.querySelector("#ov-tmt"); if (el) el.textContent = elapsed(); }
  function timerStart(a) {
    if (D.tm) timerStop(true);
    D.tm = { a: a, t: Date.now() }; save(); render();
    toast(L("Stoppuhr läuft: ", "Timer running: ") + IX[a].a.n);
  }
  function timerStop(quiet) {
    if (!D.tm) return;
    var t0 = new Date(D.tm.t), t1 = new Date(), a = D.tm.a, made = 0, tot = 0; D.tm = null;
    if (t1 - t0 >= 30000) {
      var cur = new Date(t0);
      while (cur < t1 && made < 40) {
        var dayEnd = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1, 0, 0, 0), e = t1 < dayEnd ? t1 : dayEnd, m = Math.round((e - cur) / 60000);
        if (m >= 1) { D.e.push({ i: uid(), d: ds(cur), a: a, m: Math.min(1440, m), s: pad(cur.getHours()) + ":" + pad(cur.getMinutes()) }); made++; tot += m; }
        cur = dayEnd;
      }
    }
    save(); render();
    if (!quiet) toast(made ? L("Eingetragen: ", "Logged: ") + IX[a].a.n + " · " + fm(tot) : L("Unter einer Minute – nichts eingetragen.", "Under a minute – nothing logged."));
  }

  // ---------- Tab: Eintragen ----------
  function dayEntries(d) {
    return D.e.filter(function (x) { return x.d === d && IX[x.a]; }).sort(function (p, q) { var a = hm2m(p.s), b = hm2m(q.s); if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; return a - b; });
  }
  function logHTML() {
    var d = U.day, E = dayEntries(d), tot = 0, byCat = {};
    E.forEach(function (x) { tot += x.m; var c = IX[x.a].c; byCat[c.i] = (byCat[c.i] || 0) + x.m; });
    var bar = D.cats.filter(function (c) { return byCat[c.i]; }).map(function (c) { return '<span style="--c:' + c.c + ";width:" + Math.min(100, byCat[c.i] / 14.4) + '%" title="' + esc(c.n) + " · " + fm(byCat[c.i]) + '"></span>'; }).join("");
    var warn = "";
    if (D.e.length >= 10 && Date.now() - D.bk > 7 * 864e5) warn = '<div class="ov-warn"><span>' + (D.bk ? L("Dein letztes Backup ist ", "Your last backup was ") + Math.floor((Date.now() - D.bk) / 864e5) + L(" Tage alt.", " days ago.") : L("Du hast noch kein Backup gemacht.", "You haven't made a backup yet.")) + " " + L("Sicher deine Einträge als Datei, falls der Browser mal Daten verliert.", "Save your entries as a file in case the browser ever loses data.") + '</span><button type="button" class="ov-pri" data-x="exp">' + L("Backup speichern", "Save backup") + "</button></div>";
    var left =
      '<section class="ov-card ov-cform"><div class="ov-dnav"><button type="button" class="ov-ico" data-x="dprev" aria-label="' + L("Tag zurück", "Previous day") + '">' + ICO.prev + '</button>' +
      '<label class="ov-dlab"><b>' + (d === today() ? L("Heute", "Today") + ", " : d === addD(today(), -1) ? L("Gestern", "Yesterday") + ", " : "") + fd(d, { weekday: "long", day: "numeric", month: "long" }) + '</b><input type="date" id="ov-day" value="' + d + '"></label>' +
      '<button type="button" class="ov-ico" data-x="dnext" aria-label="' + L("Tag vor", "Next day") + '">' + ICO.next + "</button>" + (d !== today() ? '<button type="button" class="ov-ghost ov-sm" data-x="dtoday">' + L("Heute", "Today") + "</button>" : "") + "</div>" +
      '<div class="ov-daybar" aria-hidden="true">' + bar + '</div><p class="ov-dsum">' + L("Erfasst ", "Logged ") + "<b>" + fm(tot) + "</b> · " + (tot > 1440 ? '<span class="ov-bad">' + L("mehr als 24 h – bitte prüfen", "more than 24 h – please check") + "</span>" : L("nicht erfasst ", "not logged ") + fm(1440 - tot)) + "</p>" +
      formHTML() + "</section>" +
      '<section class="ov-card ov-cents"><div class="ov-h"><h3>' + L("Einträge an diesem Tag", "Entries on this day") + "</h3>" + '<button type="button" class="ov-ghost ov-sm" data-x="copyprev" title="' + L("Alle Einträge vom Vortag auf diesen Tag kopieren", "Copy all entries from the day before to this day") + '">' + L("Vortag übernehmen", "Copy previous day") + "</button></div>" +
      (E.length ? '<ul class="ov-ents">' + E.map(entHTML).join("") + "</ul>" : '<p class="ov-empty">' + L("Noch nichts eingetragen. Wähl rechts eine Tätigkeit oder starte die Stoppuhr mit ▶.", "Nothing logged yet. Pick an activity on the right or start the timer with ▶.") + "</p>") + "</section>";
    var tiles = '<section class="ov-card ov-ctiles"><div class="ov-h"><h3>' + L("Tätigkeiten", "Activities") + '</h3><small>' + L("Antippen = auswählen · ▶ = Stoppuhr", "Tap = select · ▶ = timer") + "</small></div>" +
      D.cats.map(function (c) {
        var ct = byCat[c.i] || 0;
        return '<div class="ov-tg" style="--c:' + c.c + '"><div class="ov-tgh"><span class="ov-sw"></span><b>' + esc(c.n) + "</b>" + (ct ? "<small>" + fm(ct) + "</small>" : "") +
          '<button type="button" class="ov-ico ov-sm" data-x="addact" data-c="' + c.i + '" aria-label="' + L("Tätigkeit hinzufügen", "Add activity") + '" title="' + L("Tätigkeit hinzufügen", "Add activity") + '">' + ICO.plus + "</button></div>" +
          '<div class="ov-tiles">' + c.a.map(function (a) {
            var at = 0; E.forEach(function (x) { if (x.a === a.i) at += x.m; });
            var run = D.tm && D.tm.a === a.i;
            return '<div class="ov-tile' + (F.a === a.i ? " sel" : "") + (run ? " run" : "") + '"><button type="button" class="ov-tb" data-x="pick" data-a="' + a.i + '">' + esc(a.n) + (at ? "<small>" + fm(at) + "</small>" : "") + "</button>" +
              '<button type="button" class="ov-tp" data-x="' + (run ? "tstop" : "tstart") + '" data-a="' + a.i + '" aria-label="' + (run ? L("Stoppuhr stoppen", "Stop timer") : L("Stoppuhr starten", "Start timer")) + '" title="' + (run ? L("Stoppuhr stoppen", "Stop timer") : L("Stoppuhr starten", "Start timer")) + '">' + (run ? ICO.stop : ICO.play) + "</button></div>";
          }).join("") + (V.addAct === c.i ? '<div class="ov-tile ov-tnew"><input type="text" id="ov-newact" maxlength="60" placeholder="' + L("Neue Tätigkeit …", "New activity …") + '" data-c="' + c.i + '"></div>' : "") + "</div></div>";
      }).join("") + '<p class="ov-note">' + L("Neue Kategorien legst du unter „Kategorien“ an.", "Create new categories under “Categories”.") + "</p></section>";
    return warn + '<div class="ov-log"><div class="ov-col">' + left + '</div><div class="ov-col">' + tiles + "</div></div>";
  }
  function formHTML() {
    var ed = F.edit;
    return '<form class="ov-form" id="ov-form" autocomplete="off"><h3>' + (ed ? L("Eintrag bearbeiten", "Edit entry") : L("Neuer Eintrag", "New entry")) + "</h3>" +
      '<label class="ov-f">' + L("Tätigkeit", "Activity") + '<select id="ov-fa">' + actOptions(F.a, true) + "</select></label>" +
      '<div class="ov-f2"><label class="ov-f">' + L("Stunden", "Hours") + '<input type="number" id="ov-fh" min="0" max="24" step="1" inputmode="numeric" value="' + esc(F.h) + '" placeholder="0"></label>' +
      '<label class="ov-f">' + L("Minuten", "Minutes") + '<input type="number" id="ov-fm" min="0" max="1440" step="1" inputmode="numeric" value="' + esc(F.m) + '" placeholder="0"></label></div>' +
      '<div class="ov-chips">' + DUR.map(function (m) { return '<button type="button" data-x="dur" data-m="' + m + '">' + (m < 60 ? m + " min" : num(m / 60) + " h") + "</button>"; }).join("") + "</div>" +
      '<div class="ov-f2"><label class="ov-f">' + L("Von (optional)", "From (optional)") + '<input type="time" id="ov-fs" value="' + esc(F.s) + '"></label><label class="ov-f">' + L("Bis (optional)", "To (optional)") + '<input type="time" id="ov-fe" value="' + esc(F.e) + '"></label></div>' +
      '<label class="ov-f">' + L("Notiz (optional)", "Note (optional)") + '<input type="text" id="ov-fn" maxlength="300" value="' + esc(F.n) + '"></label>' +
      (ed ? "" : '<label class="ov-f">' + L("Täglich wiederholen bis (optional)", "Repeat daily until (optional)") + '<input type="date" id="ov-fr" value="' + esc(F.r) + '" min="' + addD(U.day, 1) + '"></label>') +
      '<p class="ov-fmsg" id="ov-fmsg"></p><div class="ov-btns"><button type="submit" class="ov-pri ov-big">' + (ed ? L("Speichern", "Save") : L("Eintragen", "Log it")) + "</button>" +
      (ed ? '<button type="button" class="ov-ghost" data-x="fcancel">' + L("Abbrechen", "Cancel") + "</button>" : "") + "</div></form>";
  }
  function entHTML(x) {
    var ix = IX[x.a], s = hm2m(x.s), meta = [esc(ix.c.n)];
    if (s != null) meta.push(x.s + "–" + m2hm(s + x.m));
    if (x.n) meta.push(esc(x.n));
    return '<li class="ov-ent' + (F.edit === x.i ? " sel" : "") + '" style="--c:' + actCol(ix.c, ix.ai) + '"><span class="ov-sw"></span><span class="ov-et"><b>' + esc(ix.a.n) + (x.z ? ' <i class="ov-demo">' + L("Beispiel", "Sample") + "</i>" : "") + "</b><small>" + meta.join(" · ") + "</small></span>" +
      '<b class="ov-em">' + fm(x.m) + "</b><span class=\"ov-eb\">" +
      '<button type="button" class="ov-ico ov-sm" data-x="eedit" data-e="' + x.i + '" aria-label="' + L("Bearbeiten", "Edit") + '" title="' + L("Bearbeiten", "Edit") + '">' + ICO.edit + "</button>" +
      '<button type="button" class="ov-ico ov-sm" data-x="edup" data-e="' + x.i + '" aria-label="' + L("Noch einmal eintragen", "Log again") + '" title="' + L("Noch einmal eintragen", "Log again") + '">' + ICO.dup + "</button>" +
      '<button type="button" class="ov-ico ov-sm" data-x="edel" data-e="' + x.i + '" aria-label="' + L("Löschen", "Delete") + '" title="' + L("Löschen", "Delete") + '">' + ICO.del + "</button></span></li>";
  }
  function formMsg(s) { var el = V.root.querySelector("#ov-fmsg"); if (el) el.textContent = s || ""; }
  function readForm() {
    var q = function (id) { var e = V.root.querySelector(id); return e ? e.value : ""; };
    F.a = q("#ov-fa"); F.h = q("#ov-fh"); F.m = q("#ov-fm"); F.s = q("#ov-fs"); F.e = q("#ov-fe"); F.n = q("#ov-fn"); F.r = q("#ov-fr");
  }
  function formMinutes() {
    var m = (+F.h || 0) * 60 + (+F.m || 0), s = hm2m(F.s), e = hm2m(F.e);
    if (!m && s != null && e != null) m = (e - s + 1440) % 1440;
    return Math.round(m);
  }
  function submitForm() {
    readForm();
    if (!F.a || !IX[F.a]) { formMsg(L("Bitte eine Tätigkeit wählen.", "Please choose an activity.")); return; }
    var m = formMinutes();
    if (!(m > 0)) { formMsg(L("Bitte eine Dauer eingeben (Stunden/Minuten oder Von–Bis).", "Please enter a duration (hours/minutes or from–to).")); return; }
    if (m > 1440) { formMsg(L("Höchstens 24 Stunden pro Eintrag.", "At most 24 hours per entry.")); return; }
    var base = { a: F.a, m: m }; if (hm2m(F.s) != null) base.s = F.s; if (F.n.trim()) base.n = F.n.trim().slice(0, 300);
    if (F.edit) {
      var x = D.e.filter(function (y) { return y.i === F.edit; })[0];
      if (x) { snap(); delete x.s; delete x.n; delete x.z; Object.assign(x, base, { d: U.day }); }
      F.edit = null; save(); clearForm(true); render(); toast(L("Gespeichert.", "Saved.")); return;
    }
    var days = [U.day];
    if (F.r && F.r > U.day) { for (var d = addD(U.day, 1); d <= F.r && days.length < 366; d = addD(d, 1)) days.push(d); }
    days.forEach(function (d) { D.e.push(Object.assign({ i: uid(), d: d }, base)); });
    save(); clearForm(true); render();
    toast((days.length > 1 ? days.length + " × " : "") + IX[base.a].a.n + " · " + fm(m) + L(" eingetragen.", " logged."));
  }
  function clearForm(keepAct) { var a = F ? F.a : ""; F = { a: keepAct ? a : "", h: "", m: "", s: "", e: "", n: "", r: "", edit: null }; }
  function syncTimes(src) { // Von/Bis ↔ Dauer
    readForm();
    var s = hm2m(F.s), e = hm2m(F.e), dur = (+F.h || 0) * 60 + (+F.m || 0);
    if (src === "t" && s != null && e != null) { var m = (e - s + 1440) % 1440; F.h = String(Math.floor(m / 60)); F.m = String(m % 60); setVal("#ov-fh", F.h); setVal("#ov-fm", F.m); }
    else if (src === "d" && s != null && dur > 0) { F.e = m2hm(s + dur); setVal("#ov-fe", F.e); }
    else if (src === "t" && s != null && e == null && dur > 0) { F.e = m2hm(s + dur); setVal("#ov-fe", F.e); }
  }
  function setVal(id, v) { var e = V.root.querySelector(id); if (e) e.value = v; }

  // ---------- Tab: Übersicht ----------
  function rangeControls(kf, ff, tf, list) {
    var k = U[kf];
    return '<div class="ov-rng">' + list.map(function (r) { return '<button type="button" data-x="set" data-f="' + kf + '" data-v="' + r[0] + '" aria-pressed="' + (k === r[0]) + '">' + r[1][lang] + "</button>"; }).join("") + "</div>" +
      (k === "custom" ? '<div class="ov-f2 ov-cust"><label class="ov-f">' + L("Von", "From") + '<input type="date" data-u="' + ff + '" value="' + esc(U[ff] || addD(today(), -29)) + '"></label><label class="ov-f">' + L("Bis", "To") + '<input type="date" data-u="' + tf + '" value="' + esc(U[tf] || today()) + '"></label></div>' : "");
  }
  function filterChips() {
    var o = '<div class="ov-filt"><span class="ov-fl">' + L("Anzeigen:", "Show:") + "</span>";
    if (U.by === "cat") o += D.cats.map(function (c) { return '<button type="button" class="ov-chip" data-x="off" data-id="' + c.i + '" aria-pressed="' + !U.off[c.i] + '" style="--c:' + c.c + '"><span class="ov-sw"></span>' + esc(c.n) + "</button>"; }).join("");
    else o += D.cats.map(function (c) {
      return '<span class="ov-fgrp"><button type="button" class="ov-chip ov-chipc" data-x="off" data-id="' + c.i + '" aria-pressed="' + !U.off[c.i] + '" style="--c:' + c.c + '"><span class="ov-sw"></span>' + esc(c.n) + "</button>" +
        (U.off[c.i] ? "" : c.a.map(function (a, k) { return '<button type="button" class="ov-chip ov-chipa" data-x="off" data-id="' + a.i + '" aria-pressed="' + !U.off[a.i] + '" style="--c:' + actCol(c, k) + '"><span class="ov-sw"></span>' + esc(a.n) + "</button>"; }).join("")) + "</span>";
    }).join("");
    return o + (Object.keys(U.off).some(function (k) { return U.off[k]; }) ? '<button type="button" class="ov-ghost ov-sm" data-x="allon">' + L("Alle zeigen", "Show all") + "</button>" : "") + "</div>";
  }
  function statsHTML() {
    var r = range(U.rng, U.rf, U.rt), A = agg(r, U.by, U.off), nb = baseDays(r, A), BK = buckets(r, U.step);
    var head = '<section class="ov-card ov-ctl">' + rangeControls("rng", "rf", "rt", RANGES) +
      '<div class="ov-ctlrow"><div><span class="ov-fl">' + L("Gruppieren", "Group by") + "</span>" + seg("by", [["cat", L2("Kategorien", "Categories")], ["act", L2("Tätigkeiten", "Activities")]], U.by) + "</div>" +
      "<div><span class=\"ov-fl\">" + L("Durchschnitt über", "Average over") + "</span>" + seg("base", [["all", L2("alle Tage", "all days")], ["rec", L2("nur erfasste Tage", "logged days only")]], U.base) + "</div></div>" + filterChips() + "</section>";
    if (!A.list.length) return head + '<section class="ov-card"><p class="ov-empty">' + L("In diesem Zeitraum gibt es (mit diesem Filter) noch keine Einträge.", "There are no entries in this period (with this filter) yet.") + "</p></section>";
    var top = A.list.slice().sort(function (p, q) { return q.tot - p.tot; })[0];
    var kpi = '<div class="ov-kpis">' +
      kpiHTML(L("Erfasst", "Logged"), fm(A.tot), rangeName(U.rng, r)) +
      kpiHTML(L("Ø pro Tag", "Avg per day"), fm(A.tot / nb), U.base === "rec" ? L("über ", "over ") + nb + L(" erfasste Tage", " logged days") : L("über ", "over ") + nb + L(" Tage", " days")) +
      kpiHTML(L("Erfasste Tage", "Logged days"), A.nrec + " / " + r.n, num(A.nrec / r.n * 100, 0) + " % " + L("des Zeitraums", "of the period")) +
      kpiHTML(L("Größter Posten", "Biggest item"), esc(top.name), fm(top.tot) + " · " + num(top.tot / A.tot * 100, 0) + " %") + "</div>";
    var S = foldTop(series(A.list, BK, A, U.val), 8);
    CH.time = { kind: "col", labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: S, mode: U.mode, avg: U.val === "avg" };
    var stepName = { day: L("Tag", "day"), week: L("Woche", "week"), month: L("Monat", "month") }[BK.step];
    var time = '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Zeitverlauf", "Over time") + "</h3>" +
      '<div class="ov-hctl">' + seg("step", [["auto", L2("Auto", "Auto")], ["day", L2("Tage", "Days")], ["week", L2("Wochen", "Weeks")], ["month", L2("Monate", "Months")]], U.step) +
      seg("val", [["sum", L2("Summe", "Total")], ["avg", L2("Ø pro Tag", "Avg/day")]], U.val) +
      seg("mode", [["stack", L2("Gestapelt", "Stacked")], ["line", L2("Linien", "Lines")], ["pct", L2("Anteile", "Shares")]], U.mode) + "</div></div>" +
      legendHTML(S) + '<div class="ov-chart" data-ch="time"></div><p class="ov-note">' +
      (U.mode === "pct" ? L("Anteil jeder Gruppe an der erfassten Zeit je ", "Share of each group in the logged time per ") + stepName : U.val === "avg" ? L("Ø Minuten pro Tag je ", "Avg minutes per day per ") + stepName : L("Summe je ", "Total per ") + stepName) + ". " + L("Fahr über eine Spalte für die genauen Werte.", "Hover a column for exact values.") + "</p></section>";
    // Verteilung
    var sorted = A.list.slice().sort(function (p, q) { return q.tot - p.tot; }), mx = sorted[0].tot;
    var dist = '<section class="ov-card"><div class="ov-h"><h3>' + L("Verteilung", "Breakdown") + "</h3><small>" + L("Ø pro Tag rechts", "avg per day on the right") + "</small></div>" + '<div class="ov-hb">' + sorted.map(function (g) {
      return '<div class="ov-hbr"><span class="ov-hbn"><span class="ov-sw" style="--c:' + g.col + '"></span>' + esc(g.name) + (g.cat ? "<small>" + esc(g.cat) + "</small>" : "") + '</span><span class="ov-hbt"><span style="--c:' + g.col + ";width:" + Math.max(0.6, g.tot / mx * 100) + '%"></span></span>' +
        '<span class="ov-hbv"><b>' + fm(g.tot) + "</b><small>" + num(g.tot / A.tot * 100, 0) + " % · Ø " + fm(g.tot / nb) + "</small></span></div>";
    }).join("") + "</div></section>";
    // Wochentage
    var wdN = [0, 0, 0, 0, 0, 0, 0];
    for (var d = r.a; d <= r.b; d = addD(d, 1)) if (U.base !== "rec" || A.rec[d]) wdN[dow(d)]++;
    var WD = foldTop(A.list.map(function (g) {
      var v = [0, 0, 0, 0, 0, 0, 0]; Object.keys(g.by).forEach(function (d) { v[dow(d)] += g.by[d]; });
      return { id: g.id, name: g.name, col: g.col, tot: g.tot, v: v.map(function (x, i) { return wdN[i] ? x / wdN[i] : 0; }) };
    }), 8);
    var wdl = lang === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], wdf = lang === "en" ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] : ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
    CH.wd = { kind: "col", labels: wdl, full: wdf.map(function (n, i) { return n + " · Ø " + L("aus ", "from ") + wdN[i] + " " + (wdN[i] === 1 ? L("Tag", "day") : L("Tagen", "days")); }), series: WD, mode: "stack", avg: true };
    var wd = '<section class="ov-card"><div class="ov-h"><h3>' + L("Wochentage", "Weekdays") + "</h3><small>" + L("Ø pro Wochentag", "avg per weekday") + "</small></div>" + legendHTML(WD) + '<div class="ov-chart" data-ch="wd"></div></section>';
    return head + kpi + time + '<div class="ov-two">' + dist + wd + "</div>" + tableHTML(A, nb, r);
  }
  function kpiHTML(h, v, s) { return '<div class="ov-kpi"><span>' + h + "</span><b>" + v + "</b><small>" + s + "</small></div>"; }
  function legendHTML(S) { return S.length < 2 ? "" : '<div class="ov-leg">' + S.map(function (s) { return '<span><span class="ov-sw" style="--c:' + s.col + '"></span>' + esc(s.name) + "</span>"; }).join("") + "</div>"; }
  function tableHTML(A, nb, r) {
    var cols = [["name", L2("Name", "Name")], ["tot", L2("Gesamt", "Total")], ["pct", L2("Anteil", "Share")], ["day", L2("Ø pro Tag", "Avg/day")], ["week", L2("Ø pro Woche", "Avg/week")],
      ["cnt", L2("Einträge", "Entries")], ["freq", L2("Häufigkeit", "Frequency")], ["per", L2("Ø je Eintrag", "Avg/entry")], ["nd", L2("Tage aktiv", "Active days")]];
    var rows = A.list.map(function (g) { return { g: g, name: g.name, tot: g.tot, pct: g.tot / A.tot, day: g.tot / nb, week: g.tot / nb * 7, cnt: g.cnt, freq: g.cnt / nb * 7, per: g.tot / g.cnt, nd: g.nd }; });
    var sk = U.sort[0], sd = U.sort[1];
    rows.sort(function (p, q) { var a = p[sk], b = q[sk]; return (typeof a === "string" ? a.localeCompare(b) : a - b) * sd; });
    function cell(rw, k) {
      switch (k) {
        case "name": return '<td class="ov-tn"><span class="ov-sw" style="--c:' + rw.g.col + '"></span>' + esc(rw.name) + (rw.g.cat ? "<small>" + esc(rw.g.cat) + "</small>" : "") + "</td>";
        case "tot": return "<td>" + fm(rw.tot) + "</td>";
        case "pct": return "<td>" + num(rw.pct * 100, 1) + " %</td>";
        case "day": return "<td><b>" + fm(rw.day) + "</b></td>";
        case "week": return "<td>" + fm(rw.week) + "</td>";
        case "cnt": return "<td>" + rw.cnt + "</td>";
        case "freq": return "<td>" + num(rw.freq, 1) + L("× / Woche", "× / week") + "</td>";
        case "per": return "<td>" + fm(rw.per) + "</td>";
        case "nd": return "<td>" + rw.nd + "</td>";
      }
    }
    var cnt = rows.reduce(function (s, x) { return s + x.cnt; }, 0);
    return '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Durchschnittswerte", "Averages") + "</h3></div>" +
      '<div class="ov-tw"><table class="ov-tab"><thead><tr>' + cols.map(function (c) { return '<th><button type="button" data-x="sort" data-k="' + c[0] + '"' + (sk === c[0] ? ' class="on"' : "") + ">" + c[1][lang] + (sk === c[0] ? (sd < 0 ? " ↓" : " ↑") : "") + "</button></th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (rw) { return "<tr>" + cols.map(function (c) { return cell(rw, c[0]); }).join("") + "</tr>"; }).join("") +
      '</tbody><tfoot><tr><td class="ov-tn">' + L("Summe", "Total") + "</td><td>" + fm(A.tot) + "</td><td>100 %</td><td><b>" + fm(A.tot / nb) + "</b></td><td>" + fm(A.tot / nb * 7) + "</td><td>" + cnt + "</td><td>" + num(cnt / nb * 7, 1) + L("× / Woche", "× / week") + "</td><td>" + fm(A.tot / Math.max(1, cnt)) + "</td><td>" + A.nrec + "</td></tr></tfoot></table></div>" +
      '<p class="ov-note">' + (U.base === "rec"
        ? L("Ø pro Tag = Summe ÷ " + nb + " erfasste Tage (Tage, an denen du überhaupt etwas eingetragen hast). ", "Avg per day = total ÷ " + nb + " logged days (days on which you logged anything at all). ")
        : L("Ø pro Tag = Summe ÷ " + nb + " Tage im Zeitraum. Beispiel: 4 × 30 min Einkaufen in einer Woche = 120 min ÷ 7 Tage ≈ 17 min pro Tag. ", "Avg per day = total ÷ " + nb + " days in the period. Example: 4 × 30 min shopping in a week = 120 min ÷ 7 days ≈ 17 min per day. ")) +
      L("Häufigkeit = wie oft pro Woche du die Tätigkeit im Schnitt einträgst. Klick auf eine Spaltenüberschrift sortiert.", "Frequency = how often per week you log it on average. Click a column header to sort.") + "</p></section>";
  }

  // ---------- Tab: Vergleich ----------
  function itemOptions(sel) {
    return '<option value="all"' + (sel === "all" ? " selected" : "") + ">" + L("Alles Erfasste", "Everything logged") + "</option>" +
      '<optgroup label="' + L("Kategorien", "Categories") + '">' + D.cats.map(function (c) { return '<option value="c:' + c.i + '"' + (sel === "c:" + c.i ? " selected" : "") + ">" + esc(c.n) + "</option>"; }).join("") + "</optgroup>" +
      D.cats.filter(function (c) { return c.a.length; }).map(function (c) { return '<optgroup label="' + esc(c.n) + '">' + c.a.map(function (a) { return '<option value="a:' + a.i + '"' + (sel === "a:" + a.i ? " selected" : "") + ">" + esc(a.n) + "</option>"; }).join("") + "</optgroup>"; }).join("");
  }
  function itemName(it) { if (it === "all") return L("Alles Erfasste", "Everything logged"); var id = it.slice(2); if (it[0] === "c") { var c = catById(id); return c ? c.n : "?"; } return IX[id] ? IX[id].a.n : "?"; }
  function itemMatch(it, x) { if (it === "all") return true; var ix = IX[x.a]; if (!ix) return false; return it[0] === "c" ? ix.c.i === it.slice(2) : x.a === it.slice(2); }
  function validItem(it) { return it === "all" || (it[0] === "c" ? !!catById(it.slice(2)) : !!IX[it.slice(2)]); }
  function cmpHTML() {
    var head = '<section class="ov-card ov-ctl"><div class="ov-ctlrow"><div><span class="ov-fl">' + L("Was vergleichen?", "What to compare?") + "</span>" + seg("ck", [["items", L2("Dinge gegenüberstellen", "Compare things")], ["per", L2("Zeiträume vergleichen", "Compare periods")]], U.ck) + "</div>" +
      "<div><span class=\"ov-fl\">" + L("Durchschnitt über", "Average over") + "</span>" + seg("base", [["all", L2("alle Tage", "all days")], ["rec", L2("nur erfasste Tage", "logged days only")]], U.base) + "</div></div>";
    return U.ck === "per" ? head + perHTML() : head + itemsHTML();
  }
  function itemsHTML() {
    U.ci = (U.ci || []).filter(validItem);
    if (!U.ci.length) U.ci = D.cats.slice(0, 2).map(function (c) { return "c:" + c.i; });
    var r = range(U.crng, U.crf, U.crt), BK = buckets(r, U.cstep), recAll = {}, nrec = 0;
    var S = U.ci.map(function (it, k) { return { id: it, name: itemName(it), col: PAL[k % PAL.length], v: BK.B.map(function () { return 0; }), tot: 0, cnt: 0, days: {} }; });
    D.e.forEach(function (x) {
      if (x.d < r.a || x.d > r.b) return; if (!recAll[x.d]) { recAll[x.d] = 1; nrec++; }
      var i = BK.idx[x.d];
      S.forEach(function (s) { if (itemMatch(s.id, x)) { s.v[i] += x.m; s.tot += x.m; s.cnt++; s.days[x.d] = 1; } });
    });
    BK.B.forEach(function (b) { for (var d = b.a; d <= b.b; d = addD(d, 1)) if (recAll[d]) b.nrec++; });
    var nb = Math.max(1, U.base === "rec" ? nrec : r.n);
    if (U.cval === "avg") S.forEach(function (s) { s.v = s.v.map(function (x, i) { var b = BK.B[i], n = U.base === "rec" ? b.nrec : b.n; return n ? x / n : 0; }); });
    CH.cmp = { kind: "col", labels: BK.B.map(function (b) { return b.lab; }), full: BK.B.map(function (b) { return b.full; }), series: S, mode: U.cmode, avg: U.cval === "avg" };
    var slots = '<div class="ov-slots">' + U.ci.map(function (it, k) {
      return '<span class="ov-slot" style="--c:' + PAL[k % PAL.length] + '"><span class="ov-sw"></span><select data-ci="' + k + '">' + itemOptions(it) + "</select>" + (U.ci.length > 1 ? '<button type="button" class="ov-ico ov-sm" data-x="crem" data-i="' + k + '" aria-label="' + L("Entfernen", "Remove") + '">' + ICO.del + "</button>" : "") + "</span>";
    }).join("") + (U.ci.length < 6 ? '<button type="button" class="ov-ghost ov-sm" data-x="cadd">' + ICO.plus + L("Hinzufügen", "Add") + "</button>" : "") + "</div>";
    var first = S[0], fd0 = first.tot / nb;
    var tab = '<div class="ov-tw"><table class="ov-tab"><thead><tr><th>' + L("Name", "Name") + "</th><th>" + L("Gesamt", "Total") + "</th><th>" + L("Ø pro Tag", "Avg/day") + "</th><th>" + L("Ø pro Woche", "Avg/week") + "</th><th>" + L("Einträge", "Entries") + "</th><th>" + L("Ø je Eintrag", "Avg/entry") + "</th><th>" + L("Tage aktiv", "Active days") + "</th><th>" + L("Im Verhältnis zu ", "Relative to ") + esc(first.name) + "</th></tr></thead><tbody>" +
      S.map(function (s, k) {
        var dd = s.tot / nb;
        return '<tr><td class="ov-tn"><span class="ov-sw" style="--c:' + s.col + '"></span>' + esc(s.name) + "</td><td>" + fm(s.tot) + "</td><td><b>" + fm(dd) + "</b></td><td>" + fm(dd * 7) + "</td><td>" + s.cnt + "</td><td>" + (s.cnt ? fm(s.tot / s.cnt) : "–") + "</td><td>" + Object.keys(s.days).length + "</td><td>" +
          (k === 0 ? "–" : fd0 > 0 ? "× " + num(dd / fd0, 2) + " (" + (dd >= fd0 ? "+" : "−") + fm(Math.abs(dd - fd0)) + L(" pro Tag", " per day") + ")" : "–") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    return rangeControls("crng", "crf", "crt", RANGES) + slots + "</section>" +
      '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Gegenüberstellung", "Side by side") + '</h3><div class="ov-hctl">' + seg("cstep", [["auto", L2("Auto", "Auto")], ["day", L2("Tage", "Days")], ["week", L2("Wochen", "Weeks")], ["month", L2("Monate", "Months")]], U.cstep) +
      seg("cval", [["sum", L2("Summe", "Total")], ["avg", L2("Ø pro Tag", "Avg/day")]], U.cval) + seg("cmode", [["line", L2("Linien", "Lines")], ["group", L2("Balken", "Bars")]], U.cmode) + "</div></div>" +
      legendHTML(S) + '<div class="ov-chart" data-ch="cmp"></div>' + tab + '<p class="ov-note">' + L("Tipp: Kategorien und einzelne Tätigkeiten lassen sich frei mischen, z. B. „Kreativ“ gegen „Geldarbeit“ oder „Einkaufen“ gegen „Kochen“.", "Tip: categories and single activities can be mixed freely, e.g. “Creative” vs “Paid work” or “Shopping” vs “Cooking”.") + "</p></section>";
  }
  function perHTML() {
    var ra = range(U.pa, U.paf, U.pat), rb = range(U.pb, U.pbf, U.pbt), A = agg(ra, U.pby, {}), B = agg(rb, U.pby, {}), na = baseDays(ra, A), nbb = baseDays(rb, B);
    var ids = {}, rows = [];
    A.list.concat(B.list).forEach(function (g) { if (ids[g.id]) return; ids[g.id] = 1; rows.push(g); });
    var ord = {}; (U.pby === "act" ? Object.keys(IX).map(function (k) { return IX[k]; }).sort(function (p, q) { return p.ci - q.ci || p.ai - q.ai; }).map(function (x) { return x.a.i; }) : D.cats.map(function (c) { return c.i; })).forEach(function (id, i) { ord[id] = i; });
    rows.sort(function (p, q) { return ord[p.id] - ord[q.id]; });
    function get(L_, id) { for (var i = 0; i < L_.list.length; i++) if (L_.list[i].id === id) return L_.list[i].tot; return 0; }
    var R = rows.map(function (g) { var a = get(A, g.id) / na, b = get(B, g.id) / nbb; return { g: g, a: a, b: b, d: a - b }; });
    var mx = R.reduce(function (m, x) { return Math.max(m, Math.abs(x.d)); }, 1);
    function sel(k, f, t, lab) {
      return '<div class="ov-pbox"><span class="ov-fl">' + lab + '</span><select data-u="' + k + '">' + PERIODS.map(function (p) { return '<option value="' + p[0] + '"' + (U[k] === p[0] ? " selected" : "") + ">" + p[1][lang] + "</option>"; }).join("") + "</select>" +
        (U[k] === "custom" ? '<div class="ov-f2"><input type="date" data-u="' + f + '" value="' + esc(U[f] || addD(today(), -29)) + '"><input type="date" data-u="' + t + '" value="' + esc(U[t] || today()) + '"></div>' : "") + "<small>" + rangeName(U[k], range(U[k], U[f], U[t])) + "</small></div>";
    }
    var h = '<div class="ov-pers">' + sel("pa", "paf", "pat", L("Zeitraum A", "Period A")) + '<span class="ov-vs">vs.</span>' + sel("pb", "pbf", "pbt", L("Zeitraum B", "Period B")) + "</div>" +
      '<div class="ov-ctlrow"><div><span class="ov-fl">' + L("Gruppieren", "Group by") + "</span>" + seg("pby", [["cat", L2("Kategorien", "Categories")], ["act", L2("Tätigkeiten", "Activities")]], U.pby) + "</div></div></section>";
    if (!R.length) return h + '<section class="ov-card"><p class="ov-empty">' + L("In beiden Zeiträumen gibt es noch keine Einträge.", "There are no entries in either period yet.") + "</p></section>";
    var ta = A.tot / na, tb = B.tot / nbb;
    return h + '<section class="ov-card ov-wide"><div class="ov-h"><h3>' + L("Ø pro Tag: A gegen B", "Avg per day: A vs B") + '</h3><small>' + L("Balken = Unterschied pro Tag", "bar = difference per day") + "</small></div>" +
      '<div class="ov-dv"><div class="ov-dvh"><span></span><span class="ov-dvm"><span>' + L("weniger in A", "less in A") + "</span><span>" + L("mehr in A", "more in A") + "</span></span><span></span></div>" + R.map(function (x) {
        var w = Math.abs(x.d) / mx * 50;
        return '<div class="ov-dvr"><span class="ov-hbn"><span class="ov-sw" style="--c:' + x.g.col + '"></span>' + esc(x.g.name) + (x.g.cat ? "<small>" + esc(x.g.cat) + "</small>" : "") + "</span>" +
          '<span class="ov-dvt"><span class="ov-dvb ' + (x.d >= 0 ? "pos" : "neg") + '" style="' + (x.d >= 0 ? "left:50%" : "right:50%") + ";width:" + Math.max(x.d ? 0.5 : 0, w) + '%"></span></span>' +
          '<span class="ov-hbv"><b>' + (Math.abs(x.d) < 0.5 ? "±0" : (x.d > 0 ? "+" : "−") + fm(Math.abs(x.d))) + "</b><small>A " + fm(x.a) + " · B " + fm(x.b) + "</small></span></div>";
      }).join("") + "</div>" +
      '<p class="ov-note">' + L("Verglichen wird der Durchschnitt pro Tag, damit unterschiedlich lange Zeiträume fair sind (A: ", "Compared by average per day so that periods of different length are fair (A: ") + na + L(" Tage, B: ", " days, B: ") + nbb + L(" Tage). Insgesamt erfasst: A ", " days). Logged in total: A ") + fm(ta) + L(" pro Tag, B ", " per day, B ") + fm(tb) + L(" pro Tag.", " per day.") + "</p></section>";
  }

  // ---------- Tab: Kategorien ----------
  function counts() { var o = {}; D.e.forEach(function (x) { var c = o[x.a] || (o[x.a] = { n: 0, m: 0 }); c.n++; c.m += x.m; }); return o; }
  function catsHTML() {
    var C = counts();
    return '<section class="ov-card"><div class="ov-h"><h3>' + L("Kategorien und Tätigkeiten", "Categories and activities") + "</h3></div><p class=\"ov-note\">" + L("Namen und Farben änderst du direkt im Feld. Eine Tätigkeit kannst du in eine andere Kategorie verschieben, ihre Einträge wandern mit.", "Change names and colours right in the field. You can move an activity to another category; its entries move with it.") + "</p>" +
      '<div class="ov-mgr">' + D.cats.map(function (c, ci) {
        var cn = 0, cm = 0; c.a.forEach(function (a) { if (C[a.i]) { cn += C[a.i].n; cm += C[a.i].m; } });
        return '<div class="ov-mc" style="--c:' + c.c + '"><div class="ov-mch"><input type="color" value="' + c.c + '" data-mc="col" data-c="' + c.i + '" aria-label="' + L("Farbe", "Colour") + '"><input type="text" class="ov-mn" value="' + esc(c.n) + '" maxlength="60" data-mc="name" data-c="' + c.i + '" aria-label="' + L("Name der Kategorie", "Category name") + '">' +
          "<small>" + cn + " " + L("Einträge", "entries") + (cm ? " · " + fm(cm) : "") + "</small>" +
          '<span class="ov-eb"><button type="button" class="ov-ico ov-sm" data-x="cup" data-c="' + c.i + '"' + (ci ? "" : " disabled") + ' aria-label="' + L("Nach oben", "Move up") + '">' + ICO.up + '</button><button type="button" class="ov-ico ov-sm" data-x="cdown" data-c="' + c.i + '"' + (ci < D.cats.length - 1 ? "" : " disabled") + ' aria-label="' + L("Nach unten", "Move down") + '">' + ICO.down + '</button><button type="button" class="ov-ico ov-sm" data-x="cdel" data-c="' + c.i + '" aria-label="' + L("Kategorie löschen", "Delete category") + '" title="' + L("Kategorie löschen", "Delete category") + '">' + ICO.del + "</button></span></div>" +
          '<ul class="ov-mal">' + c.a.map(function (a, ai) {
            var k = C[a.i];
            return '<li><span class="ov-sw" style="--c:' + actCol(c, ai) + '"></span><input type="text" value="' + esc(a.n) + '" maxlength="60" data-ma="name" data-a="' + a.i + '" aria-label="' + L("Name der Tätigkeit", "Activity name") + '">' +
              "<small>" + (k ? k.n + " · " + fm(k.m) : L("noch leer", "empty")) + "</small>" +
              '<select data-ma="move" data-a="' + a.i + '" aria-label="' + L("In Kategorie verschieben", "Move to category") + '">' + D.cats.map(function (o) { return '<option value="' + o.i + '"' + (o.i === c.i ? " selected" : "") + ">" + esc(o.n) + "</option>"; }).join("") + "</select>" +
              '<span class="ov-eb"><button type="button" class="ov-ico ov-sm" data-x="aup" data-a="' + a.i + '"' + (ai ? "" : " disabled") + ' aria-label="' + L("Nach oben", "Move up") + '">' + ICO.up + '</button><button type="button" class="ov-ico ov-sm" data-x="adown" data-a="' + a.i + '"' + (ai < c.a.length - 1 ? "" : " disabled") + ' aria-label="' + L("Nach unten", "Move down") + '">' + ICO.down + '</button><button type="button" class="ov-ico ov-sm" data-x="adel" data-a="' + a.i + '" aria-label="' + L("Tätigkeit löschen", "Delete activity") + '">' + ICO.del + "</button></span></li>";
          }).join("") + '<li class="ov-madd"><input type="text" maxlength="60" placeholder="' + L("Neue Tätigkeit …", "New activity …") + '" data-newin="' + c.i + '"><button type="button" class="ov-ghost ov-sm" data-x="addact2" data-c="' + c.i + '">' + ICO.plus + L("Hinzufügen", "Add") + "</button></li></ul></div>";
      }).join("") + "</div>" +
      '<div class="ov-newcat"><input type="text" id="ov-ncat" maxlength="60" placeholder="' + L("Name der neuen Kategorie", "Name of the new category") + '"><button type="button" class="ov-pri" data-x="addcat">' + ICO.plus + L("Kategorie anlegen", "Create category") + "</button></div></section>";
  }
  function addAct(cid, name) {
    var c = catById(cid); name = String(name || "").trim().slice(0, 60); if (!c || !name) return null;
    var a = { i: uid(), n: name }; c.a.push(a); reindex(); save(); return a;
  }
  function moveIn(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }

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
    var rows = [[L("Datum", "Date"), L("Von", "From"), L("Bis", "To"), L("Minuten", "Minutes"), L("Stunden", "Hours"), L("Kategorie", "Category"), L("Tätigkeit", "Activity"), L("Notiz", "Note")].join(sep)];
    D.e.slice().sort(function (p, q2) { return p.d < q2.d ? -1 : p.d > q2.d ? 1 : (hm2m(p.s) || 0) - (hm2m(q2.s) || 0); }).forEach(function (x) {
      var ix = IX[x.a]; if (!ix) return; var s = hm2m(x.s), h = (Math.round(x.m / 60 * 100) / 100).toString();
      rows.push([x.d, x.s || "", s != null ? m2hm(s + x.m) : "", x.m, de ? h.replace(".", ",") : h, q(ix.c.n), q(ix.a.n), q(x.n || "")].join(sep));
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
      // Zusammenführen: Kategorien über ID oder gleichen Namen, Tätigkeiten ebenso, Einträge über ID
      var map = {}, addC = 0, addA = 0, addE = 0;
      data.cats.forEach(function (c) {
        var mine = catById(c.i) || D.cats.filter(function (x) { return x.n.toLowerCase() === c.n.toLowerCase(); })[0];
        if (!mine) { mine = { i: c.i, n: c.n, c: c.c, a: [] }; D.cats.push(mine); addC++; }
        c.a.forEach(function (a) {
          var ma = IX[a.i] ? IX[a.i].a : mine.a.filter(function (x) { return x.n.toLowerCase() === a.n.toLowerCase(); })[0];
          if (!ma) { ma = { i: IX[a.i] ? uid() : a.i, n: a.n }; mine.a.push(ma); addA++; }
          map[a.i] = ma.i;
        });
        reindex();
      });
      var have = {}; D.e.forEach(function (x) { have[x.i] = 1; });
      data.e.forEach(function (x) { if (have[x.i] || !map[x.a]) return; var y = Object.assign({}, x, { a: map[x.a] }); D.e.push(y); addE++; });
      reindex(); save(); render();
      toast(L("Zusammengeführt: ", "Merged: ") + addE + L(" Einträge, ", " entries, ") + addA + L(" Tätigkeiten, ", " activities, ") + addC + L(" Kategorien neu.", " categories new."), true, 9000);
    };
    rd.readAsText(file);
  }
  function demoData() {
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(4242);
    function act(ci, ai) { var c = D.cats[ci]; return c && c.a[ai] ? c.a[ai].i : null; }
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
      var sum = 0; plan = plan.filter(function (p) { sum += p[2]; return sum <= 1260; });   // nie mehr als 21 h am Tag
      plan.forEach(function (p) { var a = act(p[0], p[1]); if (!a) return; D.e.push({ i: uid() + n, d: d, a: a, m: Math.round(p[2] / 5) * 5, s: p[3], z: 1 }); n++; });
    }
    return n;
  }

  // ---------- Diagramme (SVG, Breite = Platz im Kasten) ----------
  function axis(max) {
    if (!(max > 0)) max = 60;
    if (max < 90) { var st = [5, 10, 15, 20, 30].filter(function (s) { return max / s <= 5; })[0] || 30; return { step: st, max: Math.ceil(max / st) * st, fmt: function (v) { return v ? v + " min" : "0"; } }; }
    var h = max / 60, sh = [0.5, 1, 2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].filter(function (s) { return h / s <= 5; })[0] || 10000;
    return { step: sh * 60, max: Math.ceil(h / sh) * sh * 60, fmt: function (v) { return v ? num(v / 60) + " h" : "0"; } };
  }
  function drawCharts() {
    if (!V) return;
    V.root.querySelectorAll("[data-ch]").forEach(function (el) { var C = CH[el.getAttribute("data-ch")]; if (C) drawCol(el, C, el.getAttribute("data-ch")); });
  }
  function drawCol(el, C, id) {
    var w = Math.max(260, el.clientWidth || 600), h = w < 520 ? 220 : 270, ml = 50, mr = 8, mt = 12, mb = 28, pw = w - ml - mr, ph = h - mt - mb, n = C.labels.length, S = C.series;
    var tot = C.labels.map(function (_, i) { return S.reduce(function (s, x) { return s + x.v[i]; }, 0); }), max = 0;
    if (C.mode === "line" || C.mode === "group") S.forEach(function (s) { s.v.forEach(function (v) { if (v > max) max = v; }); }); else if (C.mode !== "pct") tot.forEach(function (v) { if (v > max) max = v; });
    var ax = C.mode === "pct" ? { step: 25, max: 100, fmt: function (v) { return v + " %"; } } : axis(max);
    var y = function (v) { return mt + ph - (v / ax.max) * ph; }, bw = pw / n, x0 = function (i) { return ml + i * bw; };
    var o = "";
    for (var v = 0; v <= ax.max + 1e-6; v += ax.step) o += '<line class="ov-gl" x1="' + ml + '" x2="' + (w - mr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="ov-yl" x="' + (ml - 7) + '" y="' + (y(v) + 4).toFixed(1) + '">' + ax.fmt(v) + "</text>";
    var bar = Math.max(2, Math.min(56, bw * (n > 40 ? 0.86 : 0.68))), gap = n > 60 ? 0 : 1;
    if (C.mode === "line") {
      S.forEach(function (s) {
        var pts = s.v.map(function (val, i) { return (x0(i) + bw / 2).toFixed(1) + "," + y(val).toFixed(1); });
        o += '<polyline class="ov-ln" points="' + pts.join(" ") + '" style="stroke:' + s.col + '"/>';
        if (n <= 45) s.v.forEach(function (val, i) { o += '<circle class="ov-dt" cx="' + (x0(i) + bw / 2).toFixed(1) + '" cy="' + y(val).toFixed(1) + '" r="4" style="fill:' + s.col + '"/>'; });
      });
    } else if (C.mode === "group") {
      var k = S.length, gw = Math.min(bw * 0.8, 22 * k + 4), sw = gw / k;
      C.labels.forEach(function (_, i) { S.forEach(function (s, j) { var val = s.v[i]; if (val <= 0) return; var yy = y(val); o += '<rect x="' + (x0(i) + (bw - gw) / 2 + j * sw + 0.5).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + Math.max(1, sw - 1).toFixed(1) + '" height="' + (mt + ph - yy).toFixed(1) + '" rx="2" style="fill:' + s.col + '"/>'; }); });
    } else {
      C.labels.forEach(function (_, i) {
        var acc = 0, bx = x0(i) + (bw - bar) / 2;
        S.forEach(function (s) {
          var val = C.mode === "pct" ? (tot[i] ? s.v[i] / tot[i] * 100 : 0) : s.v[i]; if (val <= 0) return;
          var y1 = y(acc + val), y0 = y(acc); acc += val;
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
    var tot = C.series.reduce(function (s, x) { return s + x.v[i]; }, 0);
    var rows = C.series.map(function (s) { return { s: s, v: s.v[i] }; }).filter(function (r) { return r.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    return "<b>" + esc(C.full[i]) + "</b>" + (C.avg ? '<em class="ov-tsub">' + L("Ø pro Tag", "avg per day") + "</em>" : "") +
      (rows.length ? rows.map(function (r) { return '<span class="ov-tr"><span class="ov-sw" style="--c:' + r.s.col + '"></span><span>' + esc(r.s.name) + "</span><b>" + fm(r.v) + (C.mode === "pct" || C.mode === "stack" ? " · " + num(r.v / tot * 100, 0) + " %" : "") + "</b></span>"; }).join("") : '<span class="ov-tr">' + L("nichts erfasst", "nothing logged") + "</span>") +
      (rows.length > 1 && C.mode !== "line" && C.mode !== "group" ? '<span class="ov-tr ov-tt"><span></span><span>' + L("Summe", "Total") + "</span><b>" + fm(tot) + "</b></span>" : "");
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
      case "tab": U.tab = A("k"); V.addAct = null; saveUI(); render(); window.scrollTo({ top: Math.min(window.scrollY, V.root.querySelector(".ov-app").offsetTop - 20) }); break;
      case "set": U[A("f")] = A("v"); saveUI(); render(); break;
      case "dprev": readForm(); U.day = addD(U.day, -1); render(); break;
      case "dnext": readForm(); U.day = addD(U.day, 1); render(); break;
      case "dtoday": readForm(); U.day = today(); render(); break;
      case "dur": { var m = +A("m"); setVal("#ov-fh", Math.floor(m / 60) || ""); setVal("#ov-fm", m % 60 || ""); syncTimes("d"); formMsg(""); break; }
      case "pick": readForm(); F.a = A("a"); var sel = V.root.querySelector("#ov-fa"); if (sel) sel.value = F.a; V.root.querySelectorAll(".ov-tile.sel").forEach(function (t) { t.classList.remove("sel"); }); b.parentNode.classList.add("sel"); formMsg("");
        var fh = V.root.querySelector("#ov-fh"); if (fh && window.innerWidth > 860) fh.focus(); else if (fh) V.root.querySelector("#ov-form").scrollIntoView({ behavior: "smooth", block: "center" }); break;
      case "tstart": readForm(); timerStart(A("a")); break;
      case "tstop": readForm(); timerStop(); break;
      case "tdrop": if (confirm(L("Stoppuhr verwerfen, ohne einzutragen?", "Discard the timer without logging?"))) { D.tm = null; save(); render(); } break;
      case "fcancel": clearForm(true); render(); break;
      case "eedit": { var ent = D.e.filter(function (y) { return y.i === A("e"); })[0]; if (!ent) break;
        F = { a: ent.a, h: String(Math.floor(ent.m / 60) || ""), m: String(ent.m % 60 || ""), s: ent.s || "", e: ent.s ? m2hm(hm2m(ent.s) + ent.m) : "", n: ent.n || "", r: "", edit: ent.i };
        U.day = ent.d; render(); V.root.querySelector("#ov-form").scrollIntoView({ behavior: "smooth", block: "center" }); break; }
      case "edup": { var en = D.e.filter(function (y) { return y.i === A("e"); })[0]; if (!en) break; var cp = Object.assign({}, en, { i: uid() }); delete cp.z; D.e.push(cp); save(); render(); toast(IX[cp.a].a.n + " · " + fm(cp.m) + L(" noch einmal eingetragen.", " logged again.")); break; }
      case "edel": snap(); D.e = D.e.filter(function (y) { return y.i !== A("e"); }); if (F.edit === A("e")) clearForm(true); save(); render(); toast(L("Eintrag gelöscht.", "Entry deleted."), true); break;
      case "copyprev": { var pv = dayEntries(addD(U.day, -1)); if (!pv.length) { toast(L("Am Vortag gibt es keine Einträge.", "There are no entries on the day before.")); break; }
        snap(); pv.forEach(function (y) { var c2 = Object.assign({}, y, { i: uid(), d: U.day }); delete c2.z; D.e.push(c2); }); save(); render(); toast(pv.length + L(" Einträge vom Vortag übernommen.", " entries copied from the day before."), true); break; }
      case "addact": V.addAct = V.addAct === A("c") ? null : A("c"); readForm(); render(); var ni = V.root.querySelector("#ov-newact"); if (ni) ni.focus(); break;
      case "off": U.off[A("id")] = !U.off[A("id")]; saveUI(); render(); break;
      case "allon": U.off = {}; saveUI(); render(); break;
      case "sort": { var k = A("k"); U.sort = [k, U.sort[0] === k ? -U.sort[1] : (k === "name" ? 1 : -1)]; saveUI(); render(); break; }
      case "cadd": U.ci.push(D.cats[U.ci.length % D.cats.length] ? "c:" + D.cats[U.ci.length % D.cats.length].i : "all"); saveUI(); render(); break;
      case "crem": U.ci.splice(+A("i"), 1); saveUI(); render(); break;
      case "cup": case "cdown": { var ci = D.cats.indexOf(catById(A("c"))); moveIn(D.cats, ci, x === "cup" ? -1 : 1); reindex(); save(); render(); break; }
      case "cdel": { var cc = catById(A("c")); if (!cc) break; var ids = {}; cc.a.forEach(function (a) { ids[a.i] = 1; }); var ne = D.e.filter(function (y) { return ids[y.a]; }).length;
        if (!confirm(ne ? L("Kategorie „" + cc.n + "“ mit " + cc.a.length + " Tätigkeiten und " + ne + " Einträgen löschen? Tipp: Verschieb vorher die Tätigkeiten, die du behalten willst.", "Delete category “" + cc.n + "” with " + cc.a.length + " activities and " + ne + " entries? Tip: move the activities you want to keep first.") : L("Kategorie „" + cc.n + "“ löschen?", "Delete category “" + cc.n + "”?"))) break;
        snap(); D.cats = D.cats.filter(function (c) { return c !== cc; }); D.e = D.e.filter(function (y) { return !ids[y.a]; }); if (D.tm && ids[D.tm.a]) D.tm = null; reindex(); save(); render(); toast(L("Kategorie gelöscht.", "Category deleted."), true); break; }
      case "aup": case "adown": { var ix = IX[A("a")]; if (!ix) break; moveIn(ix.c.a, ix.ai, x === "aup" ? -1 : 1); reindex(); save(); render(); break; }
      case "adel": { var ia = IX[A("a")]; if (!ia) break; var na = D.e.filter(function (y) { return y.a === ia.a.i; }).length;
        if (!confirm(na ? L("Tätigkeit „" + ia.a.n + "“ und ihre " + na + " Einträge löschen?", "Delete activity “" + ia.a.n + "” and its " + na + " entries?") : L("Tätigkeit „" + ia.a.n + "“ löschen?", "Delete activity “" + ia.a.n + "”?"))) break;
        snap(); ia.c.a.splice(ia.ai, 1); D.e = D.e.filter(function (y) { return y.a !== ia.a.i; }); if (D.tm && D.tm.a === ia.a.i) D.tm = null; reindex(); save(); render(); toast(L("Tätigkeit gelöscht.", "Activity deleted."), true); break; }
      case "addact2": { var inp = V.root.querySelector('[data-newin="' + A("c") + '"]'); if (inp && addAct(A("c"), inp.value)) { render(); var again = V.root.querySelector('[data-newin="' + A("c") + '"]'); if (again) again.focus(); } break; }
      case "addcat": { var nc = V.root.querySelector("#ov-ncat"), nm = nc && nc.value.trim().slice(0, 60); if (!nm) { if (nc) nc.focus(); break; }
        var used = {}; D.cats.forEach(function (c) { used[c.c.toLowerCase()] = 1; }); var col = PAL.filter(function (p) { return !used[p]; })[0] || "#" + ((Math.random() * 0xffffff) | 0).toString(16).padStart(6, "0");
        D.cats.push({ i: uid(), n: nm, c: col, a: [] }); reindex(); save(); render(); var last = V.root.querySelectorAll("[data-newin]"); if (last.length) last[last.length - 1].focus(); toast(L("Kategorie angelegt – jetzt Tätigkeiten hinzufügen.", "Category created – now add activities.")); break; }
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
    else if (t.id === "ov-fa" || t.id === "ov-fn") readForm();
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === "ov-day" && t.value) { readForm(); U.day = t.value; render(); return; }
    if (t.id === "ov-fs" || t.id === "ov-fe") { syncTimes("t"); return; }
    if (t.id === "ov-fa") { readForm(); V.root.querySelectorAll(".ov-tile").forEach(function (x) { var bb = x.querySelector("[data-a]"); x.classList.toggle("sel", !!bb && bb.getAttribute("data-a") === t.value); }); return; }
    if (t.id === "ov-file") { if (t.files[0]) importFile(t.files[0], V.impMode || "mer"); t.value = ""; return; }
    if (t.hasAttribute("data-u")) { U[t.getAttribute("data-u")] = t.value; saveUI(); render(); return; }
    if (t.hasAttribute("data-ci")) { U.ci[+t.getAttribute("data-ci")] = t.value; saveUI(); render(); return; }
    if (t.hasAttribute("data-mc")) { var c = catById(t.getAttribute("data-c")); if (!c) return; if (t.getAttribute("data-mc") === "col") c.c = t.value; else if (t.value.trim()) c.n = t.value.trim().slice(0, 60); save(); render(); return; }
    if (t.hasAttribute("data-ma")) {
      var ix = IX[t.getAttribute("data-a")]; if (!ix) return;
      if (t.getAttribute("data-ma") === "name") { if (t.value.trim()) ix.a.n = t.value.trim().slice(0, 60); }
      else { var to = catById(t.value); if (to && to !== ix.c) { ix.c.a.splice(ix.ai, 1); to.a.push(ix.a); toast(ix.a.n + L(" verschoben nach ", " moved to ") + to.n + "."); } }
      reindex(); save(); render();
    }
  }
  function onKey(e) {
    var t = e.target;
    if (e.key === "Enter" && t.id === "ov-newact") { e.preventDefault(); var a = addAct(t.getAttribute("data-c"), t.value); if (a) { F.a = a.i; V.addAct = null; render(); toast(L("Tätigkeit angelegt und ausgewählt.", "Activity created and selected.")); } return; }
    if (e.key === "Escape" && t.id === "ov-newact") { V.addAct = null; render(); return; }
    if (e.key === "Enter" && t.hasAttribute && t.hasAttribute("data-newin")) { e.preventDefault(); var c = t.getAttribute("data-newin"); if (addAct(c, t.value)) { render(); var ag = V.root.querySelector('[data-newin="' + c + '"]'); if (ag) ag.focus(); } return; }
    if (e.key === "Enter" && t.id === "ov-ncat") { e.preventDefault(); V.root.querySelector('[data-x="addcat"]').click(); }
  }
  function onSubmit(e) { if (e.target.id === "ov-form") { e.preventDefault(); submitForm(); } }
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
  function onVis() { // anderer Tab hat etwas geändert → neu laden
    if (document.hidden || !V) return; var raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw && raw !== JSON.stringify(D)) { if (U.tab === "log" && V.root.querySelector("#ov-form")) readForm(); load(); render(); } else renderTimer();
  }

  // ---------- Aussehen (Farbwelt wie WeFX: Stein, Sand, Schwarz, Koralle, Salbei) ----------
  var CSS = [
    "body.ov-theme{--bg:#D7D0C8;--head:#D7D0C8;--edge:#D7D0C8;--card:#C8C6AF;--ink:#0A0908;--soft:rgba(10,9,8,.62);--line:rgba(10,9,8,.16);--accent:#F87666;--sage:#95A78D;--sf:#F3EFEA;color-scheme:light}",
    "body.ov-theme .rate,body.ov-theme .back{color:var(--soft)}",
    ".ov-ver{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:999px;background:var(--ink);font:600 .75rem var(--f-body);color:var(--bg);vertical-align:middle}",
    ".ov-app{margin-top:22px;display:flex;flex-direction:column;gap:14px}#ov-main{display:flex;flex-direction:column;gap:14px;min-width:0}",
    ".ov-top{position:sticky;top:0;z-index:5;display:flex;flex-direction:column;gap:8px;padding:8px 0;background:var(--bg)}",
    ".ov-tabs{display:flex;gap:6px;flex-wrap:wrap}.ov-tabs button{font:600 .95rem var(--f-body);padding:9px 16px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}",
    ".ov-tabs button:hover{background:#BDBBA3}.ov-tabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}",
    ".ov-card{background:var(--sf);border-radius:16px;padding:18px;min-width:0;box-shadow:0 1px 0 rgba(10,9,8,.05)}",
    ".ov-card h3{font:600 1.1rem/1.2 var(--f-display);margin:0}.ov-card h4{font:600 .95rem var(--f-display);margin:18px 0 6px}.ov-card p{margin:0 0 10px}",
    ".ov-h{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin-bottom:12px}.ov-h>small{color:var(--soft);font-size:.8rem}.ov-hctl{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto}",
    ".ov-log{display:grid;grid-template-columns:minmax(300px,420px) minmax(0,1fr);gap:14px;align-items:start}.ov-col{display:flex;flex-direction:column;gap:14px;min-width:0}",
    ".ov-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;align-items:start}",
    "@media (max-width:860px){.ov-log{display:flex;flex-direction:column;align-items:stretch}.ov-col{display:contents}.ov-cform{order:1}.ov-ctiles{order:2}.ov-cents{order:3}.ov-card{padding:14px}}",
    ".ov-app button{font-family:var(--f-body)}",
    ".ov-pri{display:inline-flex;align-items:center;gap:6px;font:600 .92rem var(--f-body);padding:9px 16px;border:0;border-radius:999px;background:var(--accent);color:var(--ink);cursor:pointer}.ov-pri:hover{background:#FA8C7E}",
    ".ov-ghost{display:inline-flex;align-items:center;gap:6px;font:600 .88rem var(--f-body);padding:8px 14px;border:1.5px solid rgba(10,9,8,.25);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ov-ghost:hover{background:rgba(10,9,8,.06)}",
    ".ov-danger{border-color:#C0392B;color:#9E2A1E}.ov-danger:hover{background:rgba(192,57,43,.08)}",
    ".ov-big{padding:12px 24px;font-size:1rem}.ov-sm{padding:5px 10px;font-size:.8rem}",
    ".ov-pri svg,.ov-ghost svg{width:16px;height:16px}",
    ".ov-ico{display:inline-grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ov-ico:hover{background:rgba(10,9,8,.08)}.ov-ico svg{width:20px;height:20px}",
    ".ov-ico.ov-sm{width:28px;height:28px}.ov-ico.ov-sm svg{width:16px;height:16px}.ov-ico:disabled{opacity:.25;cursor:default;background:transparent}",
    ".ov-sw{display:inline-block;flex:none;width:12px;height:12px;border-radius:4px;background:var(--c,#999)}",
    // Tag
    ".ov-dnav{display:flex;align-items:center;gap:4px;margin-bottom:10px}.ov-dlab{position:relative;flex:1;text-align:center;cursor:pointer}.ov-dlab b{font:600 1.05rem var(--f-display)}",
    ".ov-dlab input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}",
    ".ov-daybar{display:flex;height:14px;border-radius:999px;overflow:hidden;background:rgba(10,9,8,.08)}.ov-daybar span{background:var(--c);height:100%}.ov-daybar span+span{border-left:2px solid var(--sf)}",
    ".ov-dsum{font-size:.85rem;color:var(--soft);margin:6px 0 14px!important}.ov-dsum b{color:var(--ink)}.ov-bad{color:#9E2A1E;font-weight:600}",
    // Formular
    ".ov-form{display:flex;flex-direction:column;gap:10px;padding-top:14px;border-top:1px solid var(--line)}",
    ".ov-f{display:flex;flex-direction:column;gap:4px;font:600 .78rem var(--f-body);color:var(--soft);min-width:0}",
    ".ov-app input[type=text],.ov-app input[type=number],.ov-app input[type=time],.ov-app input[type=date],.ov-app select{font:500 1rem var(--f-body);color:var(--ink);background:#fff;border:1.5px solid rgba(10,9,8,.18);border-radius:10px;padding:9px 11px;min-width:0;width:100%;box-sizing:border-box}",
    ".ov-app input:focus,.ov-app select:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}",
    ".ov-f2{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
    ".ov-chips{display:flex;flex-wrap:wrap;gap:6px}.ov-chips button{font:600 .82rem var(--f-body);padding:6px 11px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}.ov-chips button:hover{background:var(--sage)}",
    ".ov-fmsg{min-height:0;margin:0!important;color:#9E2A1E;font-size:.85rem;font-weight:600}.ov-fmsg:empty{display:none}",
    ".ov-btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}",
    // Einträge
    ".ov-ents{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".ov-ent{display:flex;align-items:center;gap:10px;padding:9px 6px 9px 12px;border-radius:12px;background:#fff;border-left:5px solid var(--c)}.ov-ent.sel{outline:2px solid var(--accent)}",
    ".ov-ent .ov-sw{display:none}.ov-et{display:flex;flex-direction:column;min-width:0;flex:1}.ov-et b{font-weight:600;line-height:1.3}.ov-et small{color:var(--soft);font-size:.8rem;line-height:1.35;overflow-wrap:anywhere}",
    ".ov-em{font:600 .95rem var(--f-body);white-space:nowrap}.ov-eb{display:flex;gap:0;flex:none}",
    ".ov-demo{font-style:normal;font:600 .66rem var(--f-body);padding:1px 6px;border-radius:999px;background:var(--card);color:var(--soft);vertical-align:middle}",
    ".ov-empty{color:var(--soft);padding:10px 0}.ov-note{color:var(--soft);font-size:.82rem;line-height:1.5;margin-top:10px!important}",
    // Kacheln
    ".ov-tg{margin-bottom:14px}.ov-tgh{display:flex;align-items:center;gap:8px;margin-bottom:6px}.ov-tgh .ov-sw{width:14px;height:14px}.ov-tgh b{font:600 .98rem var(--f-display)}.ov-tgh small{color:var(--soft);font-size:.8rem}.ov-tgh .ov-ico{margin-left:auto}",
    ".ov-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}",
    ".ov-tile{display:flex;align-items:stretch;border-radius:12px;background:color-mix(in srgb,var(--c) 14%,#fff);border:1.5px solid color-mix(in srgb,var(--c) 35%,transparent);overflow:hidden}",
    ".ov-tile.sel{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.ov-tile.run{background:color-mix(in srgb,var(--c) 32%,#fff)}",
    ".ov-tb{flex:1;min-width:0;text-align:left;font:600 .88rem/1.25 var(--f-body);padding:9px 6px 9px 11px;border:0;background:transparent;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;justify-content:center}",
    ".ov-tb small{font-weight:500;color:var(--soft);font-size:.75rem}.ov-tb:hover{background:color-mix(in srgb,var(--c) 12%,transparent)}",
    ".ov-tp{flex:none;width:36px;border:0;border-left:1.5px solid color-mix(in srgb,var(--c) 30%,transparent);background:transparent;color:color-mix(in srgb,var(--c) 70%,#000);cursor:pointer;display:grid;place-items:center}.ov-tp svg{width:16px;height:16px}.ov-tp:hover{background:var(--c);color:#fff}",
    ".ov-tnew{padding:4px}.ov-tnew input{border:0!important;background:transparent!important;padding:5px 6px!important;font-size:.88rem!important}",
    // Stoppuhr
    ".ov-timer{display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;padding:10px 14px;border-radius:14px;background:var(--ink);color:var(--bg)}.ov-timer .ov-ghost{color:var(--bg);border-color:rgba(215,208,200,.4)}",
    ".ov-pulse{width:12px;height:12px;border-radius:999px;background:var(--c);box-shadow:0 0 0 0 var(--c);animation:ovPulse 1.6s infinite}@keyframes ovPulse{70%{box-shadow:0 0 0 10px transparent}100%{box-shadow:0 0 0 0 transparent}}",
    ".ov-tmn{display:flex;flex-direction:column;line-height:1.25}.ov-tmn small{color:rgba(215,208,200,.7);font-size:.78rem}.ov-tmt{font:600 1.5rem var(--f-display);font-variant-numeric:tabular-nums;margin-left:auto}",
    "@media (prefers-reduced-motion:reduce){.ov-pulse{animation:none}}",
    ".ov-warn{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 16px;border-radius:14px;background:#F8D9B0;font-size:.9rem}.ov-warn span{flex:1;min-width:220px}",
    // Übersicht
    ".ov-ctl{display:flex;flex-direction:column;gap:12px}.ov-ctlrow{display:flex;flex-wrap:wrap;gap:12px 24px}.ov-ctlrow>div{display:flex;flex-direction:column;gap:5px}",
    ".ov-fl{font:600 .75rem var(--f-body);color:var(--soft);text-transform:uppercase;letter-spacing:.04em}",
    ".ov-rng{display:flex;flex-wrap:wrap;gap:6px}.ov-rng button,.ov-seg button{font:600 .82rem var(--f-body);padding:6px 12px;border:0;border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}",
    ".ov-rng button:hover,.ov-seg button:hover{background:#BDBBA3}.ov-rng button[aria-pressed=true],.ov-seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}",
    ".ov-seg{display:inline-flex;flex-wrap:wrap;gap:3px;padding:3px;border-radius:999px;background:var(--card)}.ov-seg button{background:transparent;padding:5px 11px}",
    ".ov-cust{max-width:420px}",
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
    ".ov-tip{position:fixed;z-index:50;pointer-events:none;min-width:190px;max-width:300px;padding:10px 12px;border-radius:12px;background:var(--ink);color:var(--bg);font-size:.82rem;line-height:1.35;box-shadow:0 8px 24px rgba(10,9,8,.25)}",
    ".ov-tip>b{display:block;margin-bottom:6px;font-weight:600}.ov-tsub{display:block;font-style:normal;margin:-4px 0 6px;color:rgba(215,208,200,.65);font-size:.75rem}",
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
    // Vergleich
    ".ov-slots{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ov-slot{display:inline-flex;align-items:center;gap:6px;padding:4px 4px 4px 10px;border-radius:999px;background:color-mix(in srgb,var(--c) 14%,#fff);border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent)}",
    ".ov-slot select{width:auto!important;border:0!important;background:transparent!important;padding:4px!important;font-weight:600!important}",
    ".ov-pers{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:start}.ov-vs{font:600 1.1rem var(--f-display);color:var(--soft);padding-top:26px}",
    ".ov-pbox{display:flex;flex-direction:column;gap:6px;min-width:0}.ov-pbox small{color:var(--soft);font-size:.78rem}",
    "@media (max-width:640px){.ov-pers{grid-template-columns:1fr}.ov-vs{padding:0}.ov-hbr,.ov-dvr,.ov-dvh{grid-template-columns:minmax(80px,32%) 1fr 118px}}",
    // Kategorien
    ".ov-mgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}",
    ".ov-mc{border-radius:14px;background:#fff;border-top:6px solid var(--c);padding:12px}",
    ".ov-mch{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:4px 8px;align-items:center;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--line)}.ov-mch small{grid-column:2;grid-row:2;color:var(--soft);font-size:.75rem}.ov-mch .ov-eb{grid-column:3;grid-row:1}",
    ".ov-mch input[type=color]{width:38px;height:38px;padding:2px;border:1.5px solid rgba(10,9,8,.18);border-radius:10px;background:#fff;cursor:pointer;flex:none}",
    ".ov-mn{font-weight:600!important}",
    ".ov-mal{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".ov-mal li{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:4px 8px;align-items:center}.ov-mal li input[type=text]{padding:6px 9px;font-size:.92rem}",
    ".ov-mal li small{color:var(--soft);font-size:.72rem;grid-column:2;grid-row:2}.ov-mal li select{grid-column:2;grid-row:3;padding:5px 8px;font-size:.82rem}.ov-mal li .ov-eb{grid-column:3;grid-row:1/span 2}",
    ".ov-mal li+li{padding-top:8px;border-top:1px solid var(--line)}.ov-mal li.ov-madd{border-top:0}",
    ".ov-mal li.ov-madd{grid-template-columns:minmax(0,1fr) auto}.ov-madd input{padding:6px 9px!important;font-size:.9rem!important}",
    ".ov-newcat{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;max-width:560px}.ov-newcat input{flex:1;min-width:200px}",
    ".ov-bk{font-size:.9rem}",
    // Hinweis unten
    ".ov-toast[hidden],.ov-tip[hidden]{display:none!important}.ov-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:14px;max-width:min(92vw,560px);padding:11px 16px;border-radius:14px;background:var(--ink);color:var(--bg);font-size:.9rem;box-shadow:0 10px 30px rgba(10,9,8,.3)}",
    ".ov-toast button{flex:none;font:600 .85rem var(--f-body);padding:6px 12px;border:0;border-radius:999px;background:var(--accent);color:var(--ink);cursor:pointer}"
  ].join("\n");
  function injectCSS() { var o = document.getElementById("ov-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "ov-css"; s.textContent = CSS; document.head.appendChild(s); }

  // ---------- Ein- und Aushängen ----------
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    load();
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) {}
    U = Object.assign({ tab: "log", rng: "30", rf: "", rt: "", by: "cat", step: "auto", val: "sum", base: "all", off: {}, mode: "stack", sort: ["tot", -1],
      ck: "items", ci: [], crng: "90", crf: "", crt: "", cstep: "auto", cval: "avg", cmode: "line", pa: "month", paf: "", pat: "", pb: "lmonth", pbf: "", pbt: "", pby: "cat" }, saved);
    if (!U.off || typeof U.off !== "object") U.off = {}; if (!Array.isArray(U.sort)) U.sort = ["tot", -1]; if (!Array.isArray(U.ci)) U.ci = [];
    U.day = today(); clearForm();
    injectCSS(); document.body.classList.add("ov-theme");
    el.innerHTML = html();
    V = { root: el, addAct: null, persist: null, impMode: "mer" };
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onChange); el.addEventListener("keydown", onKey); el.addEventListener("submit", onSubmit);
    el.addEventListener("pointermove", onMove); el.addEventListener("pointerdown", onMove); el.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize); document.addEventListener("visibilitychange", onVis);
    tickT = setInterval(tick, 1000);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).then(function (p) { if (V) V.persist = !!p; }).catch(function () {}); } catch (e) {}
    render();
  }
  function unmount() {
    clearInterval(tickT); tickT = 0; clearTimeout(toastT);
    document.body.classList.remove("ov-theme");
    if (!V) return;
    var el = V.root;
    el.removeEventListener("click", onClick); el.removeEventListener("input", onInput); el.removeEventListener("change", onChange); el.removeEventListener("keydown", onKey); el.removeEventListener("submit", onSubmit);
    el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerdown", onMove); el.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis);
    V = null;
  }
  window.OvrView = { mount: mount, unmount: unmount, _debug: function () { return { D: D, U: U, F: F }; } };
})();
