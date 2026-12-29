// ===== landung.js · Landung und Go-around erkennen (seit v0.61.1) =====
// Verfolgt das eigene Flugzeug über den Pisten aller Flughäfen und meldet drei Dinge: gelandet(f), durchgestartet(f, berührt), abgeflogen().
// Phasen: boden → ab (Start, die Piste zählt noch nicht) → flug → an (Piste erreicht: aufgesetzt oder tief darüber entlang) → boden (gelandet) oder wieder flug (Go-around).
// Empfänger: atc.js weist den Parkplatz zu (auch ohne Landeerlaubnis), karriereflug.js rechnet die Landegebühr ab. Alle Grenzwerte stehen in G.
const G = { tief: 80, dauer: 1.2, hoch: 150, weg: 600, langsam: 20, roll: 12, rand: 25 };   /* tief: höchstens so hoch über der Piste (m), dauer: so lange (s). Go-around ab hoch (m) oder weg (m neben der Piste). Gelandet unter langsam (m/s), nach roll s am Boden oder abseits der Piste */

/* Lage zu einer Piste: a = entlang ab dem ersten Ende, q = quer, n = Abstand zum Pistenrechteck */
const lage = (r, p) => { const A = r.ends[0].T, B = r.ends[1].T, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, x = p.x - A.x, z = p.z - A.z, a = x * ux + z * uz, q = Math.abs(x * uz - z * ux); return { a: a, q: q, ux: ux, uz: uz, n: Math.hypot(Math.max(0, -a, a - L), Math.max(0, q - r.w / 2)) }; };

export class Landewache {
  constructor(fl) { this.fl = fl; this.neu(); }
  neu() { this.ph = null; this.t = 0; this.an = null; this.ueT = 0; this.abT = 0; this.boT = 0; }
  /* Piste unter dem Flugzeug, sonst null */
  piste(p) { for (const f of this.fl.world.apInfo || []) { if (Math.abs(f.cx - p.x) > 8000 || Math.abs(f.cz - p.z) > 8000) continue; for (const r of f.rwys) { const l = lage(r, p); if (l.n <= G.rand) return { f: f, r: r, l: l }; } } return null; }
  /* Flughafen, in dessen Zone oder an dessen Piste das Flugzeug steht */
  platz(p) { const F = this.fl.karriere ? this.fl.karriere.flughafen() : null; if (F) return F; const B = this.piste(p); return B ? B.f : null; }
  melde(n, ...a) { const fl = this.fl; fl.atc[n](...a); if (fl.karriere) fl.karriere[n](...a); }
  tick(dt) {
    const fl = this.fl; if (fl.leer || fl.crashed || fl.rp) return; this.t += dt; if (this.t < 0.1) return; const d = this.t; this.t = 0;
    const p = fl.p, v = Math.hypot(fl.v.x, fl.v.z), h = fl.hoehe || 0, bo = !fl.air; if (!this.ph) this.ph = bo ? "boden" : "flug";
    if (this.ph === "boden") { if (!bo && fl.airT > 0.5) { this.ph = "ab"; this.abT = this.boT = 0; this.melde("abgeflogen"); } return; }
    const B = bo || h < G.hoch ? this.piste(p) : null;
    if (this.ph === "ab") { if (bo) { this.boT += d; if (v < G.langsam || this.boT > G.roll) this.ph = "boden"; } else { this.abT += d; this.boT = 0; if ((h > 60 && !B) || this.abT > 40) { this.ph = "flug"; this.ueT = 0; } } return; }   /* Hüpfer nach dem Abheben oder Startabbruch */
    if (this.ph === "flug") {
      if (bo) { this.an = { f: B ? B.f : null, t: 0, b: true }; this.ph = "an"; } else { const auf = B && h < G.tief && v > G.langsam && Math.abs(fl.v.x * B.l.ux + fl.v.z * B.l.uz) > 0.82 * v; this.ueT = auf ? this.ueT + d : 0; if (this.ueT >= G.dauer) { this.an = { f: B.f, t: 0, b: false }; this.ph = "an"; } return; }
    }
    const A = this.an; if (B) A.f = B.f;
    if (bo) { A.t += d; A.b = true; if (v < G.langsam || A.t > G.roll || (!B && A.t > 2)) { const f = A.f || this.platz(p); this.ph = "boden"; this.an = null; if (f) this.melde("gelandet", f); } return; }
    if (h > G.hoch || (A.f ? Math.min(...A.f.rwys.map((r) => lage(r, p).n)) > G.weg : fl.airT > 5)) { this.ph = "flug"; this.ueT = 0; this.an = null; if (A.f) this.melde("durchgestartet", A.f, A.b); }
  }
}
