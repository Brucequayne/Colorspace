/* Shizuku – particles.js
   Kleine Partikel: fallende Blätter, Staub, Wassertropfen, Wellenringe, Stroh, Funken, Nachbilder.
   z = Höhe über dem Boden (Pixel), Schatten wird am Boden gezeichnet. */
(function () {
  var SZ = window.SZ;
  var LEAF = ["#8E1F1A", "#A82722", "#D24A2C", "#E07A34", "#F0A040"];

  function Particles() { this.list = []; }
  var P = Particles.prototype;
  P.add = function (o) { if (this.list.length > 900) this.list.shift(); o.age = 0; this.list.push(o); return o; };
  P.leaf = function (x, y, z) {
    return this.add({ type: "leaf", x: x, y: y, z: z, vx: 4 + Math.random() * 6, vy: Math.random() * 3, vz: -9 - Math.random() * 5, life: 9 + Math.random() * 6, col: LEAF[(Math.random() * LEAF.length) | 0], ph: Math.random() * 6.28, ground: 0 });
  };
  P.dust = function (x, y, n, col) {
    for (var i = 0; i < (n || 3); i++) this.add({ type: "dust", x: x + (Math.random() - 0.5) * 4, y: y + (Math.random() - 0.5) * 2, z: 0.5, vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 6, vz: 6 + Math.random() * 8, life: 0.35 + Math.random() * 0.3, col: col || "#A8A096" });
  };
  P.splash = function (x, y, n, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, s = (20 + Math.random() * 50) * (power || 1);
      this.add({ type: "drop", x: x, y: y, z: 1, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 30 + Math.random() * 60 * (power || 1), life: 1.2, col: Math.random() < 0.5 ? "#C8E2DC" : "#96C4BE" });
    }
  };
  P.ring = function (x, y, r1, life, col) { this.add({ type: "ring", x: x, y: y, z: 0, r1: r1, life: life || 1, col: col || "rgba(200,230,222," }); };
  P.straw = function (x, y, n) {
    for (var i = 0; i < n; i++) this.add({ type: "straw", x: x, y: y, z: 10 + Math.random() * 8, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 30, vz: 20 + Math.random() * 40, life: 1.4, col: Math.random() < 0.5 ? "#D8BC6A" : "#B0924A" });
  };
  P.spark = function (x, y, z, n, col) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, s = 40 + Math.random() * 80; this.add({ type: "spark", x: x, y: y, z: z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: (Math.random() - 0.3) * 60, life: 0.25 + Math.random() * 0.2, col: col || "#FFF4C8" }); }
  };
  P.ghost = function (spr, x, y, col) { this.add({ type: "ghost", spr: spr, x: x, y: y, z: 0, life: 0.28, col: col }); };
  // Splitter (Holz, Stein, Bambus) in den Farben des Objekts
  P.chips = function (x, y, z, n, cols) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, s = 30 + Math.random() * 70; this.add({ type: "straw", x: x, y: y, z: z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5, vz: 20 + Math.random() * 50, life: 0.9 + Math.random() * 0.5, col: cols[(Math.random() * cols.length) | 0], small: true }); }
  };
  // Blut: Tropfen fliegen in Schlagrichtung (ang), fallen mit Schwerkraft und bleiben als Flecken liegen
  var BLOOD = ["#7A0F0F", "#9E1A16", "#B82420", "#5E0B0C", "#C8342A"];
  P.blood = function (x, y, z, n, ang, power) {
    var pw = power == null ? 1 : Math.max(0.4, Math.min(2, power));
    for (var i = 0; i < n; i++) {
      var a = ang + (Math.random() - 0.5) * 1.6, s = (25 + Math.random() * 75) * pw;
      this.add({ type: "blood", x: x + (Math.random() - 0.5) * 3, y: y + (Math.random() - 0.5) * 2, z: z + (Math.random() - 0.5) * 4,
                 vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.55, vz: 15 + Math.random() * 55, life: 3, col: BLOOD[(Math.random() * BLOOD.length) | 0], big: Math.random() < 0.3 });
    }
  };
  // Blätter oder Blüten, die aus einer Krone fallen
  P.leafBurst = function (x, y, n, cols, zmin, zmax, spread) {
    for (var i = 0; i < n; i++) this.add({ type: "leaf", x: x + (Math.random() - 0.5) * (spread || 30), y: y + (Math.random() - 0.3) * 10, z: zmin + Math.random() * (zmax - zmin), vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 8, vz: -6 - Math.random() * 6, life: 6 + Math.random() * 5, col: cols[(Math.random() * cols.length) | 0], ph: Math.random() * 6.28, ground: 0 });
  };
  P.petal = function (x, y, z) { return this.leafBurst(x, y, 1, ["#F2A6C0", "#FFD0DE", "#FFE8EE", "#E888A8"], z, z, 34); };
  // Windstreifen (Dash, Pfeil)
  P.wind = function (x, y, ang, len, life, alpha) { this.add({ type: "wind", x: x, y: y, z: 0, ang: ang, len: len, life: life || 0.3, a: alpha || 0.6, vx: Math.cos(ang) * 30, vy: Math.sin(ang) * 18 }); };
  // Bugwelle: Luft wird vom Pfeil quer zur Seite gedrückt (Streifen parallel zur Flugbahn, die nach außen gleiten)
  P.wake = function (x, y, ang, side, power) {
    var nx = -Math.sin(ang) * side, ny = Math.cos(ang) * side, s = 70 + Math.random() * 70 * power;
    this.add({ type: "wake", x: x, y: y, z: 0, ang: ang, vx: nx * s - Math.cos(ang) * 10, vy: ny * s * 0.6 - Math.sin(ang) * 6, len: 5 + Math.random() * 7 * power, life: 0.35 + Math.random() * 0.25, a: 0.45 + power * 0.4 });
  };
  // Luftwirbel am Boden
  P.swirl = function (x, y, r0, dir, life) { this.add({ type: "swirl", x: x, y: y, z: 0, r0: r0, dir: dir || 1, a0: Math.random() * 6.28, life: life || 0.7 }); };
  // Tintenrauch (Gegner erscheinen und vergehen)
  P.ink = function (x, y, n, col) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, s = 6 + Math.random() * 22; this.add({ type: "ink", x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 2, z: 2 + Math.random() * 16, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5, vz: 4 + Math.random() * 10, life: 0.6 + Math.random() * 0.7, r: 2 + Math.random() * 3, col: col || "20,16,18" }); }
  };
  // Energie-Kugel fliegt im Bogen zur Punkteanzeige oben rechts
  P.orb = function (x, y, tx, ty) {
    this.add({ type: "orb", x: x, y: y, z: 0, sx: x + (Math.random() - 0.5) * 16, sy: y + (Math.random() - 0.5) * 10, tx: tx, ty: ty, cx: x + (Math.random() - 0.5) * 120, cy: Math.min(y, ty) - 30 - Math.random() * 50, life: 0.7 + Math.random() * 0.5, delay: Math.random() * 0.25 });
  };
  // Gischt am Wasserfall
  P.mist = function (x, y) { this.add({ type: "mist", x: x, y: y, z: 0, vx: (Math.random() - 0.5) * 6, vy: 6 + Math.random() * 8, vz: 0, life: 1.4 + Math.random(), r: 2 + Math.random() * 3 }); };

  P.update = function (dt, world) {
    var L = this.list, wind = world ? world.wind : 1;
    for (var i = L.length - 1; i >= 0; i--) {
      var p = L[i]; p.age += dt;
      if (p.age > p.life) { L.splice(i, 1); continue; }
      if (p.type === "leaf") {
        if (p.z > 0) {
          p.ph += dt * 3;
          p.x += (p.vx * wind + Math.sin(p.ph) * 10) * dt; p.y += (p.vy + Math.cos(p.ph * 0.7) * 3) * dt;
          p.z += (p.vz + Math.sin(p.ph * 1.3) * 4) * dt;
          if (p.z <= 0) { p.z = 0; p.ground = p.age; if (world && world.arena.tilePx(p.x, p.y) === "w") { p.float = true; } }
        } else if (p.float) { p.x += 3 * wind * dt; }
      } else if (p.type === "orb") {
        var u = Math.max(0, (p.age - p.delay) / (p.life - p.delay)), e = u * u * (3 - 2 * u);
        p.x = (1 - e) * (1 - e) * p.sx + 2 * (1 - e) * e * p.cx + e * e * p.tx; p.y = (1 - e) * (1 - e) * p.sy + 2 * (1 - e) * e * p.cy + e * e * p.ty;
      } else if (p.type === "ring" || p.type === "ghost" || p.type === "swirl") {
        // nur Zeit
      } else if (p.type === "wind") {
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else if (p.type === "gale") {   // Winde: Windstreifen, leicht wellig
        p.ph += dt * 5; p.x += p.vx * dt - Math.sin(p.ang) * Math.sin(p.ph) * 6 * dt; p.y += p.vy * dt + Math.cos(p.ang) * Math.sin(p.ph) * 6 * dt;
      } else if (p.type === "wake") {
        p.x += p.vx * dt; p.y += p.vy * dt; var dk = Math.pow(0.02, dt); p.vx *= dk; p.vy *= dk;
      } else if (p.type === "blood") {
        if (p.ground) continue;
        p.vz -= 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.z <= 0) {   // landet: wird zum Fleck (im Wasser löst er sich auf)
          p.z = 0; p.ground = true; p.vx = p.vy = p.vz = 0;
          var wet = world && world.arena.tilePx(p.x, p.y) === "w";
          p.life = p.age + (wet ? 0.25 : 5 + Math.random() * 4);
          p.streak = !wet && Math.random() < 0.4; p.sang = Math.random() < 0.5;
        }
      } else if (p.type === "ink" || p.type === "mist") {
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz || 0) * dt; p.vx *= 0.94; p.vy *= 0.94;
      } else {
        p.vz -= 220 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.z < 0) {
          p.z = 0; p.vz *= -0.25; p.vx *= 0.5; p.vy *= 0.5;
          if (p.type === "drop") { p.life = Math.min(p.life, p.age + 0.05); }
        }
        if (p.type === "dust") { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; }
      }
    }
  };

  // Am Boden liegende Teile und Schatten (vor den Figuren)
  P.drawLow = function (ctx) {
    this.list.forEach(function (p) {
      var k = 1 - p.age / p.life;
      if (p.type === "ring") {
        var r = p.r1 * SZ.m.easeOutCubic(p.age / p.life);
        ctx.strokeStyle = p.col + (0.55 * k) + ")"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, 6.283); ctx.stroke();
      } else if (p.type === "blood" && p.ground) {
        ctx.globalAlpha = Math.min(0.85, (p.life - p.age) / 1.5);
        var bx = Math.round(p.x), by = Math.round(p.y);
        ctx.fillStyle = p.col; ctx.fillRect(bx, by, p.streak && !p.sang ? 1 : 2, p.streak && !p.sang ? 2 : 1);
        if (p.big) { ctx.fillRect(bx, by + 1, 1, 1); ctx.fillStyle = "#D23A2E"; ctx.fillRect(bx, by, 1, 1); }
        ctx.globalAlpha = 1;
      } else if (p.type === "leaf" && p.z <= 0) {
        ctx.globalAlpha = Math.min(1, (p.life - p.age) / 1.5);
        ctx.fillStyle = p.col; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
        ctx.globalAlpha = 1;
      } else if (p.type === "swirl") {
        var q = p.age / p.life, r = p.r0 * (0.4 + q * 1.4), a0 = p.a0 + p.dir * q * 7;
        ctx.fillStyle = "rgba(246,242,232," + (0.8 * (1 - q)) + ")";
        for (var j = 0; j < 8; j++) { var aa = a0 + j * 0.3 * p.dir; ctx.fillRect(Math.round(p.x + Math.cos(aa) * r), Math.round(p.y + Math.sin(aa) * r * 0.5), 1, 1); }
        ctx.fillStyle = "rgba(170,160,140," + (0.4 * (1 - q)) + ")";
        ctx.fillRect(Math.round(p.x + Math.cos(a0 + 3) * r * 0.6), Math.round(p.y + Math.sin(a0 + 3) * r * 0.3), 1, 1);
      } else if (p.type === "wake") {
        var kw = (1 - p.age / p.life) * p.a, wx = Math.cos(p.ang), wy = Math.sin(p.ang) * 0.6;
        ctx.fillStyle = "rgba(245,242,232," + kw + ")";
        for (var w3 = 0; w3 < p.len; w3++) if (w3 % 3 !== 2) ctx.fillRect(Math.round(p.x - wx * w3), Math.round(p.y - wy * w3), 1, 1);
      } else if (p.type === "wind") {
        var kk = (1 - p.age / p.life) * p.a, ex = Math.cos(p.ang), ey = Math.sin(p.ang) * 0.6;
        ctx.fillStyle = "rgba(245,242,232," + kk + ")";
        for (var w2 = 0; w2 < p.len; w2++) if (w2 % 4 !== 3) ctx.fillRect(Math.round(p.x - ex * w2), Math.round(p.y - ey * w2), 1, 1);
      } else if (p.z > 1.5 && p.type !== "ghost" && p.type !== "ink" && p.type !== "mist") {
        ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    });
  };
  // Fliegende Teile (über den Figuren)
  P.drawHigh = function (ctx) {
    this.list.forEach(function (p) {
      var k = 1 - p.age / p.life, x = Math.round(p.x), y = Math.round(p.y - p.z);
      if (p.type === "leaf" && p.z > 0) {
        ctx.fillStyle = p.col;
        var f = Math.sin(p.ph * 2) > 0;
        ctx.fillRect(x, y, f ? 2 : 1, f ? 1 : 2);
      } else if (p.type === "dust") { ctx.globalAlpha = k * 0.7; ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, 1); ctx.globalAlpha = 1; }
      else if (p.type === "blood" && !p.ground) { ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, p.big && p.vz < 0 ? 2 : 1); }
      else if (p.type === "drop" || p.type === "straw") { ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, p.type === "straw" && !p.small ? 2 : 1); }
      else if (p.type === "orb") { ctx.fillStyle = "rgba(255,214,120,0.35)"; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = "#FFF0C0"; ctx.fillRect(x, y, 1, 1); }
      else if (p.type === "ink") { ctx.fillStyle = "rgba(" + p.col + "," + (0.7 * k) + ")"; var rr = Math.round(p.r * (1 + (1 - k) * 1.2)); ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      else if (p.type === "mist") { ctx.fillStyle = "rgba(220,236,240," + (0.35 * k) + ")"; var r3 = Math.round(p.r * (1 + (1 - k))); ctx.fillRect(x - r3, y - r3, r3 * 2, r3); }
      else if (p.type === "spark") { ctx.globalAlpha = k; ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, 1); ctx.globalAlpha = 1; }
      else if (p.type === "ghost") {
        ctx.globalAlpha = k * 0.45; ctx.drawImage(p.spr.cv, Math.round(p.x - (p.spr.ax || SZ.samurai.AX)), Math.round(p.y - (p.spr.ay || SZ.samurai.AY)));
        ctx.globalAlpha = 1;
      }
    });
  };
  // Winde: Windstreifen, nach dem Licht gezeichnet (sonst gehen sie auf dunklem Boden unter).
  // Hell an der Spitze, nach hinten ausblassend, mit Lücken, daneben eine kürzere zweite Linie wie bei einer Böe
  P.drawGale = function (ctx) {
    this.list.forEach(function (p) {
      if (p.type !== "gale") return;
      var ga = p.a * Math.min(1, p.age / 0.15) * Math.min(1, (p.life - p.age) / 0.3), gx = Math.cos(p.ang), gy = Math.sin(p.ang), nx = -gy, ny = gx;
      for (var gi = 0; gi < p.len; gi++) {
        if (gi % 7 === 6) continue;
        var gk = ga * (1 - 0.75 * gi / p.len), px0 = Math.round(p.x - gx * gi), py0 = Math.round(p.y - p.z - gy * gi);
        ctx.fillStyle = "rgba(246,244,236," + gk.toFixed(3) + ")";
        ctx.fillRect(px0, py0, 1, 1);
        if (gi < p.len * 0.7) ctx.fillRect(Math.round(px0 + nx), Math.round(py0 + ny), 1, 1);   // vorne doppelt so dick
        if (gi > 3 && gi < p.len * 0.6) { ctx.fillStyle = "rgba(246,244,236," + (gk * 0.5).toFixed(3) + ")"; ctx.fillRect(Math.round(px0 + nx * 3), Math.round(py0 + ny * 3), 1, 1); }
      }
    });
  };
  SZ.Particles = Particles;
})();
