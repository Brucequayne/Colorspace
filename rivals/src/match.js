// ===== match.js · Spielregeln: Free for All (jeder gegen jeden) =====
// Läuft nur beim Host (bzw. lokal im Training). Ereignisse gehen über play.js an alle Gäste.
// Punkte: Abschuss +1. Ende: Punktelimit oder Zeitlimit. Wiederbelebung nach RESPAWN Sekunden am Spawn, der am weitesten von den lebenden Gegnern weg ist.
export const MODES = [{ id: "ffa", de: "Free for All", en: "Free for All", d: ["Jeder gegen jeden. Wer zuerst das Punktelimit erreicht, gewinnt.", "Everyone against everyone. First to the score limit wins."] }];
export const RESPAWN = 3, MAX_HP = 100;
export const COLORS = ["#E8622C", "#3F7CAC", "#E8C547", "#7A9E7E", "#C97B84", "#5FC2CF", "#8E6C8A", "#B5835A", "#E9E5DC", "#2F5D50", "#ED6A5E", "#9EA1A5"];

export class FFA {
  constructor(o) {
    o = o || {};
    this.scoreLimit = o.scoreLimit || 20; this.timeLimit = o.timeLimit || 600; this.t = 0; this.state = "run"; this.winner = null;
    this.players = new Map(); this.out = []; this.spawnFn = o.spawn || null; this.regen = o.regen !== false;
  }
  addPlayer(id, name, color) {
    if (this.players.has(id)) return this.players.get(id);
    const p = { id: id, name: name, color: color, kills: 0, deaths: 0, hp: MAX_HP, alive: false, respawn: 0.3, last: 0, streak: 0 };
    this.players.set(id, p); this.out.push({ type: "join", id: id, name: name, color: color }); return p;
  }
  removePlayer(id) { if (this.players.delete(id)) this.out.push({ type: "leave", id: id }); }
  // Schaden vom Schützen att an vic (vom Schützen gemeldet, Host prüft nur, ob beide leben)
  damage(att, vic, dmg, head, wid) {
    const V = this.players.get(vic), A = this.players.get(att); if (!V || !V.alive || this.state !== "run" || dmg <= 0) return;
    if (A && !A.alive && att !== vic) return;
    V.hp = Math.max(0, V.hp - dmg); V.last = this.t;
    this.out.push({ type: "dmg", att: att, vic: vic, dmg: dmg, head: !!head, hp: V.hp });
    if (V.hp <= 0) {
      V.alive = false; V.deaths++; V.respawn = RESPAWN; V.streak = 0;
      if (A && att !== vic) { A.kills++; A.streak++; }
      this.out.push({ type: "kill", att: att, vic: vic, head: !!head, wid: wid || "" });
      if (A && A.kills >= this.scoreLimit) this.end(A.id);
    }
  }
  end(win) { if (this.state === "end") return; this.state = "end"; this.winner = win; this.out.push({ type: "end", win: win }); }
  update(dt) {
    if (this.state !== "run") return;
    this.t += dt;
    if (this.t >= this.timeLimit) { let best = null; this.players.forEach((p) => { if (!best || p.kills > best.kills) best = p; }); this.end(best ? best.id : null); return; }
    this.players.forEach((p) => {
      if (!p.alive) { p.respawn -= dt; if (p.respawn <= 0) { const sp = this.spawnFn ? this.spawnFn(p.id) : { p: [0, 0, 0], yaw: 0 }; p.alive = true; p.hp = MAX_HP; this.out.push({ type: "spawn", id: p.id, p: sp.p, yaw: sp.yaw }); } }
      else if (this.regen && p.hp < MAX_HP && this.t - p.last > 5) p.hp = Math.min(MAX_HP, p.hp + 25 * dt);   // nach 5 s ohne Treffer heilen
    });
  }
  take() { const o = this.out; this.out = []; return o; }
  snapshot() { const L = []; this.players.forEach((p) => L.push([p.id, p.name, p.color, p.kills, p.deaths, Math.round(p.hp), p.alive ? 1 : 0])); return { t: Math.round(this.t * 10) / 10, st: this.state, lim: this.scoreLimit, tl: this.timeLimit, win: this.winner, p: L }; }
  restart() { this.t = 0; this.state = "run"; this.winner = null; this.players.forEach((p) => { p.kills = 0; p.deaths = 0; p.hp = MAX_HP; p.alive = false; p.respawn = 0.2; }); this.out.push({ type: "restart" }); }
}
