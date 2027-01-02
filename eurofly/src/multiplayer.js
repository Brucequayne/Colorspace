// ===== multiplayer.js · Zusammen spielen: Lobby, Besuch im Hangar, zwei Flugzeuge in einer Welt, gemeinsame Auftragsliste (seit v0.52) =====
// MP ist genau einmal da und überlebt den Wechsel zwischen Flügen (jeder Umbau baut Flight und KarriereFlug neu auf: anKF / abKF).
// Jeder rechnet sein eigenes Flugzeug und seine eigene Karriere. Übertragen wird nur, was die anderen sehen müssen. Keine Zusammenstöße zwischen Spielern.
// Host = Rechner, der die Lobby erstellt: Von ihm kommen Uhrzeit, Wetter, Wind und die Auftragsliste. Seit v0.56 bleibt jeder beim Beitreten, wo er ist (eigener Hangar oder letzter Ort); zum anderen geht es mit teleport.js.
// Nachrichten (t): hallo, willkommen, nein, leute, st (Status), z (Zustand, 20×/s über den schnellen Kanal), hl (Tor, Tür, Licht), env, hub (Hangargröße),
//   tp (Teleport-Anfrage, teleport.js), mf, mz (gemeinsames Flugzeug, siehe mitflug.js), bl (Auftragsliste: neu, weg), will / darf (Auftrag annehmen), da (Lebenszeichen 1×/s, auch aus dem Hintergrund).
import * as THREE from "three";
import { t, addTexts, L2, clamp, el, esc, fmt, PR } from "ef/core.js";
import { NetSession, cleanCode, netzTest } from "ef/netz.js";
import { flugzeugAusModell, rumpfGanz, beinStellen, istProp } from "ef/planemesh.js"; import { Blinklichter } from "ef/blinklicht.js";
import { tuerStand, tuerStellen } from "ef/fenster.js";
import { istLuke } from "ef/luken.js";
import { Player, HEIGHT } from "ef/figur.js";
import { HG_LISTE, halleVon, drinnen, schild } from "ef/hangar.js";
import { JetSound, audioCtx, masterOut, jetOf } from "ef/jetsound.js";
import * as K from "ef/karriere.js";
import { LiveryBild, pruefen } from "ef/livery.js";   /* eigene Lackierungen (v0.64) */
import { Teleport, TP_CSS } from "ef/teleport.js";
import { Mitflug, MF_CSS } from "ef/mitflug.js";   /* Pilot und Co-Pilot in einem Flugzeug (v0.53) */

addTexts({
  mpT: L2("Multiplayer", "Multiplayer"), mpInfo: L2("Spiel mit einem Freund in derselben Welt. Jeder führt seine eigene Karriere weiter und bleibt beim Beitreten, wo er gerade ist. Mit einer Anfrage könnt ihr euch zueinander teleportieren.", "Play with a friend in the same world. Each of you continues your own career and stays where they are when joining. With a request you can teleport to each other."),
  mpHost: L2("Lobby erstellen", "Create a lobby"), mpHostT: L2("Du bist Host. Dein Freund kommt mit dem Code dazu. Dein Spiel muss offen und der Tab sichtbar bleiben.", "You are the host. Your friend joins with the code. Your game has to stay open and the tab visible."), mpCode: L2("Einladungscode", "Invite code"), mpCopy: L2("Kopieren", "Copy"), mpCopied: L2("Code kopiert", "Code copied"),
  mpJoin: L2("Lobby beitreten", "Join a lobby"), mpJoinB: L2("Beitreten", "Join"), mpJoinT: L2("Gib den Code ein, den dir dein Freund geschickt hat.", "Enter the code your friend sent you."), mpEnd: L2("Lobby schließen", "Close the lobby"), mpLeave: L2("Lobby verlassen", "Leave the lobby"), mpSicher: L2("Wirklich beenden?", "Really leave?"),
  mpS0: L2("Verbinde …", "Connecting …"), mpS1: L2("Suche die Lobby …", "Looking for the lobby …"), mpS2: L2("Host gefunden, verbinde …", "Host found, connecting …"), mpCancel: L2("Abbrechen", "Cancel"),
  mpOn: L2("Deine Lobby ist erreichbar ({a} von {b} Vermittlern).", "Your lobby is reachable ({a} of {b} matchmaking servers)."), mpOff: L2("Deine Lobby ist gerade nicht erreichbar, verbinde neu …", "Your lobby can't be reached right now, reconnecting …"), mpWart: L2("Noch niemand da. Schick deinem Freund den Code.", "Nobody here yet. Send your friend the code."),
  mpEsig: L2("Kein Vermittlungs-Server ist erreichbar. Prüfe dein Internet und versuch es nochmal.", "No matchmaking server can be reached. Check your internet and try again."), mpErtc: L2("Dein Browser blockiert Online-Verbindungen (WebRTC). In Opera: VPN ausschalten und in den Einstellungen nach „WebRTC“ suchen, dort die empfohlene Einstellung wählen. Oder nimm Chrome oder Edge.", "Your browser blocks online connections (WebRTC). In Opera: switch off the VPN, search for “WebRTC” in the settings and choose the recommended option. Or use Chrome or Edge."),
  mpEcode: L2("Keine Lobby mit diesem Code. Prüfe den Code. Der Host muss die Lobby offen haben.", "No lobby with this code. Check the code. The host must have the lobby open."), mpEblock: L2("Der Host wurde gefunden, aber euer Netz blockiert die direkte Verbindung. Probiere ein anderes Netz.", "The host was found, but your network blocks the direct connection. Try another network."), mpElen: L2("Der Code hat 6 Zeichen.", "The code has 6 characters."),
  mpEver: L2("Ihr habt verschiedene Spielversionen (du {a}, Host {b}). Ladet beide die Seite neu.", "You have different game versions (you {a}, host {b}). Both reload the page."), mpEmap: L2("Ihr habt verschiedene Maps (du „{a}“, Host „{b}“). Ihr braucht beide denselben Stand der Hauptkarte.", "You have different maps (you “{a}”, host “{b}”). You both need the same version of the main map."), mpEvoll: L2("Die Lobby ist voll.", "The lobby is full."),
  mpDa: L2("{n} ist in der Lobby", "{n} has joined the lobby"), mpWeg: L2("{n} hat die Lobby verlassen", "{n} has left the lobby"), mpWillk: L2("Du bist in der Lobby von {f}. Zu {n} kommst du über das Menü (I), Reiter Multiplayer.", "You are in {f}'s lobby. To get to {n}, open the menu (I), tab Multiplayer."), mpAbbr: L2("Die Verbindung zu {n} ist weg. Du spielst allein weiter.", "The connection to {n} is lost. You continue on your own."), mpHeim: L2("Du hast die Lobby verlassen.", "You have left the lobby."),
  mpLeute: L2("In dieser Lobby", "In this lobby"), mpDu: L2("du", "you"), mpHostK: L2("Host", "Host"), mpStFuss: L2("zu Fuß", "on foot"), mpStLap: L2("am Laptop", "at the laptop"), mpStBod: L2("am Boden", "on the ground"), mpStLuft: L2("in der Luft", "in the air"), mpStCo: L2("Co-Pilot", "co-pilot"), mpStAbst: L2("abgestürzt", "crashed"), mpStHint: L2("Tab im Hintergrund", "tab in the background"), mpKeinA: L2("kein Auftrag", "no contract"),
  mpGastT: L2("Du bist in der Lobby von {f}", "You are in {f}'s lobby"),
  mpBel: L2("Im Hangar steht schon das Flugzeug von {n}. Deins steht auf einem Parkplatz.", "{n}'s aircraft is already in the hangar. Yours is on a stand."),
  mpNurHost: L2("Uhrzeit, Wetter und Wind bestimmt der Host.", "The host decides time, weather and wind."), mpVerg: L2("Dieser Auftrag wurde gerade von jemand anderem angenommen.", "Someone else has just taken this contract."), mpPause: L2("Im Multiplayer läuft das Spiel weiter, auch wenn dieses Menü offen ist.", "In multiplayer the game keeps running while this menu is open."), mpUm: L2("Umziehen geht nicht, solange die Lobby offen ist.", "You can't move while the lobby is open."), mpTorB: L2("Im Tor steht das Flugzeug von {n}.", "{n}'s aircraft is in the doorway."),
  mpTest: L2("Verbindungstest", "Connection test"), mpTestL: L2("Test läuft, etwa 20 Sekunden …", "Test running, about 20 seconds …"), mpTestG: L2("Alles gut, du kannst online spielen.", "All good, you can play online."), mpTestN: L2("Von diesem Gerät aus klappt es gerade nicht: {x}", "It doesn't work from this device right now: {x}")
});

