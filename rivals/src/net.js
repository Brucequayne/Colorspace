// ===== net.js · Online spielen mit Einladungscode =====
// Verbindung direkt zwischen den Spielern (WebRTC-Datenkanäle). Nur zum Finden braucht es einen Vermittler: den freien,
// öffentlichen PeerJS-Server (0.peerjs.com). Darüber laufen nur die Verbindungsdaten (Angebot, Antwort, Netzwerk-Kandidaten),
// keine Spieldaten. Wer die Lobby erstellt, ist der Host: er entscheidet über Treffer, Punkte und Spawns und leitet die Bewegungen
// der anderen weiter (Stern: alle Gäste ↔ Host).
// Einladungscode: 6 Zeichen. Host-Kennung beim Vermittler = PREFIX + Code, Gäste = PREFIX + Code + "-" + Zufall.
// Grenzen: ohne eigenen TURN-Server klappt die Verbindung in manchen Netzen nicht (z. B. strenge Firmen-/Uni-Netze, manche Mobilfunknetze).
export const NET = { host: "0.peerjs.com", port: 443, path: "/", key: "peerjs", secure: true, prefix: "csrivals-v1-" };
export const ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }, { urls: "stun:global.stun.twilio.com:3478" }];
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newCode() { let s = ""; const a = new Uint32Array(6); crypto.getRandomValues(a); for (let i = 0; i < 6; i++) s += ALPHA[a[i] % ALPHA.length]; return s; }
export function cleanCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); }
const rnd = (n) => { let s = ""; const a = new Uint32Array(n); crypto.getRandomValues(a); for (let i = 0; i < n; i++) s += "abcdefghijklmnopqrstuvwxyz0123456789"[a[i] % 36]; return s; };

// ---------- Vermittler (PeerJS-Server-Protokoll: OPEN, OFFER, ANSWER, CANDIDATE, LEAVE, EXPIRE, HEARTBEAT) ----------
class Signal {
  constructor(id) { this.id = id; this.ws = null; this.on = null; this.hb = 0; this.open = false; }
  connect() {
    return new Promise((res, rej) => {
      const C = NET, url = (C.secure ? "wss://" : "ws://") + C.host + ":" + C.port + C.path + "peerjs?key=" + C.key + "&id=" + encodeURIComponent(this.id) + "&token=" + rnd(12) + "&version=1.5.4";
      let done = false; const fail = (e) => { if (!done) { done = true; rej(e); } };
      try { this.ws = new WebSocket(url); } catch (e) { fail(e); return; }
      const to = setTimeout(() => fail(new Error("timeout")), 9000);
      this.ws.onmessage = (ev) => {
        let m = null; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.type === "OPEN") { clearTimeout(to); this.open = true; done = true; res(); return; }
        if (m.type === "ID-TAKEN") { clearTimeout(to); fail(new Error("taken")); return; }
        if (m.type === "ERROR" && !done) { clearTimeout(to); fail(new Error((m.payload && m.payload.msg) || "error")); return; }
        if (this.on) this.on(m);
      };
      this.ws.onerror = () => { clearTimeout(to); fail(new Error("ws")); };
      this.ws.onclose = () => { this.open = false; clearInterval(this.hb); if (!done) { clearTimeout(to); fail(new Error("closed")); } if (this.onClose) this.onClose(); };
      this.hb = setInterval(() => this.raw({ type: "HEARTBEAT" }), 5000);
    });
  }
  raw(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  send(type, dst, payload) { this.raw({ type: type, dst: dst, payload: payload }); }
  close() { clearInterval(this.hb); if (this.ws) { try { this.ws.close(); } catch (e) {} } this.ws = null; }
}

