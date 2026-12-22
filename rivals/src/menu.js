// ===== menu.js · Hauptmenü: Spielen, Loadout, Training, Einstellungen (+ oben rechts versteckt: Editoren mit Zugangscode) =====
// Hintergrund vorerst schwarz (später Level-Abschnitte). Spielen → Modus (FFA) → Lobby erstellen (Einladungscode) oder beitreten.
import { t, addTexts, L2, el, esc, store, KEYS, DEV_CODE, RIV, clamp } from "riv/core.js";
import { MODES, COLORS } from "riv/match.js";
import { NetSession, cleanCode } from "riv/net.js";
import { weaponList, weaponById, STATS, derive } from "riv/weapons.js";
import { MAPS } from "riv/maps.js";

addTexts({
  tPlay: L2("Spielen", "Play"), tLoadout: L2("Loadout", "Loadout"), tTrain: L2("Training", "Training"), tSet: L2("Einstellungen", "Settings"), tDev: L2("Editor", "Editor"),
  mMode: L2("Spielmodus", "Game mode"), mMore: L2("Weitere Modi folgen", "More modes coming"), mCreate: L2("Lobby erstellen", "Create lobby"), mJoin: L2("Beitreten", "Join"), mCode: L2("Einladungscode", "Invite code"),
  mName: L2("Dein Name", "Your name"), mMap: L2("Map", "Map"), mScore: L2("Punktelimit", "Score limit"), mTime: L2("Zeitlimit", "Time limit"), mMin: L2("Min.", "min"),
  mStart: L2("Spiel starten", "Start game"), mLeave: L2("Lobby verlassen", "Leave lobby"), mCopy: L2("Kopieren", "Copy"), mCopied: L2("Code kopiert", "Code copied"), mWaitHost: L2("Warte, bis der Host startet …", "Waiting for the host to start …"),
  mPlayers: L2("Spieler", "Players"), mHost: L2("Host", "Host"), mConn: L2("Verbinde …", "Connecting …"), mErrSig: L2("Der Vermittlungs-Server ist nicht erreichbar. Internet prüfen und nochmal versuchen.", "The matchmaking server can't be reached. Check your internet and try again."),
  mErrJoin: L2("Keine Lobby mit diesem Code gefunden – oder die Verbindung wird vom Netzwerk blockiert.", "No lobby with this code – or the connection is blocked by the network."), mBadCode: L2("Der Code hat 6 Zeichen.", "The code has 6 characters."),
  mMapLoad: L2("Map wird geladen … {p} %", "Loading map … {p} %"), mBack: L2("Zurück zu Color Space", "Back to Color Space"), mShare: L2("Schick deinen Freunden den Code. Sie öffnen The Rivals → Spielen → Free for All → Beitreten.", "Send your friends the code. They open The Rivals → Play → Free for All → Join."),
  lPrimary: L2("Primärwaffe", "Primary"), lSecondary: L2("Sekundärwaffe", "Secondary"), lDmg: L2("Schaden", "Damage"), lRpm: L2("Feuerrate", "Fire rate"), lMag: L2("Magazin", "Magazine"), lMode: L2("Modus", "Mode"),
  lAuto: L2("Automatisch", "Automatic"), lSemi: L2("Einzelschuss", "Semi-auto"), lOne: L2("Einhändig: volles Klettern", "One-handed: full climbing"), lTwo: L2("Zweihändig: kein Klettern", "Two-handed: no climbing"),
  trStart: L2("Training starten", "Start training"), trBots: L2("Ziel-Dummies", "Target dummies"), trMove: L2("Dummies bewegen sich", "Dummies move"), trInfo: L2("Offline üben: Bewegung, Waffen, Map. Esc → Pause, Style-Editor, Replay.", "Practise offline: movement, weapons, map. Esc → pause, style editor, replay."),
  sSens: L2("Mausempfindlichkeit", "Mouse sensitivity"), sAds: L2("Empfindlichkeit im Visier", "Aim-down-sights sensitivity"), sInv: L2("Maus Y umkehren", "Invert mouse Y"), sFov: L2("Sichtfeld (horizontal)", "Field of view (horizontal)"),
  sVol: L2("Lautstärke", "Volume"), sScale: L2("Auflösung", "Resolution"), sShadow: L2("Schatten", "Shadows"), sStyle: L2("Spiel-Look (Style) im Spiel", "Game look (style) in game"), sSpeed: L2("Tempo-Anzeige (zum Einstellen der Bewegung)", "Speed readout (for tuning movement)"),
  sOn: L2("An", "On"), sOff: L2("Aus", "Off"),
  dCode: L2("Zugangscode", "Access code"), dWrong: L2("Falscher Code", "Wrong code"), dOpen: L2("Öffnen", "Open"), dMap: L2("Map-Editor", "Map editor"), dShots: L2("Schuss-Ersteller", "Shot creator"), dWeapon: L2("Waffen-Editor", "Weapon editor"), dReplay: L2("Replay-Editor", "Replay editor"),
  dInfo: L2("Werkzeuge zum Bauen: Maps (Formen, Gelände, Böden, Licht, Volumen, Backen), Waffen-Werte, Replays mit Style-Editor.", "Building tools: maps (shapes, terrain, floors, lights, volumes, baking), weapon stats, replays with style editor."),
  mFoot: L2("Version {v} · Grundgerüst · Platzhalter-Figur und -Waffen", "Version {v} · foundation · placeholder character and weapons")
});

