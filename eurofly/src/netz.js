// ===== netz.js · Online-Verbindung mit Einladungscode (seit v0.52, gleiche Technik wie rivals/src/net.js) =====
// Änderungen an der Verbindungstechnik in beiden Dateien machen. Was die Spieler sich schicken, steht in multiplayer.js.
// Verbindung direkt zwischen den Spielern (WebRTC-Datenkanäle). Zum Finden braucht es Vermittler: Darüber laufen nur die
// Verbindungsdaten (Angebot, Antwort, Netzwerk-Kandidaten), verschlüsselt mit einem Schlüssel aus dem Einladungscode, keine Spieldaten.
// Mehrere Vermittler gleichzeitig (PeerJS und drei öffentliche MQTT-Server). Einer reicht, fällt einer aus, macht es nichts.
// Verliert ein Rechner die Verbindung zu einem Vermittler, verbindet er sich von selbst neu, der Code bleibt gültig.
// Klappt keine direkte Verbindung (z. B. Handynetz), geht es über einen Umweg-Server (TURN).
// Wer die Lobby erstellt, ist der Host. Er leitet die Nachrichten der anderen weiter (Stern: alle Gäste ↔ Host).
// netzTest() = Verbindungstest im Menü. Für Tests lassen sich NET und ICE über window.EFNET ersetzen.
const X = (typeof window !== "undefined" && window.EFNET) || {};
export const NET = Object.assign({ prefix: "cseurofly-v1-", mittler: [
  { art: "peer", n: "PeerJS", url: "wss://0.peerjs.com:443/peerjs" },
  { art: "mqtt", n: "EMQX", url: "wss://broker.emqx.io:8084/mqtt" },
  { art: "mqtt", n: "HiveMQ", url: "wss://broker.hivemq.com:8884/mqtt" },
  { art: "mqtt", n: "Eclipse", url: "wss://mqtt.eclipseprojects.io:443/mqtt" }
] }, X.NET || {});
export const ICE = X.ICE || [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:eu-0.turn.peerjs.com:3478?transport=tcp", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" }
];
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newCode() { let s = ""; const a = new Uint32Array(6); crypto.getRandomValues(a); for (let i = 0; i < 6; i++) s += ALPHA[a[i] % ALPHA.length]; return s; }
export function cleanCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); }
const rnd = (n) => { let s = ""; const a = new Uint32Array(n); crypto.getRandomValues(a); for (let i = 0; i < n; i++) s += "abcdefghijklmnopqrstuvwxyz0123456789"[a[i] % 36]; return s; };
const TE = new TextEncoder(), TD = new TextDecoder();
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* Aus dem Code: Raum (Name beim Vermittler, der Code selbst taucht dort nicht auf) und Schlüssel */
async function raumVon(code) {
  const k = await crypto.subtle.importKey("raw", TE.encode(NET.prefix + code), "PBKDF2", false, ["deriveBits"]);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: TE.encode("cs-eurofly"), iterations: 60000 }, k, 512));
  return { raum: Array.from(b.subarray(0, 12), (x) => x.toString(16).padStart(2, "0")).join(""), key: await crypto.subtle.importKey("raw", b.subarray(32, 64), "AES-GCM", false, ["encrypt", "decrypt"]) };
}