// ---------- Eine Verbindung zu einem anderen Spieler (zwei Kanäle: zuverlässig "r", schnell "u") ----------
class Link {
  constructor(sess, remote, offer) {
    this.s = sess; this.remote = remote; this.r = null; this.u = null; this.ready = false; this.chunks = {}; this.pending = [];
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = (e) => { if (e.candidate) sess.sig.send("CANDIDATE", remote, { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate, type: "data", connectionId: "rv" }); };
    pc.onconnectionstatechange = () => { const st = pc.connectionState; if (st === "failed" || st === "closed" || (st === "disconnected" && this.ready)) this.dropSoon(st); };
    if (offer) {
      this.setup(pc.createDataChannel("r", { ordered: true }), "r"); this.setup(pc.createDataChannel("u", { ordered: false, maxRetransmits: 0 }), "u");
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => sess.sig.send("OFFER", remote, { sdp: pc.localDescription.toJSON(), type: "data", connectionId: "rv" })).catch((e) => this.fail(e));
    } else pc.ondatachannel = (e) => this.setup(e.channel, e.channel.label);
  }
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
    try {
      await this.pc.setRemoteDescription(sdp);
      if (sdp.type === "offer") { const a = await this.pc.createAnswer(); await this.pc.setLocalDescription(a); this.s.sig.send("ANSWER", this.remote, { sdp: this.pc.localDescription.toJSON(), type: "data", connectionId: "rv" }); }
      this.pending.forEach((c) => this.pc.addIceCandidate(c).catch(() => {})); this.pending = [];
    } catch (e) { this.fail(e); }
  }
  cand(c) { if (!c) return; if (this.pc.remoteDescription) this.pc.addIceCandidate(c).catch(() => {}); else this.pending.push(c); }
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
  dropSoon(why) { if (this.dead) return; clearTimeout(this.dt); this.dt = setTimeout(() => { if (this.pc.connectionState === "connected" && why === "disconnected") return; this.close(); this.s.linkClosed(this, why); }, why === "disconnected" ? 4000 : 50); }
  close() { this.dead = true; try { this.pc.close(); } catch (e) {} }
}

// ---------- Sitzung ----------
// Ereignisse: onPeer(link, joined), onMsg(fromId, msg), onStatus(text-key), onProgress(k)
export class NetSession {
  constructor(isHost, code, name) {
    this.isHost = isHost; this.code = code; this.name = name; this.links = new Map(); this.handlers = {}; this.closed = false;
    this.myId = isHost ? NET.prefix + code : NET.prefix + code + "-" + rnd(6);
    this.hostId = NET.prefix + code; this.sig = new Signal(this.myId);
  }
  on(k, f) { this.handlers[k] = f; return this; }
  emit(k, a, b, c) { const f = this.handlers[k]; if (f) f(a, b, c); }
  static async host(name) {
    for (let tries = 0; tries < 3; tries++) {
      const s = new NetSession(true, newCode(), name);
      try { await s.start(); return s; } catch (e) { s.close(); if (String(e.message) !== "taken") throw e; }
    }
    throw new Error("taken");
  }
  static async join(code, name) { const s = new NetSession(false, cleanCode(code), name); await s.start(); s.connectHost(); return s; }
  async start() {
    this.sig.on = (m) => this.signal(m);
    this.sig.onClose = () => { if (!this.closed) this.emit("status", "sigLost"); };
    await this.sig.connect();
  }
  connectHost() {
    const L = new Link(this, this.hostId, true); this.links.set(this.hostId, L);
    this.joinTimer = setTimeout(() => { if (!L.ready && !this.closed) this.emit("status", "joinTimeout"); }, 15000);
  }
  signal(m) {
    const src = m.src, P = m.payload || {};
    if (m.type === "OFFER" && this.isHost) { let L = this.links.get(src); if (L) { L.close(); this.links.delete(src); } L = new Link(this, src, false); this.links.set(src, L); L.remoteDesc(P.sdp); }
    else if (m.type === "ANSWER") { const L = this.links.get(src); if (L) L.remoteDesc(P.sdp); }
    else if (m.type === "CANDIDATE") { const L = this.links.get(src); if (L) L.cand(P.candidate); }
    else if (m.type === "EXPIRE" && !this.isHost) this.emit("status", "noHost");
    else if (m.type === "LEAVE") { const L = this.links.get(src); if (L) { L.close(); this.linkClosed(L, "leave"); } }
  }
  linkOpen(L) { clearTimeout(this.joinTimer); this.emit("peer", L.remote, true); }
  linkClosed(L, why) { if (this.links.get(L.remote) === L) { this.links.delete(L.remote); this.emit("peer", L.remote, false, why); } }
  recv(L, m) { this.emit("msg", L.remote, m); }
  progress(L, k) { this.emit("progress", k); }
  // Gast: an den Host. Host: an alle (außer except) oder an einen (to)
  send(m, fast, to, except) {
    if (!this.isHost) { const L = this.links.get(this.hostId); return L ? L.send(m, fast) : false; }
    if (to) { const L = this.links.get(to); return L ? L.send(m, fast) : false; }
    this.links.forEach((L, id) => { if (id !== except && L.ready) L.send(m, fast); });
    return true;
  }
  peers() { return Array.from(this.links.values()).filter((L) => L.ready).map((L) => L.remote); }
  close() {
    this.closed = true; clearTimeout(this.joinTimer);
    this.links.forEach((L) => { try { this.sig.send("LEAVE", L.remote, {}); } catch (e) {} L.close(); }); this.links.clear();
    this.sig.close();
  }
}