const MAX = 2;   /* Spieler je Lobby; die Nachrichten sind schon für mehr gebaut (Host leitet weiter) */
const HZ_Z = 20, WART = 0.12;   /* Zustände je Sekunde; so weit in der Vergangenheit (s) werden die anderen gezeigt */
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, r5 = (v) => Math.round(v * 1e5) / 1e5;
const V = () => new THREE.Vector3();

// ---------- Ein anderer Spieler in der Welt ----------
class Anderer {
  constructor(id, o) { this.id = id; Object.assign(this, { name: "?", firma: "", look: null, st: {} }, o); this.buf = []; this.versatz = null; this.typ = null; this.P = null; this.pl = null; this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.zuletzt = performance.now(); this.da = false; this.fuss = false; this.schild = el("div", "ef-mpn", "<b></b><small></small>"); this.schild.hidden = true; }
  /* Zustand empfangen. Uhren gehen verschieden: kleinster Abstand Empfang − Absenden = Versatz */
  rein(m) { const now = performance.now() / 1000, d = now - m.T; this.zuletzt = now * 1000; if (this.versatz == null || d < this.versatz || Math.abs(d - this.versatz) > 2) this.versatz = d; else this.versatz += (d - this.versatz) * 0.002; const L = this.buf[this.buf.length - 1]; if (L && m.T <= L.T) { if (L.T - m.T < 5) return; this.buf.length = 0; } this.buf.push(m); if (this.buf.length > 40) this.buf.shift(); }
  // Flugzeug aufbauen (gleicher Aufbau wie in flight.js, aber ohne Physik, Schaden und Rauch)
  bauen(typ, W, E) {
    this.abbauen(); this.typ = typ; if (!typ) return; let T; try { T = K.typ(typ); } catch (e) { return; } const d = this.d = Object.assign({}, T.d, { mdl: rumpfGanz(JSON.parse(JSON.stringify(T.d.mdl))) }), P = this.P = flugzeugAusModell(d, E.renderer); this.lack = new LiveryBild(P); this.lack.setze(this.liv || null); this.M = P.M; this.T = T; this.blk = new Blinklichter(P); E.scene.add(P.group); P.group.visible = false; this.lkI = []; let n = 0; (d.mdl.parts || []).forEach((q, i) => { if (istLuke(q)) this.lkI[i] = n++; }); this.prop = istProp(d.mdl); this.fanW = 0; this.ail = this.elv = this.rud = 0; this.R = Math.max(T.L, T.B) / 2;
    const M = P.M, cg = M.cg; this.hull = [[0, M.body.z0], [0, M.body.z1], [M.wing.W / 2, (M.wing.z0 + M.wing.z1) / 2], [-M.wing.W / 2, (M.wing.z0 + M.wing.z1) / 2]].map((a) => new THREE.Vector3(a[0], 0, a[1] - cg[2]));
  }
  abbauen() { if (this.blk) { this.blk.dispose(); this.blk = null; } if (this.P) { this.P.group.removeFromParent(); const g = new Set(); this.P.group.traverse((o) => { if (o.geometry) g.add(o.geometry); }); g.forEach((x) => x.dispose()); this.P = null; if (this.lack) { this.lack.dispose(); this.lack = null; } } this.tonWeg(); this.typ = null; }
  tonWeg() { if (this.js) { try { this.js.stop(); } catch (e) {} this.js = null; } if (this.jg) { this.jg.disconnect(); this.jg = null; } }
  weg() { this.abbauen(); if (this.pl) { this.pl.dispose(); this.pl = null; } this.schild.remove(); }
  /* jedes Bild */
  bild(dt, fl) {
    const B = this.buf, W = fl.world, E = fl.eng, now = MP.sz; if (!B.length || this.versatz == null) { this.schild.hidden = true; return; }
    const tt = now - this.versatz - WART; while (B.length > 2 && B[1].T <= tt) B.shift(); const a = B[0], b = B[1] || a, f = b.T > a.T ? clamp((tt - a.T) / (b.T - a.T), 0, 1) : 0, mix = (x, y) => x + (y - x) * f;
    if ((a.y || null) !== this.typ) this.bauen(a.y || null, W, E);
    this.crashed = !!(a.f & 4); this.air = !!(a.f & 1); this.fuss = !!a.g;
    if (this.P && a.p) {
      const p2 = b.p && b.y === a.y ? b.p : a.p, sprung = Math.hypot(p2[0] - a.p[0], p2[2] - a.p[2]) > 400, k = sprung ? 0 : f, vor = !b.p || b === a ? clamp(tt - a.T, 0, 0.3) : 0;
      this.p.set(a.p[0] + (p2[0] - a.p[0]) * k + a.v[0] * vor, a.p[1] + (p2[1] - a.p[1]) * k + a.v[1] * vor, a.p[2] + (p2[2] - a.p[2]) * k + a.v[2] * vor); this.q.fromArray(a.q); if (b.q && k) this.q.slerp((this.q2 || (this.q2 = new THREE.Quaternion())).fromArray(b.q), k); this.v.fromArray(a.v); this.stelle(dt, a, b.y === a.y ? b : a, f, E);
    }
    const nah = E.camera.position; this.dist = this.P && a.p && (!this.fuss || !a.g) ? nah.distanceTo(this.p) : 1e9; if (this.P) this.P.group.visible = !!a.p && nah.distanceTo(this.p) < 60000; this.mitf = !!a.m; const innen = this.innen = MP.mf.co && MP.mf.von === this.id; if (innen) { this.dist = 1e9; if (this.P) this.P.group.visible = false; } this.ton(fl, a);   /* v0.53: sitzt man selbst in diesem Flugzeug, zeigt es der eigene Flug */
    if (this.fuss) {
      if (!this.pl) { this.pl = new Player(W, this.look); const s = this.pl.onStep; this.pl.onStep = (x) => { if (this.pl.p.distanceTo(nah) < 22) s(x * 0.55); }; } const g = a.g, h = b.g || g, pl = this.pl, weit = Math.hypot(h[0] - g[0], h[2] - g[2]) > 8 ? 0 : f; pl.p.set(g[0] + (h[0] - g[0]) * weit, g[1] + (h[1] - g[1]) * weit, g[2] + (h[2] - g[2]) * weit); let dr = h[3] - g[3]; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); pl.face = g[3] + dr * f; pl.speed = mix(g[4], h[4]); pl.onGround = !(g[5] & 2);
      if (g[5] & 1) { if (!pl.sit) pl.sitDown(g[0], g[2], g[1], g[3], 0.49, "lap"); } else if (pl.sit) { pl.sit = null; pl.frozen = false; } pl.sync(dt); pl.m.group.visible = pl.p.distanceTo(nah) < 1500; this.kopf = (this.kopf || V()).set(pl.p.x, pl.p.y + HEIGHT + 0.35, pl.p.z);
    } else { if (this.pl) { this.pl.dispose(); this.pl = null; } if (this.P && a.p && !innen && !this.mitf) this.kopf = (this.kopf || V()).copy(this.p).add(V().set(0, this.M.H * 0.75, 0)); else this.kopf = null; }
    /* Absturz: Rauchsäule an der Stelle */
    if (this.crashed && this.P && !innen && fl.Z && fl.Z.fx) { if (!this.knall) { this.knall = true; if (nah.distanceTo(this.p) < 15000) try { fl.Z.fx.explosion(this.p.clone(), 0.8, V()); } catch (e) {} } } else if (!this.crashed) this.knall = false;
  }
  stelle(dt, a, b, f, E) {
    const P = this.P, mix = (i) => a.s[i] + ((b.s ? b.s[i] : a.s[i]) - a.s[i]) * f, n = mix(0), flap = mix(1), sb = mix(2), gear = mix(3), an = !!(a.f & 2), k = 1 - Math.exp(-dt * 12); P.group.position.copy(this.p); P.group.quaternion.copy(this.q); this.n = n; this.an = an;
    this.ail += (mix(4) - this.ail) * k; this.elv += (mix(5) - this.elv) * k; this.rud += (mix(6) - this.rud) * k; const tuer = mix(7), lenk = mix(8), roll = a.f & 1 ? 0 : this.v.length();
    if (P.fans) { const w = an ? 1.5 + 13 * n : 0; this.fanW += (w - this.fanW) * Math.min(1, dt * 0.7); P.fans.forEach((F) => { F.a += F.dir * this.fanW * dt; F.node.rotation.z = F.a; }); }
    if (P.props && P.props.length) { const w = an ? 5 + 60 * n : 0; this.propW = (this.propW || 0) + (w - (this.propW || 0)) * Math.min(1, dt * 0.8); P.props.forEach((q) => { q.a += q.dir * this.propW * dt; q.rotor.rotation.z = q.a; q.disc.material.opacity = clamp((this.propW - 18) / 30, 0, 1) * 0.3; }); }
    if (P.teile) P.teile.forEach((q, i) => { const y = q.pt.t; if (y === "tail") q.setze(this.elv, this.ail); else if (y === "flap" || y === "track") q.setze(flap); else if (y === "brake") q.setze(sb); else if (y === "luke") q.setze((a.l && a.l[this.lkI[i]]) || 0); else q.setze(y === "ail" ? this.ail : y === "rud" ? this.rud : this.elv); });
    if (P.tueren) P.tueren.forEach((T) => { const s = tuerStand(T.D, tuer); tuerStellen(T.node, T.D, s[0], s[1], T.sx); }); if (this.blk) { this.blk.update(1 - (E.tagK == null ? 1 : E.tagK), an && !this.crashed, E.camera, 0.6); } if (P.flex) { const g = this.air ? 1 : 0; P.flex.step(Math.min(dt, 0.1), g, 1, this.T.d.mass * 1.3, this.T.d.tank * 0.3); }
    P.legs.forEach((L, i) => { this.spin = (this.spin || 0) + (i ? 0 : roll * dt / Math.max(0.2, L.R)); beinStellen(L, a.c ? (a.c[i] || 0) + (((b.c || a.c)[i] || 0) - (a.c[i] || 0)) * f : 0, 1 - gear, L.nose ? lenk : 0, this.spin); });
  }
  ton(fl, a) {
    const c = fl.sndAn ? audioCtx() : null, d = this.P && this.an && !this.crashed ? this.dist : 1e9; if (!c || d > 6000) { if (this.js) this.js.set(0, false, {}); return; }
    if (!this.js) { this.jg = c.createGain(); this.jg.connect(masterOut(c)); this.js = new JetSound(jetOf(this.d), c, this.jg); } const ref = Math.max(25, this.T.L * 1.25 + this.T.B * 0.25), k = clamp(ref / Math.max(1, d), 0.004, 1.2) * (fl.camMode === 1 && !fl.fuss.an ? 0.35 : 0.8);
    this.js.set(this.n || 0, true, { rev: 0, wind: 0, kabine: false, pegel: k, lp: clamp(20000 * Math.pow(Math.min(1, ref / d), 0.8), 900, 20000) });
  }
  namen(fl) {
    const S = this.schild, k = this.kopf; if (!k || fl.fuss.lap || !fl.root.isConnected) { S.hidden = true; return; } if (S.parentNode !== fl.root) fl.root.appendChild(S); const c = fl.eng.camera, d = c.position.distanceTo(k), q = (this.pr || (this.pr = V())).copy(k).project(c); if (q.z > 1 || Math.abs(q.x) > 1.02 || Math.abs(q.y) > 1.02 || d > 90000) { S.hidden = true; return; }
    S.hidden = false; S.style.transform = "translate(-50%,-100%) translate(" + ((q.x + 1) / 2 * fl.root.clientWidth).toFixed(1) + "px," + ((1 - q.y) / 2 * fl.root.clientHeight).toFixed(1) + "px)"; const hint = performance.now() - this.zuletzt > 2500, tx = this.name, t2 = (d > 150 ? d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", PR.lang === "en" ? "." : ",") + " km" : "") + (hint ? (d > 150 ? " · " : "") + t("mpStHint") : ""); if (S._t !== tx + t2) { S._t = tx + t2; S.children[0].textContent = tx; S.children[1].textContent = t2; }
  }
  drin(e) { if (!this.P || !this.typ || !this.buf.length) return false; const cg = this.hull; return cg.some((h) => { const q = h.clone().applyQuaternion(this.q).add(this.p); return drinnen(e, q.x, q.z); }) && this.p.y < e.y + halleVon(e).H + 3; }
}

