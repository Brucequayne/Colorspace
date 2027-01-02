// ===== handyseite.js · Handy als Lenkrad: die Seite auf dem Handy (seit Euro Flight Simulator v0.74) =====
// Gehört zu eurofly/handy.html, läuft allein auf dem Handy (ohne three.js) und spricht über netz.js mit dem Spiel (handy.js). Adresse: handy.html?<Stand>#<CODE>[-en]
// Lage: Aus deviceorientation wird die Richtung „oben“ im Handy gerechnet. Rollen (drehen wie ein Lenkrad) und Nicken (oben zu dir ziehen) kommen nur aus der Schwerkraft und wandern nicht weg.
// Seitenruder = Handy nach links oder rechts schwenken; das misst der Kreisel, der langsam driftet: Die Mitte zieht deshalb mit, und die ersten Grad zählen nicht.
// Steht das Handy hochkant (Drehsperre), wird die Oberfläche selbst quer gelegt; „oben“ ist dann die rechte Handykante.
const Q = new URL(import.meta.url).search, { NetSession, cleanCode } = await import("./netz.js" + Q);
const TX = {
  titel: ["Handy-Lenkrad", "Phone yoke"], start: ["Lenkrad starten", "Start yoke"], info: ["Halte das Handy quer, so wie du es beim Fliegen halten willst, und tippe auf Start. Diese Haltung ist dann die Mitte.", "Hold the phone sideways the way you want to hold it while flying, then tap start. That position becomes the centre."],
  code: ["Code aus dem Spiel (Pausenmenü → Handy-Lenkrad)", "Code from the game (pause menu → Phone yoke)"], ok: ["Weiter", "Next"], kein: ["Der Browser gibt den Bewegungssensor nicht frei. Auf dem iPhone: Seite neu laden und „Erlauben“ wählen. Hebel und Knöpfe gehen trotzdem.", "The browser doesn't allow the motion sensor. On iPhone: reload the page and choose “Allow”. Levers and buttons still work."],
  s0: ["Verbindet …", "Connecting …"], s1: ["Verbunden", "Connected"], s2: ["Sucht das Spiel …", "Looking for the game …"], s3: ["Kein Weg zum PC. Beide ins gleiche WLAN?", "No route to the PC. Both on the same Wi-Fi?"], s4: ["Ein anderes Handy lenkt", "Another phone is in control"], s5: ["Kein Flug aktiv", "No flight running"], s6: ["Kein Internet", "No internet"], s7: ["Hebel gesperrt (Menü)", "Levers locked (menu)"],
  kam: ["Kamera", "Camera"], zeit: ["Tageszeit", "Time of day"], wet: ["Wetter", "Weather"], emp: ["Empfindlichkeit", "Sensitivity"], mit: ["Mitte setzen", "Set centre"], ap: ["Autopilot an · ausschalten", "Autopilot on · turn off"], schub: ["Schub", "Thrust"], kl: ["Klappen", "Flaps"], sb: ["Störkl.", "Spd brk"],
  empT: ["Voller Ausschlag bei {r}° Drehen und {p}° Kippen", "Full deflection at {r}° turn and {p}° tilt"], um: ["Hoch und runter tauschen", "Swap up and down"], rnd: ["🎲 Zufall", "🎲 Random"], w: [["Klar", "Heiter", "Wolkig", "Stark bewölkt", "Bedeckt"], ["Clear", "Mostly sunny", "Partly cloudy", "Mostly cloudy", "Overcast"]], z: [["Sonnenaufgang", "Mittag", "Nachmittag", "Sonnenuntergang", "Nacht"], ["Sunrise", "Noon", "Afternoon", "Sunset", "Night"]], ias: ["km/h", "km/h"], alt: ["Höhe m", "Alt m"], hdg: ["Kurs", "Hdg"]
};
const ZEITEN = [6.25, 12, 15.5, 17.5, 23], REV = 0.2, RASTE = 0.94, KL = ["0", "1", "2", "3", "FULL"], DEG = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const H = decodeURIComponent(location.hash.slice(1)).split("-"); let code = cleanCode(H[0]), en = H[1] === "en" ? 1 : 0; const t = (k) => TX[k][en];
const lies = (k, v) => { try { const x = localStorage.getItem("efhandy_" + k); return x == null ? v : JSON.parse(x); } catch (e) { return v; } }, merk = (k, v) => { try { localStorage.setItem("efhandy_" + k, JSON.stringify(v)); } catch (e) {} };
const E = { s: clamp(+lies("emp", 5) || 5, 1, 10), um: !!lies("um", false) }, weite = () => { const r = 60 * Math.pow(0.84, E.s - 1); return { r: r, p: r * 0.62, y: r * 0.95 }; };
const app = document.getElementById("app"), $ = (s) => app.querySelector(s); let dreh = false, Z = null, zT = 0, auf = "";