// ---------- Vermittler ----------
/* Grundlage: verbindet sich mit wachsendem Abstand immer wieder neu. auf = gerade erreichbar */
class Mittler {
  constructor(o, raum, id, on) { this.o = o; this.n = o.n; this.raum = raum; this.id = id; this.on = on; this.auf = false; this.zu = false; this.wart = 1000; this.ms = null; this.fehler = ""; this.verb(); }
  verb() {
    if (this.zu) return; clearTimeout(this.neu); clearTimeout(this.to); const t0 = performance.now(); let ws; this.fehler = "";
    try { ws = this.ws = this.oeffnen(); } catch (e) { this.aus("url"); return; }
    ws.binaryType = "arraybuffer"; this.to = setTimeout(() => { if (!this.auf && this.ws === ws) { this.fehler = "Zeit"; try { ws.close(); } catch (e) {} this.aus("Zeit"); } }, 9000);
    this.bereit = () => { if (this.auf || this.ws !== ws) return; clearTimeout(this.to); this.auf = true; this.wart = 1000; this.ms = Math.round(performance.now() - t0); this.hb = setInterval(() => this.puls(), this.takt); this.on("auf", this); };
    ws.onopen = () => this.start(); ws.onmessage = (e) => { if (this.ws === ws) this.rein(e.data); }; ws.onclose = () => { if (this.ws === ws) this.aus(this.fehler || "zu"); };
  }
  aus(why) { clearTimeout(this.to); clearInterval(this.hb); const war = this.auf; this.auf = false; this.ws = null; this.fehler = why; if (this.zu) return; this.on(war ? "weg" : "fehl", this); this.neu = setTimeout(() => this.verb(), this.wart); this.wart = Math.min(15000, this.wart * 1.8); }
  /* Tab wieder sichtbar oder Internet zurück: nicht auf den nächsten Versuch warten */
  wecken() { if (this.zu) return; if (!this.ws) { this.wart = 1000; this.verb(); } else if (this.auf) this.puls(); }
  schick(d) { try { if (this.ws && this.ws.readyState === 1) { this.ws.send(d); return true; } } catch (e) {} return false; }
  close() { this.zu = true; clearTimeout(this.neu); clearTimeout(this.to); clearInterval(this.hb); const w = this.ws; this.ws = null; this.auf = false; if (w) try { w.close(); } catch (e) {} }
}
/* PeerJS-Server (Protokoll: OPEN, OFFER, LEAVE, EXPIRE, HEARTBEAT). Das Kennwort bleibt gleich, damit man seine Kennung nach einem Abbruch zurückbekommt */
class PeerMittler extends Mittler {
  get takt() { return 5000; }
  name(id) { return NET.prefix + this.raum + "-" + id; }
  oeffnen() { this.tok = this.tok || rnd(12); return new WebSocket(this.o.url + "?key=peerjs&id=" + encodeURIComponent(this.name(this.id)) + "&token=" + this.tok + "&version=1.5.5"); }
  start() {}
  puls() { this.schick('{"type":"HEARTBEAT"}'); }
  rein(d) { let m = null; try { m = JSON.parse(d); } catch (e) { return; } if (m.type === "OPEN") this.bereit(); else if (m.type === "ID-TAKEN" || m.type === "ERROR") { this.fehler = m.type; try { this.ws.close(); } catch (e) {} } else if (m.type === "OFFER" && m.payload && m.payload.z) this.on("msg", this, m.payload.z); }
  senden(dst, z) { return this.auf && this.schick(JSON.stringify({ type: "OFFER", dst: this.name(dst), payload: { z: z } })); }
}
/* MQTT 3.1.1 über WebSocket, nur was hier gebraucht wird: anmelden, ein Thema abonnieren, senden, Lebenszeichen */
class MqttMittler extends Mittler {
  get takt() { return 30000; }
  thema(id) { return "colorspace/ef1/" + this.raum + "/" + id; }
  oeffnen() { this.buf = new Uint8Array(0); return new WebSocket(this.o.url, "mqtt"); }
  static str(s) { const b = TE.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  paket(kopf, teile) { let n = 0; teile.forEach((q) => { n += q.length; }); const L = []; let r = n; do { let b = r % 128; r = Math.floor(r / 128); if (r) b |= 128; L.push(b); } while (r); const o = new Uint8Array(1 + L.length + n); o[0] = kopf; o.set(L, 1); let p = 1 + L.length; teile.forEach((q) => { o.set(q, p); p += q.length; }); return this.schick(o); }
  start() { this.paket(0x10, [MqttMittler.str("MQTT"), [4, 2, 0, 180], MqttMittler.str("cs" + rnd(18))]); }   /* 180 s Lebenszeichen: auch ein gebremster Tab im Hintergrund (1 Takt je Minute) bleibt angemeldet */
  puls() { this.schick(new Uint8Array([0xC0, 0])); }
  rein(d) {
    const a = new Uint8Array(d), b = new Uint8Array(this.buf.length + a.length); b.set(this.buf); b.set(a, this.buf.length); let p = 0;
    for (;;) { let n = 0, m = 1, q = p + 1, ok = false; while (q < b.length && q < p + 5) { const x = b[q++]; n += (x & 127) * m; m *= 128; if (!(x & 128)) { ok = true; break; } } if (!ok || q + n > b.length) break; this.eins(b[p] >> 4, b[p] & 15, b.subarray(q, q + n)); p = q + n; } this.buf = b.slice(p);
  }
  eins(typ, fl, b) {
    if (typ === 2) { if (b[1]) { this.fehler = "abgelehnt " + b[1]; try { this.ws.close(); } catch (e) {} return; } this.paket(0x82, [[0, 1], MqttMittler.str(this.thema(this.id)), [0]]); }
    else if (typ === 9) { if (b[2] === 128) { this.fehler = "abgelehnt"; try { this.ws.close(); } catch (e) {} } else this.bereit(); }
    else if (typ === 3) { const n = b[0] * 256 + b[1]; this.on("msg", this, TD.decode(b.subarray(2 + n + (fl & 6 ? 2 : 0)))); }
  }
  senden(dst, z) { return this.auf && this.paket(0x30, [MqttMittler.str(this.thema(dst)), TE.encode(z)]); }
}

/* v0.24.1: Blockiert dieser Browser WebRTC (Opera mit VPN oder „Disable non-proxied UDP“, manche Werbeblocker)? Dann findet er keinen einzigen Verbindungsweg, nicht einmal zu sich selbst */
export function webrtcGeht() {
  return new Promise((res) => { let pc = null; const ende = (v) => { clearTimeout(to); try { pc && pc.close(); } catch (e) {} res(v); }, to = setTimeout(() => ende(false), 4000); try { pc = new RTCPeerConnection({ iceServers: ICE }); } catch (e) { clearTimeout(to); res(false); return; } pc.createDataChannel("x"); pc.onicecandidate = (e) => { if (e.candidate && e.candidate.candidate) ende(true); }; pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => ende(false)); });
}
/* Alle Vermittler zusammen: sendet über jeden, der erreichbar ist, und wirft doppelte Nachrichten weg */
class Signal {
  constructor(code, id) { this.code = code; this.id = id; this.M = []; this.on = null; this.gesehen = new Set(); this.zu = false; }
  async connect() {
    if (!(typeof crypto !== "undefined" && crypto.subtle)) throw new Error("https"); const R = await raumVon(this.code); this.key = R.key; if (this.zu) throw new Error("zu");
    this.wach = () => { if (document.visibilityState !== "hidden") this.M.forEach((m) => m.wecken()); }; document.addEventListener("visibilitychange", this.wach); window.addEventListener("online", this.wach);
    await new Promise((res, rej) => {
      const n = NET.mittler.length, fehl = new Set(), to = setTimeout(() => rej(new Error("ws")), 10000);
      const ev = (k, m, d) => {
        if (k === "msg") { this.rein(d, m); return; } if (this.zu) return; if (this.onStand) this.onStand(this.stand()); if (k === "auf") { clearTimeout(to); res(); } else if (k === "fehl") { fehl.add(m.n); if (fehl.size >= n) { clearTimeout(to); rej(new Error("ws")); } } };
      this.M = NET.mittler.map((o) => new (o.art === "peer" ? PeerMittler : MqttMittler)(o, R.raum, this.id, ev));
    });
  }
  stand() { return { auf: this.M.filter((m) => m.auf).length, von: this.M.length, l: this.M.map((m) => ({ n: m.n, auf: m.auf, ms: m.ms, fehler: m.fehler })) }; }
  async send(dst, m) {
    m.i = rnd(8); m.s = this.id; const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, this.key, TE.encode(JSON.stringify(m)))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); const z = b64(o); this.M.forEach((q) => q.senden(dst, z));
  }
  async rein(z, von) {
    let m = null; try { const u = un64(z); m = JSON.parse(TD.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, this.key, u.subarray(12)))); } catch (e) { return; }
    if (this.zu || !m || !m.s || m.s === this.id || this.gesehen.has(m.i)) return; this.gesehen.add(m.i); if (this.gesehen.size > 600) this.gesehen = new Set(Array.from(this.gesehen).slice(-300)); this.ueber = von.n; if (this.on) this.on(m);
  }
  close() { this.zu = true; if (this.wach) { document.removeEventListener("visibilitychange", this.wach); window.removeEventListener("online", this.wach); } setTimeout(() => this.M.forEach((m) => m.close()), 250); }   /* kurz warten: die Abmeldung soll noch raus */
}

