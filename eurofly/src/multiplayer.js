// ===== multiplayer.js · Zusammen spielen: Lobby, Besuch im Hangar, zwei Flugzeuge in einer Welt, gemeinsame Auftragsliste (seit v0.52) =====
// MP ist genau einmal da und überlebt den Wechsel zwischen Flügen (jeder Umbau baut Flight und KarriereFlug neu auf: anKF / abKF).
// Jeder rechnet sein eigenes Flugzeug und seine eigene Karriere. Übertragen wird nur, was die anderen sehen müssen. Keine Zusammenstöße zwischen Spielern.
// Host = Rechner, der die Lobby erstellt: Von ihm kommen Uhrzeit, Wetter, Wind und die Auftragsliste. Gäste sind im Hangar des Hosts zu Besuch.
// Nachrichten (t): hallo, willkommen, nein, leute, st (Status), z (Zustand, 20×/s über den schnellen Kanal), hl (Tor, Tür, Licht), env, hub (Hangargröße),
//   mf, mz (gemeinsames Flugzeug, siehe mitflug.js), bl (Auftragsliste: neu, weg), will / darf (Auftrag annehmen), da (Lebenszeichen 1×/s, auch aus dem Hintergrund).
// Flugzeug des Gasts: f.ort.w === "lage" heißt, es steht in dieser Welt. Alles andere = zu Hause an seinem eigenen HUB, dann ist er hier nur zu Fuß.
import * as THREE from "three";
import { t, addTexts, L2, clamp, el, esc, fmt, PR } from "ef/core.js";
import { NetSession, cleanCode, netzTest } from "ef/netz.js";
import { flugzeugAusModell, rumpfGanz, beinStellen, istProp } from "ef/planemesh.js";
import { tuerStand, tuerStellen } from "ef/fenster.js";
import { istLuke } from "ef/luken.js";
import { Player, HEIGHT } from "ef/figur.js";
import { HG, HG_LISTE, passt, halleVon, drinnen, schild } from "ef/hangar.js";
import { JetSound, audioCtx, masterOut, jetOf } from "ef/jetsound.js";
import * as K from "ef/karriere.js";
import { Mitflug, MF_CSS } from "ef/mitflug.js";   /* Pilot und Co-Pilot in einem Flugzeug (v0.53) */