// ---------- Oberfläche ----------
const IC = { kam: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>', zeit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>', wet: '<circle cx="8" cy="8" r="3.2"/><path d="M8 1.8v1.4M1.8 8h1.4M3.6 3.6l1 1M12.4 3.6l-1 1"/><path d="M9.5 19.5h8a3.7 3.7 0 0 0 .4-7.4 5.2 5.2 0 0 0-9.9 1.3 3.1 3.1 0 0 0 1.5 6.1z"/>', emp: '<path d="M5 4v8M5 16v4M12 4v3M12 11v9M19 4v10M19 18v2"/><circle cx="5" cy="14" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="19" cy="16" r="2"/>' }, ic = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + "</svg>";
const heb = (id, n, marken) => '<div class="heb ' + id + '" data-h="' + id + '" role="slider" aria-label="' + n + '"><b>' + n + '</b><div class="bahn">' + marken.map((m) => '<i style="bottom:' + m[0] * 100 + '%">' + m[1] + "</i>").join("") + '<span class="griff"></span></div><em></em></div>';
const SBX = (v) => (v < 0 ? 0.8 : v === 0 ? 1 : 0.62 * (1 - v)), SBV = (x) => (x > 0.9 ? 0 : x > 0.71 ? -1 : clamp(Math.round((1 - x / 0.62) * 4) / 4, 0.25, 1));
function bauen() {
  document.documentElement.lang = en ? "en" : "de"; app.innerHTML = '<header><div id="st"><i></i><span></span></div><button data-k="kam">' + ic("kam") + t("kam") + '</button><button data-k="zeit" aria-expanded="false">' + ic("zeit") + '<span id="uhr">–:–</span></button><button data-k="wet" aria-expanded="false">' + ic("wet") + '<span id="wname">' + t("wet") + '</span></button><button data-k="emp" aria-expanded="false" aria-label="' + t("emp") + '">' + ic("emp") + '<span id="empz"></span></button></header>' +
    '<main><div class="seite">' + heb("fl", t("kl"), KL.map((n, i) => [1 - i / 4, n === "FULL" ? "F" : n])) + heb("sb", t("sb"), [[1, "RET"], [0.8, "ARM"], [0.31, "½"], [0, "FULL"]]) + '</div><div id="mitte"><div id="lage"><svg viewBox="-100 -100 200 200" aria-hidden="true"><defs><clipPath id="k"><circle r="84"/></clipPath></defs><g clip-path="url(#k)"><g id="hor"><rect x="-200" y="-400" width="400" height="400" fill="#3A7FA0"/><rect x="-200" y="0" width="400" height="400" fill="#6B5040"/><path d="M-200 0H200" stroke="#fff" stroke-width="2"/><path d="M-16 -21H16M-26 -42H26M-16 21H16M-26 42H26" stroke="#fff" stroke-width="1.5" opacity=".7"/></g></g><circle r="84" fill="none" stroke="rgba(205,228,239,.35)" stroke-width="2"/><path d="M-50 0h28l8 8M50 0h-28l-8 8" fill="none" stroke="#F2B391" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path id="rud" d="M0 91v0" stroke="#F2B391" stroke-width="6" stroke-linecap="round"/><circle id="pkt" r="9" fill="#fff" stroke="#102732" stroke-width="3"/></svg></div><div id="werte"><div><span id="ias">–</span><small>' + t("ias") + '</small></div><div><span id="alt">–</span><small>' + t("alt") + '</small></div><div><span id="hdg">–</span><small>' + t("hdg") + '</small></div></div><div id="tasten"><button data-k="mit">' + t("mit") + '</button><button data-k="ap" id="ap" hidden>' + t("ap") + '</button></div></div><div class="seite">' + heb("thr", t("schub"), [[1, "MAX"], [REV + 0.8 * RASTE, "–"], [REV + 0.4, "50"], [REV, "IDLE"], [0, "REV"]]) + '</div><div class="auf" id="auf" hidden></div></main><div id="start"></div>';
  app.querySelectorAll(".heb").forEach((b) => hebelAn(b)); startseite(); empfZeig(); hebelZeig(); zustand();
}
function startseite() { const S = $("#start"); if (los) { S.hidden = true; return; } S.hidden = false; S.innerHTML = "<h1>EuroFly · " + t("titel") + "</h1>" + (code.length === 6 ? "<p>" + t("info") + '</p><button class="gross" data-k="los">' + t("start") + "</button>" : "<p>" + t("code") + '</p><form id="feld"><input maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false"><button>' + t("ok") + "</button></form>"); const f = $("#feld"); if (f) f.addEventListener("submit", (e) => { e.preventDefault(); const c = cleanCode(f.querySelector("input").value); if (c.length === 6) { code = c; history.replaceState(null, "", "#" + c + (en ? "-en" : "")); startseite(); verbinden(); } }); }
function lageBild() { const v = window.visualViewport, w = innerWidth, h = innerHeight; dreh = h > w * 1.05 && !/INPUT/.test((document.activeElement || {}).tagName || ""); app.classList.toggle("dreh", dreh); void v; }
addEventListener("resize", lageBild); lageBild();
app.addEventListener("click", (e) => {
  const b = e.target.closest("[data-k]"); if (!b) { if (auf && !e.target.closest("#auf")) fenster(""); return; } const k = b.getAttribute("data-k"), v = b.getAttribute("data-v");
  if (k === "los") starten(); else if (k === "kam") { senden({ t: "cam" }); puls(8); } else if (k === "mit") { mitte(); puls(12); } else if (k === "ap") senden({ t: "ap" }); else if (k === "zset") { senden({ t: "zeit", v: +v }); if (Z) Z.z = +v; zT = performance.now() + 500; fensterZeig(); } else if (k === "wset") { senden({ t: "wet", v: v === "rnd" ? v : +v }); } else fenster(auf === k ? "" : k);
});
const puls = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} };
const uhr = (h) => { const m = Math.round(h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
function fenster(k) {
  auf = k; app.querySelectorAll("header [aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", String(b.getAttribute("data-k") === k))); const A = $("#auf"); A.hidden = !k; if (!k) return; const reg = '<div class="reg" role="slider"><u></u><b></b></div>';
  A.innerHTML = k === "emp" ? "<h2>" + t("emp") + "<em></em></h2>" + reg + "<p></p>" + '<label class="um"><input type="checkbox"' + (E.um ? " checked" : "") + "> " + t("um") + "</label>" : k === "zeit" ? "<h2>" + t("zeit") + "<em></em></h2>" + reg + '<div class="chips">' + ZEITEN.map((z, i) => '<button data-k="zset" data-v="' + z + '">' + t("z")[i] + "</button>").join("") + "</div>" : "<h2>" + t("wet") + '<em></em></h2><div class="chips">' + t("w").map((n, i) => '<button data-k="wset" data-v="' + i + '">' + n + "</button>").join("") + '<button data-k="wset" data-v="rnd">' + t("rnd") + "</button></div>";
  const c = A.querySelector("input"); if (c) c.addEventListener("change", () => { E.um = c.checked; merk("um", E.um); }); const R = A.querySelector(".reg"); if (R) { const s = (e) => { const r = R.getBoundingClientRect(), x = clamp(dreh ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width, 0, 1); if (k === "emp") { E.s = Math.round((1 + x * 9) * 2) / 2; merk("emp", E.s); empfZeig(); } else { const z = Math.round(x * 96) / 4; if (Z && Z.z !== z) { Z.z = z; senden({ t: "zeit", v: z }); } zT = performance.now() + 700; } fensterZeig(); }; R.addEventListener("pointerdown", (e) => { R.setPointerCapture(e.pointerId); s(e); }); R.addEventListener("pointermove", (e) => { if (R.hasPointerCapture(e.pointerId)) s(e); }); } fensterZeig();
}
function fensterZeig() {
  if (!auf) return; const A = $("#auf"), em = A.querySelector("h2 em"), stell = (x) => { A.querySelector(".reg u").style.width = A.querySelector(".reg b").style.left = x * 100 + "%"; };
  if (auf === "emp") { const w = weite(); stell((E.s - 1) / 9); em.textContent = E.s.toLocaleString(en ? "en" : "de"); A.querySelector("p").textContent = t("empT").replace("{r}", Math.round(w.r)).replace("{p}", Math.round(w.p)); } else if (auf === "zeit") { const z = Z ? Z.z : 12; stell(z / 24); em.textContent = uhr(z); } else { em.textContent = Z && Z.wn || ""; A.querySelectorAll("[data-v]").forEach((b) => b.setAttribute("aria-pressed", String(!!Z && String(Z.we) === b.getAttribute("data-v")))); }
}
function empfZeig() { $("#empz").textContent = E.s.toLocaleString(en ? "en" : "de"); }

// ---------- Hebel ----------
/* Stellung: thr −1 … 1, fl 0–4, sb −1 = ARM, 0–1. Ziehen ist relativ: Der Daumen darf irgendwo auf dem Feld ansetzen. Kurzes Tippen springt bei Klappen und Störklappen auf die Stelle */
const S = { thr: 0, fl: 0, sb: 0 }, ziehT = { thr: 0, fl: 0, sb: 0 }; let sT = 0, offen = false;
const XV = { thr: (v) => (v >= 0 ? REV + (1 - REV) * v : REV * (1 + v)), fl: (v) => 1 - v / 4, sb: SBX };
function hebelZeig() {
  for (const k in S) { const b = $(".heb." + k); b.querySelector(".griff").style.bottom = XV[k](S[k]) * 100 + "%"; const v = S[k]; b.querySelector("em").textContent = k === "fl" ? KL[v] : k === "sb" ? (v < 0 ? "ARM" : v ? Math.round(v * 100) + " %" : "RET") : v < -0.004 ? "REV " + Math.round(-v * 100) : Math.round(v * 100) + " %"; } $(".heb.sb").classList.toggle("arm", S.sb < 0);
}
function setzeHebel(k, v, sofort) { if (S[k] === v) return; const a = S[k]; S[k] = v; if (k !== "thr" || (v === 0) !== (a === 0) || v === RASTE) puls(7); hebelZeig(); const n = performance.now(); ziehT[k] = n + 500; if (k !== "thr" || sofort || n - sT > 30) { sT = n; senden({ t: k, v: v }); offen = false; } else offen = true; }
function hebelAn(b) {
  const k = b.getAttribute("data-h"), B = b.querySelector(".bahn"); let D = null; const hoch = (e) => (dreh ? e.clientX : -e.clientY), lang = () => { const r = B.getBoundingClientRect(); return dreh ? r.width : r.height; }, ort = (e) => { const r = B.getBoundingClientRect(); return clamp(dreh ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height, 0, 1); };
  const wert = (x) => { if (k === "fl") return Math.round((1 - x) * 4); if (k === "sb") return SBV(x); let v = x >= REV ? (x - REV) / (1 - REV) : x / REV - 1; if (D.v0 > 0.001) v = Math.max(0, v); else if (D.v0 < -0.001) v = Math.min(0, v); if (Math.abs(v - RASTE) < 0.018) v = RASTE; if (Math.abs(v) < 0.03) v = 0; return Math.round(clamp(v, -1, 1) * 200) / 200; };
  b.addEventListener("pointerdown", (e) => { if (D || gesperrt()) return; b.setPointerCapture(e.pointerId); D = { id: e.pointerId, h: hoch(e), x: XV[k](S[k]), v0: S[k], t: performance.now(), weg: 0 }; b.classList.add("zieh"); if (auf) fenster(""); });
  b.addEventListener("pointermove", (e) => { if (!D || e.pointerId !== D.id) return; const d = hoch(e) - D.h; D.weg = Math.max(D.weg, Math.abs(d)); if (D.weg < 4) return; const x = D.x + d / lang(); if (x > 1) { D.h += (x - 1) * lang(); } else if (x < 0) D.h += x * lang(); setzeHebel(k, wert(clamp(x, 0, 1))); });
  const ende = (e) => { if (!D || e.pointerId !== D.id) return; if (e.type === "pointerup" && D.weg < 6 && performance.now() - D.t < 350 && k !== "thr") setzeHebel(k, wert(ort(e))); if (k === "thr" && offen) { offen = false; senden({ t: "thr", v: S.thr }); } D = null; b.classList.remove("zieh"); }; b.addEventListener("pointerup", ende); b.addEventListener("pointercancel", ende);
}
const gesperrt = () => !Z || !Z.an || !!Z.zu;

// ---------- Lage ----------
let lage = null, M0 = null, los = false; const A = { r: 0, p: 0, y: 0 }; let ausg = { r: 0, p: 0, y: 0 }, ori = 0;
/* Winkel des Handys in Grad: rollen (rechte Seite runter = +), nicken (oben zu dir = +), schwenken (nach rechts = +) */
export function winkel(al, be, ga, schirm) {
  const ca = Math.cos(al * DEG), sa = Math.sin(al * DEG), cb = Math.cos(be * DEG), sb = Math.sin(be * DEG), cg = Math.cos(ga * DEG), sg = Math.sin(ga * DEG), ct = Math.cos(schirm * DEG), st = Math.sin(schirm * DEG), ux = -cb * sg, uy = sb, uz = cb * cg;
  /* k = 1: aufrecht gehalten, es zählt die Drehung um die Bildschirmachse (Lenkrad). k = 0: fast flach, es zählt die Neigung zur Seite. Dazwischen weich */
  const X = ux * ct - uy * st, Y = ux * st + uy * ct, q = Math.hypot(X, Y), k0 = clamp((q - 0.25) / 0.35, 0, 1), k = k0 * k0 * (3 - 2 * k0), a = Math.asin(clamp(-X, -1, 1)), b = Math.atan2(-X, Y);
  const fx = st * (1 - k), fy = ct * (1 - k), fz = -1, ost = (ca * cg - sa * sb * sg) * fx - cb * sa * fy + (cg * sa * sb + ca * sg) * fz, nord = (cg * sa + ca * sb * sg) * fx + ca * cb * fy + (sa * sg - ca * cg * sb) * fz;
  return { r: (a + (b - a) * k) / DEG, p: -Math.atan2(uz, Y + ((Y < 0 ? -q : q) - Y) * k) / DEG, y: Math.atan2(ost, nord) / DEG, o: Y };
}
const rund = (d) => ((d + 540) % 360 + 360) % 360 - 180;
function schirmwinkel() { const s = screen.orientation && screen.orientation.angle != null ? screen.orientation.angle : window.orientation || 0; return s + (dreh ? 90 : 0) + kopf; }
function sensor(e) { if (e.beta == null || e.gamma == null) return; ori = performance.now(); roh = [e.alpha || 0, e.beta, e.gamma]; lage = winkel(roh[0], roh[1], roh[2], schirmwinkel()); if (!M0 && los) mitte(); }
let roh = null, kopf = 0;   /* kopf: meldet ein Browser den Bildschirmwinkel andersherum, stünde „oben“ auf dem Kopf; das fällt beim Setzen der Mitte auf */
function mitte() { if (lage && lage.o < -0.25 && roh) { kopf = 180 - kopf; lage = winkel(roh[0], roh[1], roh[2], schirmwinkel()); } if (lage) M0 = { r: lage.r, p: lage.p, y: lage.y }; }
addEventListener("orientationchange", () => setTimeout(() => { M0 = null; }, 400));
const kurve = (v) => { const a = Math.min(1, Math.abs(v)); return Math.sign(v) * a * (0.55 + 0.45 * a); }, tot = (v, d) => (Math.abs(v) <= d ? 0 : v - Math.sign(v) * d);
function rechnen(dt) {
  const w = weite(); let r = 0, p = 0, y = 0;
  if (lage && M0 && performance.now() - ori < 1000) { const dr = lage.r - M0.r, dp = rund(lage.p - M0.p), dy = rund(lage.y - M0.y); M0.y += dy * Math.min(1, dt / 25); r = kurve(tot(dr, 1.2) / w.r); p = kurve(tot(dp, 1.2) / w.p) * (E.um ? -1 : 1); y = kurve(tot(dy, 7 + 0.5 * Math.abs(dr)) / w.y); }
  const k = Math.min(1, dt / 0.035); A.r += (r - A.r) * k; A.p += (p - A.p) * k; A.y += (y - A.y) * k; ausg = { r: Math.round(A.r * 1e3) / 1e3, p: Math.round(A.p * 1e3) / 1e3, y: Math.round(A.y * 1e3) / 1e3 };
}
let n = 0, vor = performance.now();
setInterval(() => { const j = performance.now(), dt = Math.min(0.1, (j - vor) / 1000); vor = j; rechnen(dt); if (los && lage && da && document.visibilityState === "visible") net.send({ t: "a", n: ++n, r: ausg.r, p: ausg.p, y: ausg.y }, true); if (offen && j - sT > 30) { offen = false; sT = j; senden({ t: "thr", v: S.thr }); } }, 20);
(function bild() { requestAnimationFrame(bild); const P = $("#pkt"); if (!P) return; P.setAttribute("cx", (ausg.r * 70).toFixed(1)); P.setAttribute("cy", (ausg.p * 70).toFixed(1)); $("#rud").setAttribute("d", "M0 91h" + (ausg.y * 60).toFixed(1)); })();
async function starten() {
  let ok = true; try { const D = window.DeviceOrientationEvent; if (D && D.requestPermission) ok = (await D.requestPermission()) === "granted"; } catch (e) { ok = false; }
  addEventListener("deviceorientation", sensor); los = true; M0 = null; $("#start").hidden = true; vollbild(); wach(); if (st === "s4" || st === "s6") verbinden(); setTimeout(() => { if (!lage) { ok = false; fehlt = true; zustand(); } }, 1600); if (!ok) { fehlt = true; zustand(); }
}
let fehlt = false, wl = null;
async function vollbild() { try { const d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) await d.requestFullscreen({ navigationUI: "hide" }); if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape"); } catch (e) {} }
async function wach() { try { if (navigator.wakeLock && !wl) { wl = await navigator.wakeLock.request("screen"); wl.addEventListener("release", () => { wl = null; }); } } catch (e) {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && los) { wach(); verbinden(); } });

// ---------- Verbindung ----------
let net = null, da = false, st = "s0", lauf = 0, wT = 0, letzt = 0;
const senden = (m) => { if (net && da) net.send(m); };
function zustand() { const q = $("#st"); if (!q) return; const k = fehlt && !lage && da ? "kein" : st === "s1" && Z && !Z.an ? "s5" : st === "s1" && Z && Z.zu ? "s7" : st; q.className = k === "s1" ? "ok" : /s[346]|kein/.test(k) ? "no" : ""; q.querySelector("span").textContent = k === "s1" && Z && Z.nm ? Z.nm : t(k); app.classList.toggle("zu", gesperrt()); }
function nochmal(ms) { clearTimeout(wT); wT = setTimeout(verbinden, ms); }
async function verbinden() {
  if (code.length !== 6 || da || net === "x") return; const l = ++lauf; if (net) { net.close(); net = null; } if (st !== "s2" && st !== "s3") st = "s0"; zustand(); clearTimeout(wT);
  try { const s = await NetSession.join(code, "Handy"); if (l !== lauf) { s.close(); return; } net = s; s.on("peer", (id, an) => { if (l !== lauf) return; da = an; if (an) { st = "s1"; letzt = performance.now(); } else { Z = null; if (st !== "s4") { st = "s2"; nochmal(700); } } zustand(); }).on("status", (k) => { if (l !== lauf) return; if (k === "noHost") { st = "s2"; nochmal(1500); } else if (k === "blockiert") { st = "s3"; nochmal(4000); } zustand(); }).on("msg", rein); }
  catch (e) { if (l === lauf) { st = "s6"; zustand(); nochmal(4000); } }
}
function rein(von, m) {
  letzt = performance.now(); if (m.t === "weg") { st = "s4"; da = false; Z = null; lauf++; net.close(); net = null; zustand(); return; } if (m.t !== "s") return; const sp = m.l === "en" ? 1 : 0; if (sp !== en) { en = sp; bauen(); } const j = performance.now(); if (Z && j < zT) m.z = Z.z; Z = m; zustand(); if (!m.an) return;
  [["thr", m.th], ["fl", m.fi], ["sb", m.sb]].forEach((q) => { if (j > ziehT[q[0]] && !$(".heb." + q[0]).classList.contains("zieh")) S[q[0]] = q[1]; }); hebelZeig();
  $("#uhr").textContent = uhr(m.z); $("#wname").textContent = m.wn || t("wet"); $("#ias").textContent = m.ias; $("#alt").textContent = m.alt; $("#hdg").textContent = String(m.hdg).padStart(3, "0") + "°"; $("#ap").hidden = !m.ap; $("#hor").setAttribute("transform", "rotate(" + (-m.bk / DEG).toFixed(1) + ") translate(0 " + clamp(m.pt / DEG * 2.1, -80, 80).toFixed(1) + ")"); if (auf && auf !== "emp") fensterZeig();
}
/* Spiel neu geladen oder Leitung tot: nach 6 s ohne Nachricht neu verbinden */
setInterval(() => { if (da && performance.now() - letzt > 20000 && document.visibilityState === "visible") { da = false; verbinden(); } }, 2000);
bauen(); verbinden(); window.EFHANDY = { winkel: winkel, A: A, S: S, get Z() { return Z; }, get st() { return st; }, mitte: mitte };