// ---------- Eine Verbindung zu einem anderen Spieler (zwei Kanäle: zuverlässig "r", schnell "u") ----------
class Link {
  constructor(sess, remote, offer, cid) {
    this.s = sess; this.remote = remote; this.cid = cid || rnd(6); this.r = null; this.u = null; this.ready = false; this.chunks = {}; this.pending = []; this.arten = {};
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE, iceTransportPolicy: sess.nurRelay ? "relay" : "all" });
    pc.onicecandidate = (e) => { if (!e.candidate) return; const a = / typ (\w+)/.exec(e.candidate.candidate || ""); if (a) this.arten[a[1]] = 1; sess.sig.send(remote, { k: "cand", c: this.cid, p: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.onconnectionstatechange = () => { const st = pc.connectionState; if (st === "failed" || st === "closed" || (st === "disconnected" && this.ready)) this.dropSoon(st); };
    if (offer) {
      this.setup(pc.createDataChannel("r", { ordered: true }), "r"); this.setup(pc.createDataChannel("u", { ordered: false, maxRetransmits: 0 }), "u");
      /* Angebot wiederholen, bis der Host antwortet: der verbindet sich vielleicht gerade neu mit seinem Vermittler */
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => { const los = () => { if (this.dead || this.antwort) return; this.melden("offer"); this.wdh = setTimeout(los, 2500); }; los(); }).catch((e) => this.fail(e));
    } else pc.ondatachannel = (e) => this.setup(e.channel, e.channel.label);
  }
  melden(k) { const d = this.pc.localDescription; if (d) this.s.sig.send(this.remote, { k: k, c: this.cid, p: { type: d.type, sdp: d.sdp } }); }
  setup(ch, k) {
    this[k] = ch; ch.binaryType = "arraybuffer";
    ch.onopen = () => { if (this.r && this.r.readyState === "open" && this.u && this.u.readyState === "open" && !this.ready) { this.ready = true; this.s.linkOpen(this); } };
    ch.onmessage = (e) => { let m = null; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.t === "~") return this.chunk(m); this.s.recv(this, m); };
    ch.onclose = () => this.dropSoon("closed");
  }
  chunk(m) {
    const C = this.chunks[m.id] || (this.chunks[m.id] = { n: m.n, got: 0, parts: [] });
    if (C.parts[m.i] == null) { C.parts[m.i] = m.d; C.got++; }
    if (m.p != null) this.s.progress(this, C.got / C.n);
    if (C.got === C.n) { delete this.chunks[m.id]; let o = null; try { o = JSON.parse(C.parts.join("")); } catch (e) { return; } this.s.recv(this, o); }
  }
  async remoteDesc(sdp) {
    if (this.antwort) return; this.antwort = true; clearTimeout(this.wdh);
    try {
      await this.pc.setRemoteDescription(sdp);
      if (sdp.type === "offer") { const a = await this.pc.createAnswer(); await this.pc.setLocalDescription(a); this.melden("answer"); }
      this.pending.forEach((c) => this.pc.addIceCandidate(c).catch(() => {})); this.pending = []; this.da = true;
    } catch (e) { this.fail(e); }
  }
  cand(c) { if (!c) return; if (this.da) this.pc.addIceCandidate(c).catch(() => {}); else this.pending.push(c); }
  /* Weg der Verbindung: "direkt" oder "umweg" */
  async weg() { try { const S = await this.pc.getStats(); let P = null; S.forEach((q) => { if (q.type === "candidate-pair" && q.state === "succeeded" && (q.nominated || q.selected) && (!P || q.bytesSent > P.bytesSent)) P = q; }); if (!P) return ""; const a = S.get(P.localCandidateId), b = S.get(P.remoteCandidateId); return (a && a.candidateType === "relay") || (b && b.candidateType === "relay") ? "umweg" : "direkt"; } catch (e) { return ""; } }
  send(m, fast) {
    const ch = fast ? this.u : this.r; if (!ch || ch.readyState !== "open") return false;
    const s = JSON.stringify(m);
    if (s.length <= 15000 || fast) { try { ch.send(s); } catch (e) { return false; } return true; }
    // große Nachricht (Map): in Stücke, langsam genug, dass der Puffer nicht überläuft
    const id = rnd(6), n = Math.ceil(s.length / 15000), parts = []; for (let i = 0; i < n; i++) parts.push(s.slice(i * 15000, (i + 1) * 15000));
    let i = 0; const pump = () => { while (i < n && ch.readyState === "open" && ch.bufferedAmount < 1000000) { ch.send(JSON.stringify({ t: "~", id: id, i: i, n: n, d: parts[i], p: i % 8 === 0 ? 1 : null })); i++; } if (i < n && ch.readyState === "open") setTimeout(pump, 30); };
    pump(); return true;
  }
  fail(e) { this.dropSoon("fail"); }
  dropSoon(why) { if (this.dead) return; clearTimeout(this.dt); this.dt = setTimeout(() => { if (this.pc.connectionState === "connected" && why === "disconnected") return; this.close(); this.s.linkClosed(this, why); }, why === "disconnected" ? 6000 : 50); }
  close() { this.dead = true; clearTimeout(this.wdh); clearTimeout(this.dt); try { this.pc.close(); } catch (e) {} }
}