export class Menu {
  constructor(app, o) {
    this.app = app; this.o = o || {}; this.S = app.settings;
    this.tab = this.o.tab || store.get(KEYS.ui, {}).tab || "play"; this.sub = null; this.lobby = null;
    app.world.helpers.visible = false;
    this.root = el("div", "rv-menu",
      '<div class="rv-mtop"><h1>THE <b>RIVALS</b></h1><nav>' + ["play", "loadout", "train", "set"].map((k) => '<button data-tab="' + k + '">' + t({ play: "tPlay", loadout: "tLoadout", train: "tTrain", set: "tSet" }[k]) + "</button>").join("") + '</nav>' +
      '<button class="rv-devtab" data-tab="dev" title="' + t("tDev") + '">' + t("tDev") + '</button></div><div class="rv-mbody" id="rv-mbody"></div>' +
      '<div class="rv-mfoot"><a href="#">← ' + t("mBack") + "</a><span>" + t("mFoot").replace("{v}", RIV.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.root.addEventListener("input", (e) => this.input(e));
    this.root.addEventListener("change", (e) => this.input(e, true));
    this.root.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "rv-dcode") this.tryCode(); if (e.key === "Enter" && e.target.id === "rv-jcode") this.join(); e.stopPropagation(); });
    this.setTab(this.tab);
  }
  $(s) { return this.root.querySelector(s); }
  setTab(k) {
    if (k === "dev" && store.raw(KEYS.dev) !== DEV_CODE) { this.tab = "dev"; }
    this.tab = k; if (k !== "dev") { const u = store.get(KEYS.ui, {}); u.tab = k; store.set(KEYS.ui, u); }
    this.root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === k)));
    this.render();
  }
  render() {
    const b = this.$("#rv-mbody"), k = this.tab, S = this.S;
    if (k === "play") b.innerHTML = this.lobby ? this.lobbyHtml() : this.sub === "ffa" ? this.ffaHtml() : this.modesHtml();
    else if (k === "loadout") b.innerHTML = this.loadoutHtml();
    else if (k === "train") b.innerHTML = '<div class="rv-card"><h2>' + t("tTrain") + "</h2><p>" + t("trInfo") + "</p>" + this.mapSel("trmap", store.get(KEYS.ui, {}).trmap) +
      this.rng("trBots", "bots", 0, 8, 1, store.get(KEYS.ui, {}).bots == null ? 4 : store.get(KEYS.ui, {}).bots, "") +
      '<label class="rv-chk"><input type="checkbox" data-ui="botsMove"' + (store.get(KEYS.ui, {}).botsMove !== false ? " checked" : "") + "> " + t("trMove") + "</label>" +
      '<button class="rv-pri rv-big" data-m="train">' + t("trStart") + "</button></div>";
    else if (k === "set") b.innerHTML = '<div class="rv-card rv-set"><h2>' + t("tSet") + "</h2>" +
      '<label class="rv-l">' + t("mName") + '</label><input type="text" maxlength="16" data-set="name" value="' + esc(S.name) + '">' +
      this.rng("sSens", "sens", 0.1, 4, 0.05, S.sens, "") + this.rng("sAds", "adsSens", 0.2, 1.5, 0.05, S.adsSens, "") + this.rng("sFov", "fov", 80, 120, 1, S.fov, "°") + this.rng("sVol", "vol", 0, 1, 0.05, S.vol, "") +
      this.seg("sInv", "invert", [[false, "sOff"], [true, "sOn"]]) + '<p class="rv-dim">' + (RIV.lang === "en" ? "Resolution, shadows, light, colours and reflections: Graphics tweaker (in game: Esc → Graphics, in the map editor: top bar)." : "Auflösung, Schatten, Licht, Farben und Reflexionen: Grafik-Tweaker (im Spiel: Esc → Grafik, im Map-Editor: obere Leiste).") + "</p>" +
      this.seg("sStyle", "style", [[true, "sOn"], [false, "sOff"]]) + this.seg("sSpeed", "showSpeed", [[false, "sOff"], [true, "sOn"]]) + "</div>";
    else if (k === "dev") b.innerHTML = store.raw(KEYS.dev) === DEV_CODE ? '<div class="rv-card"><h2>' + t("tDev") + "</h2><p>" + t("dInfo") + '</p><div class="rv-col"><button class="rv-pri rv-big" data-m="editor">' + t("dMap") + '</button><button class="rv-big" data-m="weaponed">' + t("dWeapon") + '</button><button class="rv-big" data-m="shots">' + t("dShots") + '</button><button class="rv-big" data-m="replay">' + t("dReplay") + "</button></div></div>"
      : '<div class="rv-card"><h2>' + t("tDev") + '</h2><label class="rv-l">' + t("dCode") + '</label><div class="rv-row"><input type="password" inputmode="numeric" id="rv-dcode" autocomplete="off"><button data-m="code">' + t("dOpen") + '</button></div><p id="rv-dmsg" class="rv-err"></p></div>';
  }
  rng(lab, k, a, b, st, v, u) { return '<label class="rv-l">' + t(lab) + ' <em data-out="' + k + '">' + (+v).toFixed(st < 1 ? (st < 0.1 ? 2 : 1) : 0) + u + '</em></label><input type="range" data-rng="' + k + '" data-u="' + u + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + v + '">'; }
  seg(lab, k, opts) { const s = this.S; return '<label class="rv-l">' + t(lab) + '</label><div class="rv-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + (/^s[A-Z]/.test(o[1]) ? t(o[1]) : o[1]) + "</button>").join("") + "</div>"; }
  mapSel(k, cur) {
    const L = this.app.mapList(); cur = cur || L[0].id;
    return '<label class="rv-l">' + t("mMap") + '</label><div class="rv-maps">' + L.map((m) => '<button data-map="' + k + '" data-v="' + m.id + '" aria-pressed="' + (m.id === cur) + '"><b>' + esc(m.n) + "</b>" + (m.d ? "<small>" + esc(m.d) + "</small>" : "") + "</button>").join("") + "</div>";
  }
  modesHtml() {
    return '<div class="rv-card"><h2>' + t("mMode") + '</h2><div class="rv-modes">' + MODES.map((m) => '<button class="rv-mode" data-sub="' + m.id + '"><b>' + (RIV.lang === "en" ? m.en : m.de) + "</b><span>" + (RIV.lang === "en" ? m.d[1] : m.d[0]) + "</span></button>").join("") +
      '<div class="rv-mode rv-soon"><b>…</b><span>' + t("mMore") + "</span></div></div></div>";
  }
  ffaHtml() {
    const u = store.get(KEYS.ui, {});
    return '<div class="rv-card rv-two"><div><h2>Free for All</h2><label class="rv-l">' + t("mName") + '</label><input type="text" maxlength="16" data-set="name" value="' + esc(this.S.name) + '">' +
      this.mapSel("onmap", u.onmap) + this.rng("mScore", "score", 5, 50, 1, u.score || 20, "") + this.rng("mTime", "time", 3, 20, 1, u.time || 10, " " + t("mMin")) +
      '<button class="rv-pri rv-big" data-m="host">' + t("mCreate") + '</button></div><div><h2>' + t("mJoin") + '</h2><label class="rv-l">' + t("mCode") + '</label><input type="text" id="rv-jcode" class="rv-code" maxlength="7" autocomplete="off" spellcheck="false" placeholder="ABC123">' +
      '<button class="rv-big" data-m="join">' + t("mJoin") + '</button><p class="rv-err" id="rv-jmsg"></p><button class="rv-link" data-sub="">← ' + t("mMode") + "</button></div></div>";
  }
  lobbyHtml() {
    const L = this.lobby, host = L.net && L.net.isHost;
    if (L.wait) return '<div class="rv-card"><h2>' + esc(L.wait) + "</h2><p class=\"rv-err\">" + esc(L.err || "") + "</p>" + (L.err ? '<button data-m="leave">' + t("mLeave") + "</button>" : "") + "</div>";
    return '<div class="rv-card"><h2>Free for All · ' + t("mPlayers") + " " + L.players.length + "</h2>" + (host ? '<label class="rv-l">' + t("mCode") + '</label><div class="rv-row"><div class="rv-bigcode" id="rv-bigcode">' + esc(L.net.code) + '</div><button data-m="copy">' + t("mCopy") + "</button></div><p>" + t("mShare") + "</p>" : "") +
      '<ul class="rv-plist">' + L.players.map((p) => '<li><i style="background:' + esc(p.color) + '"></i>' + esc(p.name) + (p.host ? " <em>" + t("mHost") + "</em>" : "") + "</li>").join("") + "</ul>" +
      "<p>" + esc(L.mapName || "") + "</p>" + (host ? '<button class="rv-pri rv-big" data-m="start">' + t("mStart") + "</button>" : "<p>" + (L.prog != null ? t("mMapLoad").replace("{p}", Math.round(L.prog * 100)) : t("mWaitHost")) + "</p>") + '<button data-m="leave">' + t("mLeave") + "</button></div>";
  }
  loadoutHtml() {
    const W = weaponList(), lo = Object.assign({ primary: "smg", secondary: "pistol" }, store.get(KEYS.loadout, {}));
    const card = (slot, lab) => {
      const w = weaponById(lo[slot], W), D = derive(w);
      return '<div class="rv-card"><h2>' + t(lab) + '</h2><div class="rv-wsel">' + W.map((x) => '<button data-lo="' + slot + '" data-v="' + x.id + '" aria-pressed="' + (x.id === w.id) + '">' + esc(x.name) + "</button>").join("") + "</div>" +
        STATS.map((s) => '<div class="rv-stat"><span>' + (RIV.lang === "en" ? s.en : s.de) + '</span><div><i style="width:' + w[s.k] + '%"></i></div><b>' + w[s.k] + "</b></div>").join("") +
        '<div class="rv-wfacts"><span>' + t("lDmg") + " <b>" + w.dmg + "</b></span><span>" + t("lRpm") + " <b>" + w.rpm + "</b></span><span>" + t("lMag") + " <b>" + w.mag + "</b></span><span>" + t("lMode") + " <b>" + t(w.mode === "auto" ? "lAuto" : "lSemi") + "</b></span></div>" +
        '<p class="rv-dim">' + t(w.oneHand ? "lOne" : "lTwo") + " · " + Math.round(D.moveK * 100) + " % Tempo</p></div>";
    };
    return '<div class="rv-two">' + card("primary", "lPrimary") + card("secondary", "lSecondary") + "</div>";
  }
  click(e) {
    const b = e.target.closest("button,a"); if (!b) return;
    if (b.tagName === "A") return;
    const S = this.S, ui = store.get(KEYS.ui, {});
    if (b.dataset.tab) { if (this.lobby && b.dataset.tab !== "play") return; this.setTab(b.dataset.tab); return; }
    if (b.dataset.sub != null) { this.sub = b.dataset.sub || null; this.render(); return; }
    if (b.dataset.map) { ui[b.dataset.map] = b.dataset.v; store.set(KEYS.ui, ui); this.render(); return; }
    if (b.dataset.lo) { const lo = Object.assign({ primary: "smg", secondary: "pistol" }, store.get(KEYS.loadout, {})); lo[b.dataset.lo] = b.dataset.v; store.set(KEYS.loadout, lo); this.render(); return; }
    if (b.dataset.set) {
      const k = b.dataset.set, raw = b.dataset.v, v = raw === "true" ? true : raw === "false" ? false : isNaN(+raw) ? raw : +raw;
      S[k] = v; this.app.saveSettings(); this.render(); return;
    }
    const m = b.dataset.m;
    if (m === "train") { const id = ui.trmap || this.app.mapList()[0].id; this.app.startGame({ kind: "training", map: id, bots: ui.bots == null ? 4 : ui.bots }); }
    else if (m === "code") this.tryCode();
    else if (m === "editor" || m === "weaponed" || m === "replay") this.app.go(m);
    else if (m === "shots") this.app.go("weaponed", { mode: "sound" });
    else if (m === "host") this.host();
    else if (m === "join") this.join();
    else if (m === "leave") this.leaveLobby();
    else if (m === "copy") { try { navigator.clipboard.writeText(this.lobby.net.code); } catch (x) {} this.app.toast(t("mCopied")); }
    else if (m === "start") this.startOnline();
  }
  input(e, done) {
    const r = e.target, S = this.S;
    if (r.dataset.rng) {
      const k = r.dataset.rng, v = +r.value, out = this.$('[data-out="' + k + '"]'); if (out) out.textContent = v.toFixed(+r.step < 1 ? (+r.step < 0.1 ? 2 : 1) : 0) + r.dataset.u;
      if (k in S) { S[k] = v; this.app.saveSettings(); } else { const ui = store.get(KEYS.ui, {}); ui[k] = v; store.set(KEYS.ui, ui); }
      return;
    }
    if (r.dataset.set === "name") { S.name = r.value.trim().slice(0, 16) || "Spieler"; if (done) this.app.saveSettings(); return; }
    if (r.dataset.ui) { const ui = store.get(KEYS.ui, {}); ui[r.dataset.ui] = r.checked; store.set(KEYS.ui, ui); }
    if (r.id === "rv-jcode") { const c = cleanCode(r.value); if (c !== r.value) r.value = c; }
  }
  tryCode() {
    const v = this.$("#rv-dcode").value.trim();
    if (v === DEV_CODE) { store.setRaw(KEYS.dev, DEV_CODE); this.render(); } else this.$("#rv-dmsg").textContent = t("dWrong");
  }
  // ---------- Lobby ----------
  async host() {
    const ui = store.get(KEYS.ui, {});
    this.lobby = { wait: t("mConn"), players: [] }; this.render();
    try {
      const net = await NetSession.host(this.S.name);
      const mid = ui.onmap || this.app.mapList()[0].id, mi = this.app.mapList().find((x) => x.id === mid) || this.app.mapList()[0];
      this.lobby = { net: net, players: [{ id: net.myId, name: this.S.name, color: COLORS[0], host: true }], mapId: mi.id, mapName: mi.n, rules: { scoreLimit: ui.score || 20, timeLimit: (ui.time || 10) * 60 } };
      this.wireHost(net); this.render();
    } catch (err) { this.lobby = { wait: t("mConn"), err: t("mErrSig"), players: [] }; this.render(); }
  }
  wireHost(net) {
    net.on("peer", (id, joined) => { if (!joined && this.lobby) { this.lobby.players = this.lobby.players.filter((p) => p.id !== id); this.pushLobby(); this.render(); } });
    net.on("msg", (from, m) => {
      if (m.t === "hello" && this.lobby) {
        const used = this.lobby.players.map((p) => p.color), col = COLORS.find((c) => used.indexOf(c) < 0) || COLORS[this.lobby.players.length % COLORS.length];
        if (!this.lobby.players.find((p) => p.id === from)) this.lobby.players.push({ id: from, name: String(m.name || "?").slice(0, 16), color: col });
        this.pushLobby(); this.render();
      }
    });
  }
  pushLobby() { const L = this.lobby; if (!L || !L.net) return; L.net.send({ t: "lobby", players: L.players, map: L.mapName }); }
  async join() {
    const code = cleanCode(this.$("#rv-jcode") ? this.$("#rv-jcode").value : ""); if (code.length !== 6) { const m = this.$("#rv-jmsg"); if (m) m.textContent = t("mBadCode"); return; }
    this.lobby = { wait: t("mConn"), players: [] }; this.render();
    let net = null;
    try { net = await NetSession.join(code, this.S.name); } catch (err) { this.lobby = { wait: t("mConn"), err: t("mErrSig"), players: [] }; this.render(); return; }
    this.lobby.net = net;
    net.on("status", (k) => { if (!this.lobby || this.lobby.net !== net || !this.lobby.wait) return; if (k === "noHost" || k === "joinTimeout") { this.lobby.err = t("mErrJoin"); this.render(); } });
    net.on("peer", (id, joined) => { if (!this.lobby || this.lobby.net !== net) return; if (joined && id === net.hostId) { net.send({ t: "hello", name: this.S.name, v: RIV.VERSION }); this.lobby.wait = null; this.render(); } else if (!joined && id === net.hostId) { this.lobby = { wait: t("mConn"), err: t("mErrJoin"), players: [] }; this.render(); } });
    net.on("progress", (k) => { if (this.lobby) { this.lobby.prog = k; this.render(); } });
    net.on("msg", (from, m) => {
      if (!this.lobby || this.lobby.net !== net) return;
      if (m.t === "lobby") { this.lobby.players = m.players; this.lobby.mapName = m.map; this.render(); }
      else if (m.t === "start") this.app.startOnline(net, m);
    });
  }
  async startOnline() {
    const L = this.lobby, net = L.net;
    const map = await this.app.mapData(L.mapId);
    const msg = { t: "start", map: map && map.__ref ? { ref: map.__ref } : map, rules: L.rules, players: L.players };
    net.send(msg);
    this.app.startOnline(net, msg, map);
  }
  leaveLobby() { if (this.lobby && this.lobby.net) this.lobby.net.close(); this.lobby = null; this.render(); }
  key(e) { if (e.code === "Escape" && this.lobby) return false; return false; }
  update(dt) {
    const cam = this.app.engine.camera; cam.position.set(0, 1e4, 0); cam.lookAt(0, 0, 1);
  }
  dispose(keepNet) { if (this.lobby && this.lobby.net && !this.keepNet) this.lobby.net.close(); this.root.remove(); }
}