addTexts({
  mpT: L2("Multiplayer", "Multiplayer"), mpInfo: L2("Spiel mit einem Freund in derselben Welt. Jeder führt seine eigene Karriere weiter. Der Gast kommt zu Besuch in den Hangar des Hosts.", "Play with a friend in the same world. Each of you continues your own career. The guest visits the host's hangar."),
  mpHost: L2("Lobby erstellen", "Create a lobby"), mpHostT: L2("Du bist Host. Dein Freund besucht dich mit dem Code. Dein Spiel muss offen und der Tab sichtbar bleiben.", "You are the host. Your friend visits you with the code. Your game has to stay open and the tab visible."), mpCode: L2("Einladungscode", "Invite code"), mpCopy: L2("Kopieren", "Copy"), mpCopied: L2("Code kopiert", "Code copied"),
  mpJoin: L2("Freund besuchen", "Visit a friend"), mpJoinB: L2("Beitreten", "Join"), mpJoinT: L2("Gib den Code ein, den dir dein Freund geschickt hat.", "Enter the code your friend sent you."), mpEnd: L2("Lobby schließen", "Close the lobby"), mpLeave: L2("Lobby verlassen", "Leave the lobby"), mpSicher: L2("Wirklich beenden?", "Really leave?"),
  mpS0: L2("Verbinde …", "Connecting …"), mpS1: L2("Suche die Lobby …", "Looking for the lobby …"), mpS2: L2("Host gefunden, verbinde …", "Host found, connecting …"), mpCancel: L2("Abbrechen", "Cancel"),
  mpOn: L2("Deine Lobby ist erreichbar ({a} von {b} Vermittlern).", "Your lobby is reachable ({a} of {b} matchmaking servers)."), mpOff: L2("Deine Lobby ist gerade nicht erreichbar, verbinde neu …", "Your lobby can't be reached right now, reconnecting …"), mpWart: L2("Noch niemand da. Schick deinem Freund den Code.", "Nobody here yet. Send your friend the code."),
  mpEsig: L2("Kein Vermittlungs-Server ist erreichbar. Prüfe dein Internet und versuch es nochmal.", "No matchmaking server can be reached. Check your internet and try again."), mpErtc: L2("Dein Browser blockiert Online-Verbindungen (WebRTC). In Opera: VPN ausschalten und in den Einstellungen nach „WebRTC“ suchen, dort die empfohlene Einstellung wählen. Oder nimm Chrome oder Edge.", "Your browser blocks online connections (WebRTC). In Opera: switch off the VPN, search for “WebRTC” in the settings and choose the recommended option. Or use Chrome or Edge."),
  mpEcode: L2("Keine Lobby mit diesem Code. Prüfe den Code. Der Host muss die Lobby offen haben.", "No lobby with this code. Check the code. The host must have the lobby open."), mpEblock: L2("Der Host wurde gefunden, aber euer Netz blockiert die direkte Verbindung. Probiere ein anderes Netz.", "The host was found, but your network blocks the direct connection. Try another network."), mpElen: L2("Der Code hat 6 Zeichen.", "The code has 6 characters."),
  mpEver: L2("Ihr habt verschiedene Spielversionen (du {a}, Host {b}). Ladet beide die Seite neu.", "You have different game versions (you {a}, host {b}). Both reload the page."), mpEmap: L2("Ihr habt verschiedene Maps (du „{a}“, Host „{b}“). Ihr braucht beide denselben Stand der Hauptkarte.", "You have different maps (you “{a}”, host “{b}”). You both need the same version of the main map."), mpEvoll: L2("Die Lobby ist voll.", "The lobby is full."), mpEauf: L2("Bring zuerst deinen Auftrag zu Ende, die Ladung ist schon an Bord.", "Finish your contract first, the load is already on board."),
  mpDa: L2("{n} ist zu Besuch", "{n} is visiting"), mpWeg: L2("{n} hat die Lobby verlassen", "{n} has left the lobby"), mpWillk: L2("Zu Besuch bei {f}", "Visiting {f}"), mpAbbr: L2("Die Verbindung zu {n} ist weg. Du spielst allein weiter.", "The connection to {n} is lost. You continue on your own."), mpHeim: L2("Zurück an deinem HUB", "Back at your HUB"),
  mpLeute: L2("In dieser Lobby", "In this lobby"), mpDu: L2("du", "you"), mpHostK: L2("Host", "Host"), mpStFuss: L2("zu Fuß", "on foot"), mpStLap: L2("am Laptop", "at the laptop"), mpStBod: L2("am Boden", "on the ground"), mpStLuft: L2("in der Luft", "in the air"), mpStCo: L2("Co-Pilot", "co-pilot"), mpStAbst: L2("abgestürzt", "crashed"), mpStHint: L2("Tab im Hintergrund", "tab in the background"), mpKeinA: L2("kein Auftrag", "no contract"),
  mpGastT: L2("Du bist zu Besuch bei {f} in {a}", "You are visiting {f} at {a}"), mpGastZ: L2("Dein Flugzeug steht zu Hause an deinem HUB. Hol es hierher, um mitzufliegen. Das kostet nichts, und beim Verlassen der Lobby kommt es zurück an deinen HUB.", "Your aircraft is at home at your HUB. Bring it here to fly along. This is free, and it returns to your HUB when you leave the lobby."), mpGastD: L2("Dein Flugzeug ist hier: {n}", "Your aircraft is here: {n}"), mpGastK: L2("Du hast gerade kein Flugzeug. Miete oder kaufe eins im Markt, dann kannst du es hierher holen.", "You have no aircraft right now. Rent or buy one in the market, then you can bring it here."),
  mpInH: L2("In den Hangar stellen", "Put it in the hangar"), mpAufP: L2("Auf einen Parkplatz stellen", "Put it on a stand"), mpBel: L2("Im Hangar steht noch das Flugzeug von {n}. Es muss erst hinausrollen. Du kannst solange einen Parkplatz nehmen.", "{n}'s aircraft is still in the hangar. It has to leave first. You can use a stand in the meantime."), mpGr: L2("Dein Flugzeug passt nicht in diesen Hangar. Nimm einen Parkplatz.", "Your aircraft doesn't fit in this hangar. Use a stand."), mpKeinP: L2("Gerade ist kein passender Parkplatz frei.", "There is no suitable stand free right now."), mpHeimF: L2("Flugzeug nach Hause schicken", "Send the aircraft home"),
  mpHolT: L2("Dein {n} steht noch zu Hause", "Your {n} is still at home"), mpHolX: L2("Hol es zu {n}, dann kannst du von hier aus fliegen. Das kostet nichts.", "Bring it to {n}, then you can fly from here. This is free."), mpDaH: L2("Dein Flugzeug steht im Hangar von {n}.", "Your aircraft is in {n}'s hangar."), mpDaP: L2("Dein Flugzeug steht auf dem Parkplatz.", "Your aircraft is on a stand."), mpZuH: L2("zu Hause an deinem HUB", "at home at your HUB"), mpGeld: L2("Dafür reicht dein Geld nicht.", "You can't afford that."),
  mpNurHost: L2("Uhrzeit, Wetter und Wind bestimmt der Host.", "The host decides time, weather and wind."), mpVerg: L2("Dieser Auftrag wurde gerade von jemand anderem angenommen.", "Someone else has just taken this contract."), mpPause: L2("Im Multiplayer läuft das Spiel weiter, auch wenn dieses Menü offen ist.", "In multiplayer the game keeps running while this menu is open."), mpKeinRp: L2("Das Replay geht nur, wenn du allein spielst.", "The replay is only available when you play alone."), mpUm: L2("Umziehen geht nicht, solange die Lobby offen ist.", "You can't move while the lobby is open."), mpTorB: L2("Im Tor steht das Flugzeug von {n}.", "{n}'s aircraft is in the doorway."),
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
    this.abbauen(); this.typ = typ; if (!typ) return; let T; try { T = K.typ(typ); } catch (e) { return; } const d = this.d = Object.assign({}, T.d, { mdl: rumpfGanz(JSON.parse(JSON.stringify(T.d.mdl))) }), P = this.P = flugzeugAusModell(d, E.renderer); this.M = P.M; this.T = T; E.scene.add(P.group); P.group.visible = false; this.lkI = []; let n = 0; (d.mdl.parts || []).forEach((q, i) => { if (istLuke(q)) this.lkI[i] = n++; }); this.prop = istProp(d.mdl); this.fanW = 0; this.ail = this.elv = this.rud = 0; this.R = Math.max(T.L, T.B) / 2;
    const M = P.M, cg = M.cg; this.hull = [[0, M.body.z0], [0, M.body.z1], [M.wing.W / 2, (M.wing.z0 + M.wing.z1) / 2], [-M.wing.W / 2, (M.wing.z0 + M.wing.z1) / 2]].map((a) => new THREE.Vector3(a[0], 0, a[1] - cg[2]));
  }
  abbauen() { if (this.P) { this.P.group.removeFromParent(); const g = new Set(); this.P.group.traverse((o) => { if (o.geometry) g.add(o.geometry); }); g.forEach((x) => x.dispose()); this.P = null; } this.tonWeg(); this.typ = null; }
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
    if (P.tueren) P.tueren.forEach((T) => { const s = tuerStand(T.D, tuer); tuerStellen(T.node, T.D, s[0], s[1], T.sx); }); if (P.flex) { const g = this.air ? 1 : 0; P.flex.step(Math.min(dt, 0.1), g, 1, this.T.d.mass * 1.3, this.T.d.tank * 0.3); }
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
  constructor() { this.net = null; this.phase = "aus"; this.leute = new Map(); this.kf = null; this.fehler = ""; this.zT = 0; this.tT = 0; this.test = null; this.mf = new Mitflug(this); }
  get an() { return this.phase === "lobby"; }
  get host() { return !!(this.net && this.net.isHost); }
  /* Besuch: { hub, stufe, firma, name } oder null */
  get gast() { return this.an && !this.host ? this.wirt : null; }
  get code() { return this.net ? this.net.code : ""; }
  get voll() { return this.an && this.leute.size > 0; }
  neu() { if (this.kf && this.kf.mpNeu) this.kf.mpNeu(); }
  ich() { const S = K.karriere(); return { name: S.name, firma: S.firma, look: S.look }; }
  // ---------- Erstellen, beitreten, verlassen ----------
  async hosten() {
    if (this.phase !== "aus") return; this.phase = "verb"; this.text = t("mpS0"); this.fehler = ""; this.neu(); const mk = this.mk = {};
    try { const n = await NetSession.host(K.karriere().name); if (this.mk !== mk) { n.close(); return; } this.net = n; this.phase = "lobby"; this.leute.clear(); n.on("stand", () => this.neu()); n.on("msg", (von, m) => this.rein(von, m)); n.on("peer", (id, da) => { if (!da) this.fort(id); }); this.uhr(); } catch (e) { if (this.mk !== mk) return; this.phase = "aus"; this.fehler = this.warum(e); }
    this.neu();
  }
  warum(e) { console.warn("Multiplayer", e); return t(e && e.message === "webrtc" ? "mpErtc" : "mpEsig"); }
  async beitreten(code) {
    code = cleanCode(code); if (code.length !== 6) { this.fehler = t("mpElen"); this.neu(); return; } if (this.phase !== "aus") return; const S = K.karriere(); if (S.auftrag && S.auftrag.st >= 1) { this.fehler = t("mpEauf"); this.neu(); return; }
    this.phase = "verb"; this.text = t("mpS0"); this.fehler = ""; this.neu(); const mk = this.mk = {}, aus = (x) => { if (this.mk !== mk) return; this.mk = null; if (this.net) { this.net.close(); this.net = null; } this.phase = "aus"; this.fehler = x; this.neu(); };
    let n; try { n = await NetSession.join(code, S.name); } catch (e) { aus(this.warum(e)); return; } if (this.mk !== mk) { n.close(); return; } this.net = n; this.leute.clear();
    n.on("status", (k) => { if (this.phase !== "verb") return; if (k === "noHost") aus(t("mpEcode")); else if (k === "blockiert") aus(t("mpEblock")); else { this.text = t(k === "gefunden" ? "mpS2" : "mpS1"); this.neu(); } });
    n.on("peer", (id, da) => { if (da) { const W = this.kf.W; n.send(Object.assign({ t: "hallo", v: PR.VERSION, map: this.karte(W), mapN: W.name }, this.ich())); } else if (this.phase === "lobby") this.getrennt(); else aus(t("mpEblock")); });
    n.on("msg", (von, m) => { if (m.t === "nein") { aus(m.k === "ver" ? fmt(t("mpEver"), { a: PR.VERSION, b: m.v }) : m.k === "map" ? fmt(t("mpEmap"), { a: this.kf.W.name, b: m.v }) : t("mpEvoll")); return; } this.rein(von, m); });
  }
  /* Fingerabdruck der Map: Flughäfen, Straßen, Objekte */
  karte(W) { let h = 7; const s = W.apInfo.map((f) => f.ap.id + Math.round(f.cx) + "," + Math.round(f.cz) + f.rwys.length + f.park.length).join("|") + W.roads.length + "/" + W.objs.hl.map((o) => o.e.k + Math.round(o.e.x) + "," + Math.round(o.e.z)).join(); for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
  uhr() { clearInterval(this.takt); this.takt = setInterval(() => { if (!this.an) return; this.net.send({ t: "da" }); if (this.host) this.boerseTeilen(); this.status(); this.neuT = (this.neuT || 0) + 1; if (this.neuT % 3 === 0) this.neu(); }, 1000); }
  schluss() { const co = this.mf.verloren(null); this.mk = null; clearInterval(this.takt); if (this.net) this.net.close(); this.net = null; this.phase = "aus"; this.wirt = null; this.blGast = null; this.hlZ = null; this.envS = null; K.NETZ.gast = null; this.leute.forEach((A) => A.weg()); this.leute.clear(); return co; }
  /* selbst gehen. ohneUmbau: beim Wechsel ins Hauptmenü */
  verlassen(ohneUmbau) {
    if (this.phase === "aus") return; const war = this.gast, kf = this.kf; if (kf && war) kf.merken(); this.schluss(); this.fehler = ""; if (!war) { this.neu(); return; }
    this.heimschicken(); if (!ohneUmbau && kf && !kf.weg) { const o = this.bleibt() ? {} : { halle: true }; kf.weg = true; kf.neuStart(o); kf.fl.app.toast(t(this.bleibt() ? "mpAbbr" : "mpHeim").replace("{n}", war.name), 5000); }
  }
  /* Ladung an Bord oder in der Luft: bleibt, wo es ist */
  bleibt() { const S = K.karriere(), f = K.aktiv(); return !!(f && f.ort.w === "lage" && (f.ort.luft || (S.auftrag && S.auftrag.st >= 1))); }
  heimschicken() { const f = K.aktiv(); if (f && f.ort.w === "lage" && f.ort.gast && !this.bleibt()) K.stellen(f); if (f && f.ort) delete f.ort.gast; K.sichern(); }
  /* Verbindung weg: Wer fliegt, fliegt weiter. Wer nur zu Fuß zu Besuch ist, kommt nach Hause */
  getrennt() {
    const war = this.wirt, kf = this.kf, co = this.schluss(); if (!kf) return; const fl = kf.fl; fl.app.toast(fmt(t("mpAbbr"), { n: war ? war.name : "?" }), 8000); if (fl.leer || co) { const app = fl.app; setTimeout(() => { if (app.mode === fl && !this.an && !kf.weg) { kf.weg = true; kf.neuStart({ halle: true }); } }, 2500); } this.neu();
  }
  fort(id) { const A = this.leute.get(id); if (!A) return; const co = this.mf.verloren(id), kf = this.kf; if (co && kf) setTimeout(() => { if (!kf.weg) { kf.weg = true; kf.neuStart({ halle: true }); } }, 2000); A.weg(); this.leute.delete(id); this.sag(fmt(t("mpWeg"), { n: A.name })); this.net.send({ t: "leute", l: this.liste() }); this.neu(); }
  sag(x) { if (this.kf) this.kf.fl.app.toast(x, 5000); }
  liste() { const l = [Object.assign({ id: this.net.myId }, this.ich())]; this.leute.forEach((A, id) => l.push({ id: id, name: A.name, firma: A.firma, look: A.look })); return l; }
  // ---------- Nachrichten ----------
  rein(von, m) {
    if (!m || typeof m.t !== "string") return; const H = this.host, id = H ? von : m.w || this.net.hostId, A = this.leute.get(id); if (A) A.zuletzt = performance.now();
    if (H && A && (m.t === "z" || m.t === "st" || m.t === "hl") && this.leute.size > 1) this.net.send(Object.assign({}, m, { w: von }), m.t === "z", null, von);
    if (m.t === "mz") { this.mf.zRein(id, m); return; } if (m.t === "mf") { if (A) this.mf.rein(id, m); return; }
    if (m.t === "z") { if (A && typeof m.T === "number") A.rein(m); }
    else if (m.t === "st") { if (A) { A.st = m; this.neu(); } }
    else if (m.t === "hl") this.halleRein(m);
    else if (m.t === "hallo" && H) {
      const nein = (k, v) => this.net.send({ t: "nein", k: k, v: v }, false, von); if (!this.kf) return; const W = this.kf.W; if (m.v !== PR.VERSION) { nein("ver", PR.VERSION); return; } if (m.map !== this.karte(W)) { nein("map", W.name); return; } if (this.leute.size >= MAX - 1) { nein("voll"); return; }
      const S = K.karriere(); this.leute.set(von, new Anderer(von, { name: String(m.name || "?").slice(0, 18), firma: String(m.firma || "").slice(0, 26), look: m.look })); this.net.send({ t: "willkommen", hub: S.hub, stufe: S.stufe, leute: this.liste(), env: this.env(), bl: K.boerse(W).map((q) => this.packen(q)), hl: this.halleStand() }, false, von); this.net.send({ t: "leute", l: this.liste() }, false, null, von);
      this.blIds = new Set(K.boerse(W).map((q) => q.id)); this.sag(fmt(t("mpDa"), { n: m.name })); this.gong(); this.stS = null; this.neu();
    }
    else if (m.t === "willkommen" && !H) {
      const h = m.leute[0]; this.wirt = { hub: m.hub, stufe: m.stufe, name: h.name, firma: h.firma }; this.leuteRein(m.leute); this.envGast = m.env; this.blGast = m.bl.map((q) => this.auspacken(q)); K.NETZ.gast = { liste: () => this.blGast.filter((q) => q.bis > Date.now()) }; this.phase = "lobby"; this.uhr(); const kf = this.kf; this.hlZ = m.hl; if (kf) { kf.merken(); kf.weg = true; const app = kf.fl.app; kf.neuStart({ halle: true }); app.toast(fmt(t("mpWillk"), { f: h.firma }), 6000); }
    }
    else if (m.t === "leute" && !H) { this.leuteRein(m.l); this.neu(); }
    else if (m.t === "env" && !H) { this.envGast = m.e; this.envSetzen(); }
    else if (m.t === "hub" && !H && this.wirt) { this.wirt.stufe = m.stufe; if (this.kf) this.kf.wirtHalle(); }
    else if (m.t === "bl" && !H) { const w = new Set(m.weg); this.blGast = this.blGast.filter((q) => !w.has(q.id)).concat(m.neu.map((q) => this.auspacken(q))); if (this.kf) this.kf.mpListe(); }
    else if (m.t === "will" && H) { const L = K.boerse(this.kf ? this.kf.W : null), q = L.find((x) => x.id === m.id); if (q) K.boerseWeg(q.id); this.net.send({ t: "darf", id: m.id, ok: !!q }, false, von); this.boerseTeilen(); if (this.kf) this.kf.mpListe(); }
    else if (m.t === "darf" && !H && this.frage && this.frage.id === m.id) { const f = this.frage; this.frage = null; clearTimeout(f.to); f.res(m.ok); }
  }
  leuteRein(l) { const da = new Set(); l.forEach((q) => { if (q.id === this.net.myId) return; da.add(q.id); const A = this.leute.get(q.id); if (A) Object.assign(A, { name: q.name, firma: q.firma }); else this.leute.set(q.id, new Anderer(q.id, { name: q.name, firma: q.firma, look: q.look })); }); this.leute.forEach((A, id) => { if (!da.has(id)) { A.weg(); this.leute.delete(id); } }); }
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
  // ---------- Hangar des Hosts: Tor, Tür, Licht ----------
  halle() { return this.kf ? this.kf.halle : null; }
  halleStand() { const o = this.kf ? this.kf.halle : null; return o ? [o.e._torZ ? 1 : 0, o.e._tuerZ ? 1 : 0, o.e._licht ? 1 : 0] : null; }
  halleRein(m) { if (!m.h) return; this.hlZ = m.h; const o = this.halle(); if (!o) return; o.e._torZ = m.h[0]; o.e._tuerZ = m.h[1]; o.e._licht = !!m.h[2]; this.hlS = m.h.join(); }
  // ---------- an den laufenden Flug hängen ----------
  anKF(kf) { this.kf = kf; this.hlS = null; this.stS = null; if (this.phase === "lobby" && this.host) this.net.send({ t: "hub", stufe: K.karriere().stufe }); }
  abKF(kf) { if (this.kf === kf) { if (this.mf.halter) { this.mf.sende({ k: "raus" }); this.mf.epAlt = this.mf.ep; this.mf.leeren(); } this.kf = null; this.leute.forEach((A) => { if (A.pl) { A.pl.dispose(); A.pl = null; } A.schild.remove(); A.tonWeg(); }); } }
  /* nach dem Aufbau des Flugs */
  bereit() { if (!this.an) return; if (this.gast) this.envSetzen(); if (this.hlZ) { this.halleRein({ h: this.hlZ }); const o = this.halle(); if (o) { o.e._tor = o.e._torZ; o.e._tuer = o.e._tuerZ; } } }   /* Umbau: Tor, Tür und Licht bleiben, wie sie waren */
  /* Namensschilder: nach der Kamera, sonst hinken sie ein Bild hinterher */
  namen(fl) { if (!this.an || !this.kf) return; fl.eng.camera.updateMatrixWorld(); this.leute.forEach((A) => A.namen(fl)); }
  /* Geglättete Uhr: läuft im Bildtakt wie die Physik und folgt der echten Uhr langsam. Mit der echten Uhr allein ruckelt das andere Flugzeug */
  glatt(dt) { const n = performance.now() / 1000; this.sz = (this.sz || 0) + dt; const d = n - this.sz; this.sz = Math.abs(d) > 0.25 ? n : this.sz + d * 0.03; }
  /* jedes Bild (aus KarriereFlug.update, auch bei offenem Menü) */
  tick(dt) {
    if (!this.an || !this.kf) return; const fl = this.kf.fl; this.glatt(dt); this.leute.forEach((A) => A.bild(dt, fl)); if (!this.voll) return; this.mf.tick(dt); if (!this.kf || !this.an) return;
    this.zT += dt; if (this.zT >= 1 / HZ_Z) { this.zT = Math.min(this.zT - 1 / HZ_Z, 0.05); this.net.send(this.zustand(fl), true); }
    this.tT += dt; if (this.tT > 0.2) { this.tT = 0; const h = this.halleStand(), s = h && h.join(); if (s && this.hlS != null && s !== this.hlS) this.net.send({ t: "hl", h: h }); this.hlS = s; if (h) this.hlZ = h; if (this.host) { const e = JSON.stringify(this.env()); if (this.envS != null && e !== this.envS) this.net.send({ t: "env", e: this.env() }); this.envS = e; } }
  }
  zustand(fl) {
    const f = this.kf.f, o = { t: "z", T: Math.round(this.sz * 1e4) / 1e4 };
    if (this.mf.co) { if (this.mf.park) Object.assign(o, this.mf.park); o.m = 1; return o; }   /* v0.53: Co-Pilot: nur das eigene, abgestellte Flugzeug */
    if (f && !fl.leer) { const L = fl.legs; o.y = f.typ; o.p = [r2(fl.p.x), r2(fl.p.y), r2(fl.p.z)]; o.q = fl.q.toArray().map(r5); o.v = [r2(fl.v.x), r2(fl.v.y), r2(fl.v.z)]; o.f = (fl.air ? 1 : 0) | (fl.fuel > 0 && !fl.motorAus && !fl.crashed ? 2 : 0) | (fl.crashed ? 4 : 0); const nl = L.findIndex((q, i) => fl.P.legs[i].nose); o.s = [fl.n, fl.flaps, fl.sb, fl.gear, fl.ailS || 0, fl.elvS || 0, fl.rudS || 0, fl.doorT || 0, nl >= 0 ? L[nl].steer || 0 : 0].map(r3); o.c = L.map((q) => r3(q.c)); if (fl.lk.s.length) o.l = fl.lk.s.map(r2); }
    const Z = fl.fuss; if (Z.an && Z.pl) { const p = Z.pl; o.g = [r2(p.p.x), r2(p.p.y), r2(p.p.z), r3(p.face), r2(p.speed), (p.sit ? 1 : 0) | (p.onGround ? 0 : 2)]; } return o;
  }
  status() { if (!this.voll || !this.kf) return; const fl = this.kf.fl, S = K.karriere(), m = S.auftrag, f = this.kf.f, o = { t: "st", k: this.mf.co ? "Co" : fl.crashed ? "Abst" : fl.fuss.lap ? "Lap" : fl.fuss.an ? "Fuss" : fl.air ? "Luft" : "Bod", f: this.mf.co ? K.typ(this.mf.mit.typ).name : f && !fl.leer ? K.typ(f.typ).name : "", a: m ? [m.a, m.b, m.st >= 2 ? 1 : 0] : null, r: Math.round(S.rep) }, s = JSON.stringify(o); if (s !== this.stS) { this.stS = s; this.net.send(o); } }
  gong() { const c = audioCtx(); if (!c) return; [660, 880].forEach((h, i) => { const o = c.createOscillator(), g = c.createGain(), a = c.currentTime + i * 0.13; o.frequency.value = h; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.09, a + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, a + 0.5); o.connect(g); g.connect(masterOut(c)); o.start(a); o.stop(a + 0.55); }); }
  // ---------- Platz für Flugzeuge ----------
  /* Wer steht mit dem Flugzeug in der Halle? */
  inHalle(e) { let r = null; if (this.an) this.leute.forEach((A) => { if (!r && A.drin(e)) r = A; }); return r; }
  /* steht ein fremdes Flugzeug im Tor der Halle o? */
  imTor(o, fuss) { let r = null; if (this.an) this.leute.forEach((A) => { if (!r && A.P && A.typ && Math.hypot(A.p.x - o.e.x, A.p.z - o.e.z) < 160 && A.p.y < o.e.y + 30 && fuss.imTor.call({ fl: { leer: false, hull: A.hull, M: A.M, q: A.q, p: A.p } }, o)) r = A; }); return r; }
  frei(x, z, r) { let ok = true; this.leute.forEach((A) => { if (A.P && A.typ && Math.hypot(A.p.x - x, A.p.z - z) < A.R + r) ok = false; }); return ok; }
  /* Platz beim Host für das Flugzeug f des Gasts. art = "halle" | "platz". Gibt { ort } oder { err: Text } */
  ortBeimHost(art, f) {
    const kf = this.kf, w = this.gast; if (!kf || !w || !f) return { err: t("mpGastK") }; const T = K.typ(f.typ), e = kf.halle.e, ort = { w: "lage", ap: w.hub, map: kf.W.name, p: [e.x, e.y, e.z], hdg: 0, luft: false, gast: 1 };
    if (art === "halle") { if (!passt(HG[HG_LISTE[w.stufe]], T.B, T.L, T.H)) return { err: t("mpGr") }; const A = this.inHalle(e); if (A) return { err: fmt(t("mpBel"), { n: A.name }) }; ort.soll = "halle"; }
    else { const F = K.info(kf.W, w.hub), L = F ? F.park.map((p, i) => ({ p: p, i: i, d: Math.hypot(p.end.x - e.x, p.end.z - e.z) })).sort((a, b) => a.d - b.d) : [], P = L.find((q) => this.frei(q.p.end.x - q.p.u.x * T.L / 2, q.p.end.z - q.p.u.z * T.L / 2, T.B / 2)); if (P) ort.soll = P.i; else if (this.inHalle(e) == null && this.frei(e.x + Math.sin((e.a || 0) * Math.PI / 180) * T.L, e.z + Math.cos((e.a || 0) * Math.PI / 180) * T.L, T.B / 2)) ort.soll = "vor"; else return { err: t("mpKeinP") }; }
    return { ort: ort };
  }
  /* Flugzeug f (sonst das aktive) zum Host holen. art = "halle" | "platz" | "auto" (v0.52.1: Hangar, wenn frei, sonst Parkplatz). Gibt einen Fehlertext zurück oder null */
  holen(art, f, start) {
    const kf = this.kf, S = K.karriere(); f = f || K.aktiv(); if (!kf || !this.gast || !f) return t("mpGastK"); if (this.bleibt()) return t("mpEauf");
    let q = this.ortBeimHost(art === "platz" ? "platz" : "halle", f); const warum = q.err; if (!q.ort && art === "auto") q = this.ortBeimHost("platz", f); if (!q.ort) return q.err;
    const c = f.ort.w === "lage" && !f.ort.gast ? K.holKosten(kf.W, f) : 0; if (S.geld < c) return t("mpGeld"); if (!kf.weg && !start) kf.merken(); const alt = K.aktiv(); K.stellen(f); if (alt && alt !== f && alt.ort.w === "lage" && alt.ort.gast) alt.ort = { w: "lager" }; f.ort = q.ort; if (c) K.buchen("hol", -c, K.typ(f.typ).name); K.sichern();
    kf.weg = true; const app = kf.fl.app; kf.neuStart(start || { halle: true }); const x = fmt(t(q.ort.soll === "halle" ? "mpDaH" : "mpDaP"), { n: this.gast.name }); setTimeout(() => app.toast(x + (art === "auto" && q.ort.soll !== "halle" ? " " + warum.split(". ")[0].replace(/\.$/, "") + "." : ""), 7000), 900); return null;
  }
  /* v0.52.1: Knöpfe zum Holen, in jedem Reiter des Laptops, solange das Flugzeug des Gasts zu Hause steht */
  holKnoepfe(f) { return '<button class="ef-pri" data-mph="halle" data-mpi="' + f.id + '">' + t("mpInH") + '</button><button data-mph="platz" data-mpi="' + f.id + '">' + t("mpAufP") + "</button>"; }
  zuHause(f) { return !!(this.gast && f && f.ort.w !== "lage"); }
  hinweis(tablet) { const f = K.aktiv(); return tablet || !this.zuHause(f) ? "" : '<section class="ef-lkarte ef-lakt"><h3>' + fmt(t("mpHolT"), { n: esc(K.typ(f.typ).name) }) + "</h3><p>" + fmt(t("mpHolX"), { n: esc(this.wirt.name) }) + '</p><div class="ef-lbtn">' + this.holKnoepfe(f) + "</div></section>"; }
  heim() { const kf = this.kf, f = K.aktiv(); if (!kf || !f || this.bleibt()) return; kf.merken(); K.stellen(f); kf.weg = true; kf.neuStart({ sitz: true, tab: "mp" }); }
  // ---------- Reiter im Laptop ----------
  html(tablet) {
    const S = K.karriere(), kf = this.kf, W = kf.W; let h = ""; const err = this.fehler ? '<p class="ef-senote">' + esc(this.fehler) + "</p>" : "";
    if (this.phase === "aus") {
      if (tablet) return '<section class="ef-lkarte"><h3>' + t("mpT") + "</h3><p>" + t("mpInfo") + "</p></section>";
      h += '<section class="ef-lkarte"><p>' + t("mpInfo") + "</p>" + err + '</section><div class="ef-lzwei"><section class="ef-lkarte"><h3>' + t("mpHost") + "</h3><p>" + t("mpHostT") + '</p><div class="ef-lbtn"><button class="ef-pri" data-mp="host">' + t("mpHost") + '</button></div></section><section class="ef-lkarte"><h3>' + t("mpJoin") + "</h3><p>" + t("mpJoinT") + '</p><form class="ef-lcode" data-mpf><input type="text" autocomplete="off" spellcheck="false" maxlength="7" placeholder="ABC123" data-mpc aria-label="' + t("mpCode") + '" value="' + esc(this.eing || "") + '"><button class="ef-pri">' + t("mpJoinB") + "</button></form></section></div>";
      const T = this.test; return h + '<section class="ef-lkarte"><h3>' + t("mpTest") + "</h3>" + (T ? "<p" + (T.ok === false ? ' class="ef-senote"' : "") + ">" + esc(T.x) + "</p>" : "") + '<div class="ef-lbtn"><button data-mp="test"' + (T && T.an ? " disabled" : "") + ">" + t("mpTest") + "</button></div></section>";
    }
    if (this.phase === "verb") return '<section class="ef-lkarte ef-lakt"><h3>' + esc(this.text || "") + '</h3><div class="ef-lbtn"><button data-mp="ab">' + t("mpCancel") + "</button></div></section>";
    if (this.host) { const q = this.net.stand(); h += '<section class="ef-lkarte ef-lakt"><h3>' + t("mpCode") + '</h3><div class="ef-mpcode">' + esc(this.code) + '</div><p class="ef-dim">' + (q.auf ? fmt(t("mpOn"), { a: q.auf, b: q.von }) : t("mpOff")) + '</p><div class="ef-lbtn"><button data-mp="copy">' + t("mpCopy") + "</button>" + (tablet ? "" : '<button data-mp="raus" data-ja="' + t("mpSicher") + '">' + t("mpEnd") + "</button>") + "</div></section>"; }
    else if (!this.mf.co) h += this.gastKarte(tablet);
    h += this.mf.html(tablet); if (tablet && kf.fl.fuss.an && !drinnen(kf.halle.e, kf.fl.fuss.pl.p.x, kf.fl.fuss.pl.p.z)) h += '<div class="ef-lbtn"><button data-mf="heim">' + t("mfHeim") + "</button></div>";
    const nm = (id) => esc(K.apName(W, id)), fl = kf.fl, zeile = (n, firma, st, du, wirt) => '<div class="ef-lz ef-mpz"><div><b>' + esc(n) + "</b>" + (wirt ? ' <sup class="ef-hub">' + t("mpHostK") + "</sup>" : "") + "<small>" + esc(firma) + (du ? " · " + t("mpDu") : "") + "</small></div><div><b>" + (st.k ? t("mpSt" + st.k) : "") + (st.f ? " · " + esc(st.f) : "") + "</b><small>" + (st.a ? nm(st.a[0]) + " → " + nm(st.a[1]) : t("mpKeinA")) + "</small></div></div>", m = S.auftrag;
    h += '<section class="ef-lkarte"><h3>' + t("mpLeute") + "</h3>" + zeile(S.name, S.firma, { k: this.mf.co ? "Co" : fl.fuss.lap ? "Lap" : fl.air ? "Luft" : "Bod", f: kf.f && !fl.leer ? K.typ(kf.f.typ).name : "", a: m ? [m.a, m.b] : null }, true, this.host); this.leute.forEach((A, id) => { h += zeile(A.name, A.firma, performance.now() - A.zuletzt > 5000 ? { k: "Hint", a: A.st.a } : A.st, false, !this.host && id === this.net.hostId); }); if (!this.leute.size) h += '<p class="ef-dim">' + t("mpWart") + "</p>"; return h + "</section>";
  }
  gastKarte(tablet) {
    const w = this.wirt, kf = this.kf, f = K.aktiv(), hier = f && f.ort.w === "lage"; return '<section class="ef-lkarte ef-lakt"><h3>' + fmt(t("mpGastT"), { f: esc(w.firma), a: esc(K.apName(kf.W, w.hub)) }) + "</h3><p>" + (!f ? t("mpGastK") : hier ? fmt(t("mpGastD"), { n: esc(K.typ(f.typ).name) }) : t("mpGastZ")) + "</p>" + (this.fehler ? '<p class="ef-senote">' + esc(this.fehler) + "</p>" : "") + '<div class="ef-lbtn">' + (tablet ? "" : (f && !hier ? this.holKnoepfe(f) : hier && !this.bleibt() ? '<button data-mp="heim">' + t("mpHeimF") + "</button>" : "") + '<button data-mp="raus" data-ja="' + t("mpSicher") + '">' + t("mpLeave") + "</button>") + "</div></section>";
  }
  klick(a, wurzel) {
    if (a === "host") this.hosten(); else if (a === "ab") { this.schluss(); this.fehler = ""; this.neu(); } else if (a === "raus") this.verlassen(); else if (a === "copy") { try { navigator.clipboard.writeText(this.code); } catch (e) {} this.sag(t("mpCopied")); }
    else if (a === "heim") this.heim();
    else if (a === "test") { this.test = { an: true, x: t("mpTestL") }; this.neu(); const z = {}; netzTest((k, s, x) => { z[k] = s + (x ? " " + x : ""); }).then((E) => { const ok = E.probe === "ok" || E.probeU === "ok"; this.test = { ok: ok, x: ok ? t("mpTestG") : E.webrtc === "nein" ? t("mpErtc") : fmt(t("mpTestN"), { x: Object.keys(z).map((k) => k.replace("m:", "") + " " + z[k]).join(" · ") }) }; this.neu(); }); }
  }
}
export const MP = new Multiplayer();
export const MP_CSS = MF_CSS + `
.ef-mpn{position:absolute;left:0;top:0;z-index:3;pointer-events:none;text-align:center;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(8,12,20,.95),0 0 2px #080C14;font:700 14px system-ui,sans-serif;line-height:1.2}.ef-mpn[hidden]{display:none}.ef-mpn small{display:block;font-weight:600;font-size:11px;color:#EFC9B2}
.ef-mpcode{font:800 40px/1.1 ui-monospace,monospace;letter-spacing:.18em;color:#EFAE8B;margin:4px 0 6px;user-select:all}.ef-mpz{padding:7px 0;border-top:1px solid #263247}.ef-mpz>div:last-child{text-align:right}.ef-root .ef-lcode input[data-mpc]{text-transform:uppercase;width:150px!important}.ef-mpleiste{position:absolute;left:14px;top:14px;z-index:8;background:rgba(22,30,43,.88);border:1px solid rgba(166,180,198,.14);border-radius:14px;padding:7px 13px;color:#C9DAE8;font-size:13px;pointer-events:none}.ef-mpleiste b{color:#fff}.ef-laptop .ef-mpleiste{display:none}.ef-lbd{display:inline-block;margin-left:6px;padding:0 6px;border-radius:8px;background:#29415A;color:#BFD9EC;font-size:11px;font-weight:700}
`;
void schild;