// ---------- Sitzung ----------
// Ereignisse: "peer" (id, da, warum), "msg" (von, Nachricht), "progress" (Anteil), "stand" ({ auf, von, l }: Vermittler),
// "status": "suche" (Angebot unterwegs), "gefunden" (Host hat geantwortet), "noHost" (keine Antwort), "blockiert" (Host da, aber kein Weg zu ihm)
const HOST = "host", T_HOST = 16000, T_WEG = 14000, VERSUCHE = 2;
export class NetSession {
  constructor(isHost, code, name, o) {
    this.isHost = isHost; this.code = code; this.name = name; this.links = new Map(); this.handlers = {}; this.closed = false; this.nurRelay = !!(o && o.nurRelay);
    this.myId = isHost ? HOST : "g" + rnd(9); this.hostId = HOST; this.sig = new Signal(code, this.myId); this.versuch = 0;
  }
  on(k, f) { this.handlers[k] = f; return this; }
  emit(k, a, b, c) { const f = this.handlers[k]; if (f) f(a, b, c); }
  static async host(name, o) { const s = new NetSession(true, (o && o.code) || newCode(), name, o); try { await s.start(); return s; } catch (e) { s.close(); throw e; } }
  static async join(code, name, o) { const s = new NetSession(false, cleanCode(code), name, o); try { await s.start(); } catch (e) { s.close(); throw e; } setTimeout(() => { if (!s.closed) s.connectHost(); }, 0); return s; }
  async start() { if (!(await webrtcGeht())) throw new Error("webrtc"); this.weg0 = () => this.links.forEach((L) => { try { L.pc.close(); } catch (e) {} }); window.addEventListener("pagehide", this.weg0);   /* Tab zu: die anderen merken es sofort */
    this.sig.on = (m) => this.signal(m); this.sig.onStand = (q) => { if (!this.closed) this.emit("stand", q); }; await this.sig.connect(); }
  stand() { return this.sig.stand(); }
  connectHost() {
    this.versuch++; const L = new Link(this, this.hostId, true); this.links.set(this.hostId, L); if (this.versuch === 1) this.emit("status", "suche");
    clearTimeout(this.joinTimer); this.joinTimer = setTimeout(() => { if (this.closed || L.ready || this.links.get(this.hostId) !== L) return; if (!L.antwort) { this.links.delete(this.hostId); L.close(); this.emit("status", "noHost"); } }, T_HOST);
  }
  /* Host hat geantwortet, aber es kommt keine Verbindung zustande: einmal ganz neu versuchen, dann aufgeben */
  nochmal(L) { if (this.closed || L.ready || this.links.get(this.hostId) !== L) return; clearTimeout(this.wegTimer); this.arten = L.arten; this.links.delete(this.hostId); L.close(); if (this.versuch < VERSUCHE) this.connectHost(); else this.emit("status", "blockiert"); }
  signal(m) {
    const src = m.s, L = this.links.get(src);
    if (m.k === "offer" && this.isHost) {
      if (L && L.cid === m.c) { if (L.da) L.melden("answer"); return; }   /* Wiederholung: Antwort ging verloren */
      if (L) { const war = L.ready; L.close(); this.links.delete(src); if (war) this.emit("peer", src, false, "neu"); } const N = new Link(this, src, false, m.c); this.links.set(src, N); const S = this.frueh && this.frueh[src + m.c]; if (S) { N.pending = S; delete this.frueh[src + m.c]; } N.remoteDesc(m.p);
    } else if (m.k === "answer" && !this.isHost) { if (L && L.cid === m.c && !L.antwort) { this.emit("status", "gefunden"); L.remoteDesc(m.p); clearTimeout(this.wegTimer); this.wegTimer = setTimeout(() => this.nochmal(L), T_WEG); } }
    else if (m.k === "cand") { if (L && L.cid === m.c) L.cand(m.p); else if (this.isHost) { const F = this.frueh || (this.frueh = {}); if (Object.keys(F).length < 40) (F[src + m.c] || (F[src + m.c] = [])).push(m.p); } }
    else if (m.k === "bye" && L && L.cid === m.c) { L.close(); this.linkClosed(L, "leave"); }
  }
  linkOpen(L) { clearTimeout(this.joinTimer); clearTimeout(this.wegTimer); this.emit("peer", L.remote, true); }
  linkClosed(L, why) { if (this.links.get(L.remote) !== L) return; if (!this.isHost && !L.ready) { this.nochmal(L); return; } this.links.delete(L.remote); this.emit("peer", L.remote, false, why); }
  recv(L, m) { this.emit("msg", L.remote, m); }
  progress(L, k) { this.emit("progress", k); }
  async weg() { for (const L of this.links.values()) if (L.ready) return L.weg(); return ""; }
  // Gast: an den Host. Host: an alle (außer except) oder an einen (to)
  send(m, fast, to, except) {
    if (!this.isHost) { const L = this.links.get(this.hostId); return L ? L.send(m, fast) : false; }
    if (to) { const L = this.links.get(to); return L ? L.send(m, fast) : false; }
    this.links.forEach((L, id) => { if (id !== except && L.ready) L.send(m, fast); });
    return true;
  }
  peers() { return Array.from(this.links.values()).filter((L) => L.ready).map((L) => L.remote); }
  close() {
    this.closed = true; clearTimeout(this.joinTimer); clearTimeout(this.wegTimer);
    if (this.weg0) window.removeEventListener("pagehide", this.weg0);
    this.links.forEach((L) => { if (this.sig.key) this.sig.send(L.remote, { k: "bye", c: L.cid }); L.close(); }); this.links.clear();
    this.sig.close();
  }
}