// ---------- Die Sitzung ----------
class Multiplayer {
  constructor() { this.net = null; this.phase = "aus"; this.leute = new Map(); this.kf = null; this.fehler = ""; this.zT = 0; this.tT = 0; this.test = null; this.mf = new Mitflug(this); this.tp = new Teleport(this); }
  get an() { return this.phase === "lobby"; }
  get host() { return !!(this.net && this.net.isHost); }
  /* Gast in einer Lobby: Angaben zum Host { hub, stufe, firma, name }, sonst null */
  get gast() { return this.an && !this.host ? this.wirt : null; }
  get code() { return this.net ? this.net.code : ""; }
  get voll() { return this.an && this.leute.size > 0; }
  neu() { if (this.kf && this.kf.mpNeu) this.kf.mpNeu(); }
  ich() { const S = K.karriere(); return { name: S.name, firma: S.firma, look: S.look, hub: S.hub, stufe: S.stufe }; }
  // ---------- Erstellen, beitreten, verlassen ----------
  async hosten() {
    if (this.phase !== "aus") return; this.phase = "verb"; this.text = t("mpS0"); this.fehler = ""; this.neu(); const mk = this.mk = {};
    try { const n = await NetSession.host(K.karriere().name); if (this.mk !== mk) { n.close(); return; } this.net = n; this.phase = "lobby"; this.leute.clear(); n.on("stand", () => this.neu()); n.on("msg", (von, m) => this.rein(von, m)); n.on("peer", (id, da) => { if (!da) this.fort(id); }); this.uhr(); } catch (e) { if (this.mk !== mk) return; this.phase = "aus"; this.fehler = this.warum(e); }
    this.neu();
  }
  warum(e) { console.warn("Multiplayer", e); return t(e && e.message === "webrtc" ? "mpErtc" : "mpEsig"); }
  async beitreten(code) {
    code = cleanCode(code); if (code.length !== 6) { this.fehler = t("mpElen"); this.neu(); return; } if (this.phase !== "aus") return; const S = K.karriere();
    this.phase = "verb"; this.text = t("mpS0"); this.fehler = ""; this.neu(); const mk = this.mk = {}, aus = (x) => { if (this.mk !== mk) return; this.mk = null; if (this.net) { this.net.close(); this.net = null; } this.phase = "aus"; this.fehler = x; this.neu(); };
    let n; try { n = await NetSession.join(code, S.name); } catch (e) { aus(this.warum(e)); return; } if (this.mk !== mk) { n.close(); return; } this.net = n; this.leute.clear();
    n.on("status", (k) => { if (this.phase !== "verb") return; if (k === "noHost") aus(t("mpEcode")); else if (k === "blockiert") aus(t("mpEblock")); else { this.text = t(k === "gefunden" ? "mpS2" : "mpS1"); this.neu(); } });
    n.on("peer", (id, da) => { if (da) { const W = this.kf.W; n.send(Object.assign({ t: "hallo", v: PR.VERSION, map: this.karte(W), mapN: W.name }, this.ich())); } else if (this.phase === "lobby") this.getrennt(); else aus(t("mpEblock")); });
    n.on("msg", (von, m) => { if (m.t === "nein") { aus(m.k === "ver" ? fmt(t("mpEver"), { a: PR.VERSION, b: m.v }) : m.k === "map" ? fmt(t("mpEmap"), { a: this.kf.W.name, b: m.v }) : t("mpEvoll")); return; } this.rein(von, m); });
  }
  /* Fingerabdruck der Map: Flughäfen, Straßen, Objekte */
  karte(W) { let h = 7; const s = W.apInfo.map((f) => f.ap.id + Math.round(f.cx) + "," + Math.round(f.cz) + f.rwys.length + f.park.length).join("|") + W.roads.length + "/" + W.objs.hl.map((o) => o.e.k + Math.round(o.e.x) + "," + Math.round(o.e.z)).join(); for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
  uhr() { this.livK = null; clearInterval(this.takt); this.takt = setInterval(() => { if (!this.an) return; this.net.send({ t: "da" }); if (this.host) this.boerseTeilen(); this.status(); this.livPruefen(); this.neuT = (this.neuT || 0) + 1; if (this.neuT % 3 === 0) this.neu(); }, 1000); }
  schluss() { const co = this.mf.verloren(null); this.tp.leeren(); if (this.wirt) this.envFrei(); this.mk = null; clearInterval(this.takt); if (this.net) this.net.close(); this.net = null; this.phase = "aus"; this.wirt = null; this.blGast = null; this.hlZ = null; this.envS = null; K.NETZ.gast = null; this.leute.forEach((A) => A.weg()); this.leute.clear(); this.hallen(); return co; }
  /* selbst gehen. ohneUmbau: beim Wechsel ins Hauptmenü */
  verlassen(ohneUmbau) {
    if (this.phase === "aus") return; const war = this.gast, kf = this.kf, co = this.schluss(); this.fehler = ""; if (!war) { this.neu(); return; }
    if (!ohneUmbau && kf && !kf.weg) { kf.fl.app.toast(t("mpHeim"), 5000); if (co) { kf.weg = true; kf.neuStart({ halle: true }); } } this.neu();
  }
  /* Verbindung weg: Jeder spielt allein weiter, wo er ist. Nur ein Co-Pilot kommt in seinen Hangar */
  getrennt() {
    const war = this.wirt, kf = this.kf, co = this.schluss(); if (!kf) return; const fl = kf.fl; fl.app.toast(fmt(t("mpAbbr"), { n: war ? war.name : "?" }), 8000); if (co) { const app = fl.app; setTimeout(() => { if (app.mode === fl && !this.an && !kf.weg) { kf.weg = true; kf.neuStart({ halle: true }); } }, 2500); } this.neu();
  }
  fort(id) { const A = this.leute.get(id); if (!A) return; const co = this.mf.verloren(id), kf = this.kf; if (co && kf) setTimeout(() => { if (!kf.weg) { kf.weg = true; kf.neuStart({ halle: true }); } }, 2000); if (this.tp.ein && this.tp.ein.id === id) this.tp.zu(); if (this.tp.aus && this.tp.aus.id === id) this.tp.aus = null; A.weg(); this.leute.delete(id); this.hallen(); this.sag(fmt(t("mpWeg"), { n: A.name })); this.net.send({ t: "leute", l: this.liste() }); this.neu(); }
  sag(x) { if (this.kf) this.kf.fl.app.toast(x, 5000); }
  liste() { const l = [Object.assign({ id: this.net.myId }, this.ich())]; this.leute.forEach((A, id) => l.push({ id: id, name: A.name, firma: A.firma, look: A.look, hub: A.hub, stufe: A.stufe })); return l; }
  // ---------- Nachrichten ----------
  rein(von, m) {
    if (!m || typeof m.t !== "string" || !this.net) return; const H = this.host, id = H ? von : m.w || this.net.hostId, A = this.leute.get(id); if (A) A.zuletzt = performance.now();
    if (m.t === "tp") { if (H && m.an && m.an !== this.net.myId) { this.net.send(Object.assign({}, m, { w: von }), false, m.an); return; } this.tp.rein(id, m); return; }
    if (H && A && (m.t === "z" || m.t === "st" || m.t === "liv" || m.t === "hl" || m.t === "hub") && this.leute.size > 1) this.net.send(Object.assign({}, m, { w: von }), m.t === "z", null, von);
    if (m.t === "mz") { this.mf.zRein(id, m); return; } if (m.t === "mf") { if (A) this.mf.rein(id, m); return; }
    if (m.t === "z") { if (A && typeof m.T === "number") A.rein(m); }
    else if (m.t === "st") { if (A) { A.st = m; this.neu(); } }
    else if (m.t === "liv") { if (A) { A.liv = m.l ? pruefen(m.l) : null; if (A.lack) A.lack.setze(A.liv); if (this.mf.co && this.mf.von === id && this.kf) { this.kf.fl.lack.setze(A.liv); this.kf.fl.inn.farbenNeu(); } } }   /* v0.64 */
    else if (m.t === "hl") this.halleRein(m);
    else if (m.t === "hallo" && H) {
      const nein = (k, v) => this.net.send({ t: "nein", k: k, v: v }, false, von); if (!this.kf) return; const W = this.kf.W; if (m.v !== PR.VERSION) { nein("ver", PR.VERSION); return; } if (m.map !== this.karte(W)) { nein("map", W.name); return; } if (this.leute.size >= MAX - 1) { nein("voll"); return; }
      const S = K.karriere(); this.leute.set(von, new Anderer(von, { name: String(m.name || "?").slice(0, 18), firma: String(m.firma || "").slice(0, 26), look: m.look, hub: m.hub, stufe: m.stufe | 0 })); this.hallen(); this.net.send({ t: "willkommen", hub: S.hub, stufe: S.stufe, leute: this.liste(), env: this.env(), bl: K.boerse(W).map((q) => this.packen(q)), hl: this.hlAlle() }, false, von); this.net.send({ t: "leute", l: this.liste() }, false, null, von);
      this.blIds = new Set(K.boerse(W).map((q) => q.id)); this.sag(fmt(t("mpDa"), { n: m.name })); this.gong(); this.stS = null; this.livK = null; this.neu();
    }
    else if (m.t === "willkommen" && !H) {
      const h = m.leute[0]; this.wirt = { hub: m.hub, stufe: m.stufe, name: h.name, firma: h.firma }; this.leuteRein(m.leute); this.envGast = m.env; this.blGast = m.bl.map((q) => this.auspacken(q)); K.NETZ.gast = { liste: () => this.blGast.filter((q) => q.bis > Date.now()) }; this.phase = "lobby"; this.uhr(); const kf = this.kf; this.hlZ = Object.assign({}, m.hl); if (kf) { this.envSetzen(); const g = K.karriere(), selb = g.hub === m.hub, um = selb && g.stufe !== m.stufe; if (!um) this.hallen(); this.hlSetzen(); this.hlS = {}; if (!selb) { const o = K.halleAn(kf.W, g.hub); if (o) this.net.send({ t: "hl", a: g.hub, h: this.halleStand(o) }); } this.pruefT = selb ? 2.5 : 0; this.umT = um; kf.fl.app.toast(fmt(t("mpWillk"), { f: h.firma, n: h.name }), 8000); } this.neu();
    }
    else if (m.t === "leute" && !H) { this.leuteRein(m.l); this.neu(); }
    else if (m.t === "env" && !H) { this.envGast = m.e; this.envSetzen(); }
    else if (m.t === "hub") { if (A) { A.hub = m.hub; A.stufe = m.stufe | 0; } if (!H && this.wirt && id === this.net.hostId) { this.wirt.stufe = m.stufe; this.wirt.hub = m.hub; } this.hallen(); }
    else if (m.t === "bl" && !H) { const w = new Set(m.weg); this.blGast = this.blGast.filter((q) => !w.has(q.id)).concat(m.neu.map((q) => this.auspacken(q))); if (this.kf) this.kf.mpListe(); }
    else if (m.t === "will" && H) { const L = K.boerse(this.kf ? this.kf.W : null), q = L.find((x) => x.id === m.id); if (q) K.boerseWeg(q.id); this.net.send({ t: "darf", id: m.id, ok: !!q }, false, von); this.boerseTeilen(); if (this.kf) this.kf.mpListe(); }
    else if (m.t === "darf" && !H && this.frage && this.frage.id === m.id) { const f = this.frage; this.frage = null; clearTimeout(f.to); f.res(m.ok); }
  }
  leuteRein(l) { const da = new Set(); l.forEach((q) => { if (q.id === this.net.myId) return; da.add(q.id); const A = this.leute.get(q.id); if (A) Object.assign(A, { name: q.name, firma: q.firma, hub: q.hub, stufe: q.stufe }); else this.leute.set(q.id, new Anderer(q.id, { name: q.name, firma: q.firma, look: q.look, hub: q.hub, stufe: q.stufe })); }); this.leute.forEach((A, id) => { if (!da.has(id)) { A.weg(); this.leute.delete(id); } }); }
  // ---------- Aufträge ----------
  /* Ablauf als Restzeit schicken: die Uhren der Rechner können verschieden gehen */
  packen(q) { const o = Object.assign({}, q); o.bis = Math.round(q.bis - Date.now()); return o; }
  auspacken(q) { const o = Object.assign({}, q); o.bis = Date.now() + q.bis; return o; }
  boerseTeilen() { if (!this.voll || !this.kf) return; const L = K.boerse(this.kf.W), alt = this.blIds || new Set(), ids = new Set(L.map((q) => q.id)), neu = L.filter((q) => !alt.has(q.id)), weg = Array.from(alt).filter((i) => !ids.has(i)); this.blIds = ids; if (neu.length || weg.length) this.net.send({ t: "bl", neu: neu.map((q) => this.packen(q)), weg: weg }); }
  /* Auftrag annehmen: Der Host entscheidet, wer zuerst war. Gibt ein Promise mit true/false */
  nehmen(id) { if (!this.gast) return Promise.resolve(true); if (this.frage) return Promise.resolve(false); return new Promise((res) => { this.frage = { id: id, res: res, to: setTimeout(() => { this.frage = null; res(false); }, 5000) }; this.net.send({ t: "will", id: id }); }); }
  // ---------- Uhrzeit, Wetter, Wind (Host → Gäste) ----------
  env() { const f = this.kf && this.kf.fl; return f ? { z: f.zeit.zeit(), w: f.wetter.W, i: f.wind.W } : null; }
  envSetzen() {
    const e = this.envGast, f = this.kf && this.kf.fl; if (!e || !f || !this.gast) return; const nein = () => { f.app.toast(t("mpNurHost")); this.envSetzen(); };
    f.zeit.setze = nein; f.wetter.setze = nein; f.wind.setze = nein; f.wind.speichern = () => {}; f.zeit.h = e.z; f.zeit.anwenden(); f.wetter.W = Object.assign({}, e.w); f.wetter.anwenden(); f.wind.W = Object.assign({}, e.i); f.windUI.bauen(); f.windUI.knopf();
  }
  /* nach dem Verlassen: Uhrzeit, Wetter und Wind gehören wieder dem Spieler */
  envFrei() { const f = this.kf && this.kf.fl; if (f) { delete f.zeit.setze; delete f.wetter.setze; delete f.wind.setze; delete f.wind.speichern; } this.envGast = null; }
  // ---------- Hangars aller Spieler: Größe, Schild, Tor, Tür, Licht (seit v0.56 je HUB) ----------
  /* Größe des Hangars am eigenen HUB. Haben Gast und Host denselben HUB, ist es ein Gebäude, dann gilt der des Hosts */
  stufeAn(hub) { const S = K.karriere(), w = this.gast; if (w && w.hub === hub) return w.stufe; if (hub === S.hub) return S.stufe; let r = S.stufe; this.leute.forEach((A) => { if (A.hub === hub) r = A.stufe; }); return r; }
  hubs() { const S = K.karriere(), L = S ? [S.hub] : []; if (this.an) this.leute.forEach((A) => { if (A.hub && L.indexOf(A.hub) < 0) L.push(A.hub); }); return L; }
  hallen(kf) {
    kf = kf || this.kf; if (!kf) return; const S = K.karriere(), W = kf.W, L = this.hubs(), w = this.gast; W.objs.hl.forEach((o) => { o.e._offen = false; });
    L.forEach((h) => { const o = K.halleAn(W, h); if (!o) return; let n = S.firma; if (w && w.hub === h) n = w.firma; else if (h !== S.hub) this.leute.forEach((A) => { if (A.hub === h) n = A.firma; }); const neu = W.objs.halleGroesse(o, HG_LISTE[clamp(this.stufeAn(h), 0, HG_LISTE.length - 1)]); o.e._offen = true; if (neu || (o.e._name || "") !== n) schild(o.e, o.root, n); });
  }
  halleStand(o) { return [o.e._torZ ? 1 : 0, o.e._tuerZ ? 1 : 0, o.e._licht ? 1 : 0]; }
  hlAlle() { const r = {}; if (this.kf) this.hubs().forEach((h) => { const o = K.halleAn(this.kf.W, h); if (o) r[h] = this.halleStand(o); }); return r; }
  halleRein(m) { if (!Array.isArray(m.h) || !this.kf || !m.a) return; (this.hlZ || (this.hlZ = {}))[m.a] = m.h; const o = K.halleAn(this.kf.W, m.a); if (!o || !o.e._offen) return; o.e._torZ = m.h[0]; o.e._tuerZ = m.h[1]; o.e._licht = !!m.h[2]; if (this.hlS) this.hlS[m.a] = m.h.join(); }
  hlSetzen(gleich) { const Z = this.hlZ; if (!Z) return; Object.keys(Z).forEach((a) => { this.halleRein({ a: a, h: Z[a] }); const o = this.kf && K.halleAn(this.kf.W, a); if (gleich && o && o.e._offen) { o.e._tor = o.e._torZ; o.e._tuer = o.e._tuerZ; } }); }
  /* Gleicher HUB: Nach dem Beitreten können zwei Flugzeuge im selben Hangar stehen (oder der Hangar des Hosts ist anders groß). Dann kommt das eigene auf einen Parkplatz */
  platzPruefen() {
    const kf = this.kf, fl = kf && kf.fl; if (!fl || kf.weg || kf.ende) return; const um = this.umT, f = kf.f, o = kf.halle; this.umT = false; if (!f || fl.leer || fl.air || fl.v.length() > 0.5) { if (um && !fl.air && Math.hypot(kf.W.objs ? o.e.x - fl.p.x : 0, o.e.z - fl.p.z) < 200) kf.neu1(); return; }
    let eng = false; this.leute.forEach((A) => { if (A.P && A.typ && Math.hypot(A.p.x - fl.p.x, A.p.z - fl.p.z) < A.T.B * 0.4 + fl.M.span * 0.4) eng = true; }); const da = f.ort.w === "halle" || f.ort.w === "hub"; if (da && (eng || um)) kf.neu1(); else if (um && !da) this.hallen();
  }
  // ---------- an den laufenden Flug hängen ----------
  anKF(kf) { this.kf = kf; this.hlS = {}; this.stS = null; this.livK = null; if (this.an) { const S = K.karriere(); this.net.send({ t: "hub", hub: S.hub, stufe: S.stufe }); } this.hallen(kf); }
  abKF(kf) { if (this.kf === kf) { if (this.mf.halter) { this.mf.sende({ k: "raus" }); this.mf.epAlt = this.mf.ep; this.mf.leeren(); } this.kf = null; this.leute.forEach((A) => { if (A.pl) { A.pl.dispose(); A.pl = null; } A.schild.remove(); A.tonWeg(); }); } }
  /* nach dem Aufbau des Flugs */
  bereit() { if (!this.an) return; if (this.gast) this.envSetzen(); this.hlSetzen(true); }   /* Umbau: Tor, Tür und Licht bleiben, wie sie waren */
  /* Namensschilder: nach der Kamera, sonst hinken sie ein Bild hinterher */
  namen(fl) { if (!this.an || !this.kf) return; fl.eng.camera.updateMatrixWorld(); this.leute.forEach((A) => A.namen(fl)); }
  /* Geglättete Uhr: läuft im Bildtakt wie die Physik und folgt der echten Uhr langsam. Mit der echten Uhr allein ruckelt das andere Flugzeug */
  glatt(dt) { const n = performance.now() / 1000; this.sz = (this.sz || 0) + dt; const d = n - this.sz; this.sz = Math.abs(d) > 0.25 ? n : this.sz + d * 0.03; }
  /* jedes Bild (aus KarriereFlug.update, auch bei offenem Menü) */
  tick(dt) {
    if (!this.an || !this.kf) return; const fl = this.kf.fl; this.glatt(dt); this.leute.forEach((A) => A.bild(dt, fl)); if (!this.voll) return; this.mf.tick(dt); this.tp.tick(); if (!this.kf || !this.an) return;
    this.zT += dt; if (this.zT >= 1 / HZ_Z) { this.zT = Math.min(this.zT - 1 / HZ_Z, 0.05); this.net.send(this.zustand(fl), true); }
    this.tT += dt; if (this.tT > 0.2) { this.tT = 0; this.hubs().forEach((a) => { const o = K.halleAn(this.kf.W, a); if (!o) return; const h = this.halleStand(o), s = h.join(); if (this.hlS[a] != null && s !== this.hlS[a]) this.net.send({ t: "hl", a: a, h: h }); this.hlS[a] = s; (this.hlZ || (this.hlZ = {}))[a] = h; }); if (this.pruefT > 0 && (this.pruefT -= 0.2) <= 0) this.platzPruefen(); if (this.host) { const e = JSON.stringify(this.env()); if (this.envS != null && e !== this.envS) this.net.send({ t: "env", e: this.env() }); this.envS = e; } }
  }
  zustand(fl) {
    const f = this.kf.f, o = { t: "z", T: Math.round(this.sz * 1e4) / 1e4 };
    if (this.mf.co) { if (this.mf.park) Object.assign(o, this.mf.park); o.m = 1; return o; }   /* v0.53: Co-Pilot: nur das eigene, abgestellte Flugzeug */
    if (f && !fl.leer) { const L = fl.legs; o.y = f.typ; o.p = [r2(fl.p.x), r2(fl.p.y), r2(fl.p.z)]; o.q = fl.q.toArray().map(r5); o.v = [r2(fl.v.x), r2(fl.v.y), r2(fl.v.z)]; o.f = (fl.air ? 1 : 0) | (fl.fuel > 0 && !fl.motorAus && !fl.crashed ? 2 : 0) | (fl.crashed ? 4 : 0); const nl = L.findIndex((q, i) => fl.P.legs[i].nose); o.s = [fl.n, fl.flaps, fl.sb, fl.gear, fl.ailS || 0, fl.elvS || 0, fl.rudS || 0, fl.doorT || 0, nl >= 0 ? L[nl].steer || 0 : 0].map(r3); o.c = L.map((q) => r3(q.c)); if (fl.lk.s.length) o.l = fl.lk.s.map(r2); }
    const Z = fl.fuss; if (Z.an && Z.pl) { const p = Z.pl; o.g = [r2(p.p.x), r2(p.p.y), r2(p.p.z), r3(p.face), r2(p.speed), (p.sit ? 1 : 0) | (p.onGround ? 0 : 2)]; } return o;
  }
  /* eigene Livery den anderen zeigen: beim Verbinden und nach dem Umlackieren. Sehr große (viele Pinselstriche) ohne Striche */
  livSenden() { if (!this.voll || !this.kf || !this.net || this.mf.co) return; const L = this.kf.fl.lack && this.kf.fl.lack.L || null; let m = { t: "liv", l: L }; if (L && JSON.stringify(L).length > 6e4) m = { t: "liv", l: Object.assign({}, L, { o: L.o.filter((o) => o.k !== "s") }) }; this.livK = (L ? L.id : "") + "|" + this.leute.size + "|" + this.livN(); this.net.send(m); }
  livN() { return this.kf && this.kf.f ? this.kf.f.id : ""; }
  livPruefen() { if (!this.voll || !this.kf || this.mf.co) return; const L = this.kf.fl.lack && this.kf.fl.lack.L; if ((L ? L.id : "") + "|" + this.leute.size + "|" + this.livN() !== this.livK) this.livSenden(); }
  status() { if (!this.voll || !this.kf) return; const fl = this.kf.fl, S = K.karriere(), m = S.auftrag, f = this.kf.f, o = { t: "st", k: this.mf.co ? "Co" : fl.crashed ? "Abst" : fl.fuss.lap ? "Lap" : fl.fuss.an ? "Fuss" : fl.air ? "Luft" : "Bod", f: this.mf.co ? K.typ(this.mf.mit.typ).name : f && !fl.leer ? K.typ(f.typ).name : "", a: m ? [m.a, m.b, m.st >= 2 ? 1 : 0] : null, r: Math.round(S.rep) }, s = JSON.stringify(o); if (s !== this.stS) { this.stS = s; this.net.send(o); } }
  gong() { const c = audioCtx(); if (!c) return; [660, 880].forEach((h, i) => { const o = c.createOscillator(), g = c.createGain(), a = c.currentTime + i * 0.13; o.frequency.value = h; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.09, a + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, a + 0.5); o.connect(g); g.connect(masterOut(c)); o.start(a); o.stop(a + 0.55); }); }
  // ---------- Platz für Flugzeuge ----------
  /* Wer steht mit dem Flugzeug in der Halle? */
  inHalle(e) { let r = null; if (this.an) this.leute.forEach((A) => { if (!r && A.drin(e)) r = A; }); return r; }
  /* steht ein fremdes Flugzeug im Tor der Halle o? */
  imTor(o, fuss) { let r = null; if (this.an) this.leute.forEach((A) => { if (!r && A.P && A.typ && Math.hypot(A.p.x - o.e.x, A.p.z - o.e.z) < 160 && A.p.y < o.e.y + 30 && fuss.imTor.call({ fl: { leer: false, hull: A.hull, M: A.M, q: A.q, p: A.p } }, o)) r = A; }); return r; }
  frei(x, z, r) { let ok = true; this.leute.forEach((A) => { if (A.P && A.typ && Math.hypot(A.p.x - x, A.p.z - z) < A.R + r) ok = false; }); return ok; }
  // ---------- Reiter im Laptop ----------
  html(tablet) {
    const S = K.karriere(), kf = this.kf, W = kf.W; let h = ""; const err = this.fehler ? '<p class="ef-senote">' + esc(this.fehler) + "</p>" : "";
    if (this.phase === "aus") {
      h += '<section class="ef-lkarte"><p>' + t("mpInfo") + "</p>" + err + '</section><div class="ef-lzwei"><section class="ef-lkarte"><h3>' + t("mpHost") + "</h3><p>" + t("mpHostT") + '</p><div class="ef-lbtn"><button class="ef-pri" data-mp="host">' + t("mpHost") + '</button></div></section><section class="ef-lkarte"><h3>' + t("mpJoin") + "</h3><p>" + t("mpJoinT") + '</p><form class="ef-lcode" data-mpf><input type="text" autocomplete="off" spellcheck="false" maxlength="7" placeholder="ABC123" data-mpc aria-label="' + t("mpCode") + '" value="' + esc(this.eing || "") + '"><button class="ef-pri">' + t("mpJoinB") + "</button></form></section></div>";
      const T = this.test; return h + '<section class="ef-lkarte"><h3>' + t("mpTest") + "</h3>" + (T ? "<p" + (T.ok === false ? ' class="ef-senote"' : "") + ">" + esc(T.x) + "</p>" : "") + '<div class="ef-lbtn"><button data-mp="test"' + (T && T.an ? " disabled" : "") + ">" + t("mpTest") + "</button></div></section>";
    }
    if (this.phase === "verb") return '<section class="ef-lkarte ef-lakt"><h3>' + esc(this.text || "") + '</h3><div class="ef-lbtn"><button data-mp="ab">' + t("mpCancel") + "</button></div></section>";
    if (this.host) { const q = this.net.stand(); h += '<section class="ef-lkarte ef-lakt"><h3>' + t("mpCode") + '</h3><div class="ef-mpcode">' + esc(this.code) + '</div><p class="ef-dim">' + (q.auf ? fmt(t("mpOn"), { a: q.auf, b: q.von }) : t("mpOff")) + '</p><div class="ef-lbtn"><button data-mp="copy">' + t("mpCopy") + "</button>" + '<button data-mp="raus" data-ja="' + t("mpSicher") + '">' + t("mpEnd") + "</button></div></section>"; }
    else if (!this.mf.co) h += '<section class="ef-lkarte ef-lakt"><h3>' + fmt(t("mpGastT"), { f: esc(this.wirt.firma) }) + '</h3><div class="ef-lbtn"><button data-mp="raus" data-ja="' + t("mpSicher") + '">' + t("mpLeave") + "</button></div></section>";
    h += this.tp.html() + this.mf.html(tablet); if (tablet && kf.fl.fuss.an && !drinnen(kf.halle.e, kf.fl.fuss.pl.p.x, kf.fl.fuss.pl.p.z)) h += '<div class="ef-lbtn"><button data-mf="heim">' + t("mfHeim") + "</button></div>";
    const nm = (id) => esc(K.apName(W, id)), fl = kf.fl, zeile = (n, firma, st, du, wirt) => '<div class="ef-lz ef-mpz"><div><b>' + esc(n) + "</b>" + (wirt ? ' <sup class="ef-hub">' + t("mpHostK") + "</sup>" : "") + "<small>" + esc(firma) + (du ? " · " + t("mpDu") : "") + "</small></div><div><b>" + (st.k ? t("mpSt" + st.k) : "") + (st.f ? " · " + esc(st.f) : "") + "</b><small>" + (st.a ? nm(st.a[0]) + " → " + nm(st.a[1]) : t("mpKeinA")) + "</small></div></div>", m = S.auftrag;
    h += '<section class="ef-lkarte"><h3>' + t("mpLeute") + "</h3>" + zeile(S.name, S.firma, { k: this.mf.co ? "Co" : fl.fuss.lap ? "Lap" : fl.air ? "Luft" : "Bod", f: kf.f && !fl.leer ? K.typ(kf.f.typ).name : "", a: m ? [m.a, m.b] : null }, true, this.host); this.leute.forEach((A, id) => { h += zeile(A.name, A.firma, performance.now() - A.zuletzt > 5000 ? { k: "Hint", a: A.st.a } : A.st, false, !this.host && id === this.net.hostId); }); if (!this.leute.size) h += '<p class="ef-dim">' + t("mpWart") + "</p>"; return h + "</section>";
  }
  klick(a, wurzel) {
    if (a === "host") this.hosten(); else if (a === "ab") { this.schluss(); this.fehler = ""; this.neu(); } else if (a === "raus") this.verlassen(); else if (a === "copy") { try { navigator.clipboard.writeText(this.code); } catch (e) {} this.sag(t("mpCopied")); }
    else if (a === "test") { this.test = { an: true, x: t("mpTestL") }; this.neu(); const z = {}; netzTest((k, s, x) => { z[k] = s + (x ? " " + x : ""); }).then((E) => { const ok = E.probe === "ok" || E.probeU === "ok"; this.test = { ok: ok, x: ok ? t("mpTestG") : E.webrtc === "nein" ? t("mpErtc") : fmt(t("mpTestN"), { x: Object.keys(z).map((k) => k.replace("m:", "") + " " + z[k]).join(" · ") }) }; this.neu(); }); }
  }
}
export const MP = new Multiplayer();
export const MP_CSS = MF_CSS + TP_CSS + `
.ef-mpn{position:absolute;left:0;top:0;z-index:3;pointer-events:none;text-align:center;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(8,12,20,.95),0 0 2px #080C14;font:700 14px system-ui,sans-serif;line-height:1.2}.ef-mpn[hidden]{display:none}.ef-mpn small{display:block;font-weight:600;font-size:11px;color:#EFC9B2}
.ef-mpcode{font:800 40px/1.1 ui-monospace,monospace;letter-spacing:.18em;color:#EFAE8B;margin:4px 0 6px;user-select:all}.ef-mpz{padding:7px 0;border-top:1px solid #263247}.ef-mpz>div:last-child{text-align:right}.ef-root .ef-lcode input[data-mpc]{text-transform:uppercase;width:150px!important}.ef-mpleiste{position:absolute;left:14px;top:14px;z-index:8;background:rgba(22,30,43,.88);border:1px solid rgba(166,180,198,.14);border-radius:14px;padding:7px 13px;color:#C9DAE8;font-size:13px;pointer-events:none}.ef-mpleiste b{color:#fff}.ef-laptop .ef-mpleiste{display:none}.ef-lbd{display:inline-block;margin-left:6px;padding:0 6px;border-radius:8px;background:#29415A;color:#BFD9EC;font-size:11px;font-weight:700}
`;