// ---------- Verbindungstest ----------
/* on(Schlüssel, Zustand, Text): Zustand "lauf" | "ok" | "nein". Schlüssel: Name des Vermittlers, "ip", "umweg", "probe", "probeU" */
export async function netzTest(on) {
  const E = {}, setz = (k, z, x) => { E[k] = z; on(k, z, x || ""); };
  setz("webrtc", "lauf"); NET.mittler.forEach((m) => setz("m:" + m.n, "lauf")); ["ip", "umweg", "probe", "probeU"].forEach((k) => setz(k, "lauf"));
  const vermittler = async () => { const s = new Signal(newCode(), "t" + rnd(5)); const seh = (st) => st.l.forEach((q) => { if (q.auf) setz("m:" + q.n, "ok", q.ms + " ms"); }); s.onStand = seh; await s.connect().catch(() => {}); await new Promise((r) => { const t0 = Date.now(), f = () => (s.M.length && s.M.every((m) => m.auf) || Date.now() - t0 > 8000 ? r() : setTimeout(f, 200)); f(); }); s.stand().l.forEach((q) => { if (!q.auf) setz("m:" + q.n, "nein", q.fehler); }); if (!s.M.length) NET.mittler.forEach((m) => setz("m:" + m.n, "nein", "https")); s.close(); };
  const kandidat = (relay) => new Promise((res) => { let pc; const ende = (v) => { clearTimeout(to); try { pc.close(); } catch (e) {} res(v); }, to = setTimeout(() => ende(null), 9000); try { pc = new RTCPeerConnection({ iceServers: ICE, iceTransportPolicy: relay ? "relay" : "all" }); } catch (e) { res(null); return; } pc.createDataChannel("x"); pc.onicecandidate = (e) => { if (!e.candidate) return; const a = / typ (\w+)/.exec(e.candidate.candidate); if (a && a[1] === (relay ? "relay" : "srflx")) ende(a[1]); }; pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => ende(null)); });
  /* Probe-Lobby: Host und Gast in diesem Tab, über die echten Vermittler */
  const probe = async (relay) => { let H = null, G = null; const t0 = performance.now(); try { H = await NetSession.host("a", { nurRelay: relay }); G = await NetSession.join(H.code, "b", { nurRelay: relay }); const r = await new Promise((res) => { const to = setTimeout(() => res("Zeit"), 24000), e = (v) => { clearTimeout(to); res(v); }; H.on("msg", (von, m) => { if (m.t === "p") H.send({ t: "q" }, false, von); }); G.on("peer", (id, da) => { if (da) G.send({ t: "p" }); }); G.on("msg", (von, m) => { if (m.t === "q") e(""); }); G.on("status", (k) => { if (k === "noHost" || k === "blockiert") e(k); }); }); return { ok: !r, x: r || Math.round(performance.now() - t0) + " ms" }; } catch (e) { return { ok: false, x: String(e.message || e) }; } finally { if (G) G.close(); if (H) H.close(); } };
  setz("webrtc", (await webrtcGeht()) ? "ok" : "nein"); await Promise.all([vermittler(), kandidat(false).then((v) => setz("ip", v ? "ok" : "nein")), kandidat(true).then((v) => setz("umweg", v ? "ok" : "nein"))]);
  { const r = await probe(false); setz("probe", r.ok ? "ok" : "nein", r.x); } if (E.umweg === "ok") { const r = await probe(true); setz("probeU", r.ok ? "ok" : "nein", r.x); } else setz("probeU", "nein", "-"); return E;
}
