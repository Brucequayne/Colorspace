/* WeFX-Effekt „Stabilisierung“ (seit WeFX v0.14).
   1. Analyse (Knopf): Das Originalvideo wird Bild für Bild klein gelesen (320 px). Zwischen zwei Bildern wird die Bewegung gemessen:
      erst grob die Verschiebung des ganzen Bildes, dann fein in einem Raster aus Blöcken (mit Teilpixel-Genauigkeit),
      daraus Verschiebung, Drehung und Zoom (Ähnlichkeitstransformation, Ausreißer werden verworfen). Aufsummiert ergibt das den Kameraweg.
   2. Ausgleich: Der Kameraweg wird geglättet (Glätten) oder festgehalten (Stativ). Jedes Bild wird um den Unterschied verschoben/gedreht,
      und ein fester Zoom (Auto-Zoom) versteckt die Ränder. Am besten als erster Effekt in der Kette. */
(function () {
  "use strict";
  if (!window.WeFX) return;

  // ---------- Bewegung messen ----------
  function gray(img) { var d = img.data, n = img.width * img.height, g = new Float32Array(n); for (var i = 0, j = 0; i < n; i++, j += 4) g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114; return g; }
  // Summe der Abweichungen eines Blocks (Kantenlänge B) bei Verschiebung (dx, dy)
  function sad(a, b, W, x0, y0, B, dx, dy, step) {
    var s = 0;
    for (var y = 0; y < B; y += step) { var ia = (y0 + y) * W + x0, ib = (y0 + y + dy) * W + x0 + dx; for (var x = 0; x < B; x += step) { var v = a[ia + x] - b[ib + x]; s += v < 0 ? -v : v; } }
    return s;
  }
  // Teilpixel: Parabel durch die drei Werte um das Minimum
  function sub(l, c, r) { var d = l - 2 * c + r; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0; }
  // Bewegung von Bild a (vorher) nach b (jetzt): { dx, dy, da, ds } in Pixeln der Analysegröße, Drehung in rad, Zoom als log
  function motion(a, b, W, H) {
    // 1. grob: große Mittelfläche, Suche ±R mit jedem 2. Pixel
    var R = Math.round(W * 0.06), B0 = Math.round(Math.min(W, H) * 0.5), gx = 0, gy = 0, best = Infinity, cx0 = (W - B0) >> 1, cy0 = (H - B0) >> 1;
    for (var dy = -R; dy <= R; dy += 2) for (var dx = -R; dx <= R; dx += 2) {
      if (cx0 + dx < 0 || cy0 + dy < 0 || cx0 + dx + B0 > W || cy0 + dy + B0 > H) continue;
      var s = sad(a, b, W, cx0, cy0, B0, dx, dy, 3); if (s < best) { best = s; gx = dx; gy = dy; }
    }
    // 2. fein: Raster aus Blöcken, je Block Suche ±4 um die grobe Verschiebung
    var B = 16, NX = 9, NY = 6, P = [], r = 4, mx = R + r + 1;
    for (var by = 0; by < NY; by++) for (var bx = 0; bx < NX; bx++) {
      var x0 = Math.round(mx + (W - 2 * mx - B) * bx / (NX - 1)), y0 = Math.round(mx + (H - 2 * mx - B) * by / (NY - 1));
      if (x0 < 0 || y0 < 0 || x0 + B > W || y0 + B > H) continue;
      // Struktur im Block? (sonst unzuverlässig)
      var mean = 0, vv = 0; for (var y = 0; y < B; y += 2) for (var x = 0; x < B; x += 2) mean += a[(y0 + y) * W + x0 + x]; mean /= (B * B / 4);
      for (var y2 = 0; y2 < B; y2 += 2) for (var x2 = 0; x2 < B; x2 += 2) { var q = a[(y0 + y2) * W + x0 + x2] - mean; vv += q * q; }
      if (vv / (B * B / 4) < 30) continue;
      var bs = Infinity, bdx = 0, bdy = 0, tab = {};
      for (var ddy = -r; ddy <= r; ddy++) for (var ddx = -r; ddx <= r; ddx++) {
        var X = gx + ddx, Y = gy + ddy; if (x0 + X < 0 || y0 + Y < 0 || x0 + X + B > W || y0 + Y + B > H) continue;
        var v = sad(a, b, W, x0, y0, B, X, Y, 1); tab[X + "," + Y] = v; if (v < bs) { bs = v; bdx = X; bdy = Y; }
      }
      if (bs === Infinity) continue;
      var L = tab[(bdx - 1) + "," + bdy], Rr = tab[(bdx + 1) + "," + bdy], U = tab[bdx + "," + (bdy - 1)], D = tab[bdx + "," + (bdy + 1)];
      var fx = L != null && Rr != null ? sub(L, bs, Rr) : 0, fy = U != null && D != null ? sub(U, bs, D) : 0;
      P.push({ x: x0 + B / 2 - W / 2, y: y0 + B / 2 - H / 2, u: bdx + fx, v: bdy + fy });
    }
    if (P.length < 4) return { dx: gx, dy: gy, da: 0, ds: 0 };
    // 3. Ähnlichkeitstransformation (a, b, tx, ty) per kleinster Quadrate, zweimal mit Ausreißer-Verwerfen
    var fit = function (Q) {
      var n = Q.length, sx = 0, sy = 0, su = 0, sv = 0; Q.forEach(function (p) { sx += p.x; sy += p.y; su += p.x + p.u; sv += p.y + p.v; });
      sx /= n; sy /= n; su /= n; sv /= n;
      var num1 = 0, num2 = 0, den = 0;
      Q.forEach(function (p) { var x = p.x - sx, y = p.y - sy, X = p.x + p.u - su, Y = p.y + p.v - sv; num1 += x * X + y * Y; num2 += x * Y - y * X; den += x * x + y * y; });
      var A = den > 1e-6 ? num1 / den : 1, Bb = den > 1e-6 ? num2 / den : 0;
      return { a: A, b: Bb, tx: su - (A * sx - Bb * sy), ty: sv - (Bb * sx + A * sy) };
    };
    var T = fit(P);
    for (var it = 0; it < 2; it++) {
      var res = P.map(function (p) { var X = T.a * p.x - T.b * p.y + T.tx, Y = T.b * p.x + T.a * p.y + T.ty; return Math.hypot(X - p.x - p.u, Y - p.y - p.v); });
      var srt = res.slice().sort(function (x, y) { return x - y; }), med = srt[srt.length >> 1], lim = Math.max(0.6, med * 2.5);
      var Q = P.filter(function (p, i) { return res[i] <= lim; }); if (Q.length < 4) break; T = fit(Q);
    }
    var sc = Math.hypot(T.a, T.b), ang = Math.atan2(T.b, T.a);
    if (!(sc > 0.8 && sc < 1.25) || Math.abs(ang) > 0.2) return { dx: gx, dy: gy, da: 0, ds: 0 };   // unplausibel (Schnitt, Blitz …): nur Verschiebung
    return { dx: T.tx, dy: T.ty, da: ang, ds: Math.log(sc) };
  }

  // ---------- Weg glätten ----------
  function gauss(arr, sigma) {
    var n = arr.length, out = new Float32Array(n); if (sigma < 0.5) { out.set(arr); return out; }
    var R = Math.ceil(sigma * 3), w = []; for (var k = -R; k <= R; k++) w.push(Math.exp(-k * k / (2 * sigma * sigma)));
    for (var i = 0; i < n; i++) { var s = 0, ws = 0; for (var j = -R; j <= R; j++) { var q = Math.min(n - 1, Math.max(0, i + j)); s += arr[q] * w[j + R]; ws += w[j + R]; } out[i] = s / ws; }
    return out;
  }
  // Korrektur je Bild (normiert: Verschiebung in Bildbreiten) + fester Zoom, der die Ränder versteckt
  function plan(A, p) {
    var n = A.n, k = ["x", "y", "a", "s"], raw = {}, sm = {};
    k.forEach(function (q) { raw[q] = Float32Array.from(A[q]); });
    if (!p.rot) { raw.a = new Float32Array(n); raw.s = new Float32Array(n); }
    if (p.typ === "lock") {   // Stativ: der Mittelwert über das ganze Video steht still
      k.forEach(function (q) { var m = 0; for (var i = 0; i < n; i++) m += raw[q][i]; m /= n; sm[q] = new Float32Array(n).fill(m); });
    } else {
      var sigma = p.str / 100 * A.fps * 1.5;   // Stärke 100 % ≈ 1,5 s Glättung
      k.forEach(function (q) { sm[q] = gauss(raw[q], sigma); });
    }
    var C = { x: new Float32Array(n), y: new Float32Array(n), a: new Float32Array(n), s: new Float32Array(n) }, need = 1, ar = A.h / A.w;
    for (var i = 0; i < n; i++) {
      C.x[i] = sm.x[i] - raw.x[i]; C.y[i] = sm.y[i] - raw.y[i]; C.a[i] = sm.a[i] - raw.a[i]; C.s[i] = sm.s[i] - raw.s[i];
      var ca = Math.abs(Math.cos(C.a[i])), sa = Math.abs(Math.sin(C.a[i])), es = Math.exp(C.s[i]);
      var zx = (ca + sa * ar + 2 * Math.abs(C.x[i])) / es, zy = (ca + sa / ar + 2 * Math.abs(C.y[i]) / ar) / es;
      need = Math.max(need, zx, zy);
    }
    C.zoom = Math.min(need, 1 + (p.zmax || 30) / 100);
    return C;
  }

  WeFX.register({
    id: "stabil",
    name: { de: "Stabilisierung", en: "Stabilisation" },
    desc: { de: "Beruhigt wackelige Aufnahmen. Erst „Analysieren“ drücken: Das Originalvideo wird einmal durchgerechnet. Danach wirken Stärke und Typ sofort. Am besten als erster Effekt in der Kette.", en: "Calms shaky footage. Press “Analyse” first: the original video is processed once. After that, strength and type apply instantly. Best as the first effect in the chain." },
    short: { de: "Wackler ausgleichen", en: "Remove camera shake" },
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="7" width="14" height="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 9v6M22 9v6M12 3v2M12 19v2" stroke="currentColor" stroke-width="2"/></svg>',
    params: [
      { k: "data", type: "analyze", label: { de: "Bewegung", en: "Motion" }, def: null, hint: { de: "Bei Bildrate- oder Videowechsel neu analysieren.", en: "Analyse again after changing frame rate or video." } },
      { k: "typ", type: "select", label: { de: "Typ", en: "Type" }, def: "smooth", options: [["smooth", { de: "Glätten (Kamerafahrt bleibt)", en: "Smooth (camera moves stay)" }], ["lock", { de: "Stativ (steht still)", en: "Tripod (locked)" }]] },
      { k: "str", type: "range", label: { de: "Stärke", en: "Strength" }, def: 50, min: 0, max: 100, unit: " %", hint: { de: "Nur bei „Glätten“: wie weich die Kamera laufen soll.", en: "Only for “Smooth”: how soft the camera should move." } },
      { k: "rot", type: "check", label: { de: "Drehung und Zoom ausgleichen", en: "Correct rotation and zoom" }, def: true },
      { k: "edge", type: "select", label: { de: "Ränder", en: "Edges" }, def: "zoom", options: [["zoom", { de: "Auto-Zoom", en: "Auto zoom" }], ["black", { de: "Schwarz", en: "Black" }]] },
      { k: "zmax", type: "range", label: { de: "Zoom höchstens", en: "Max zoom" }, def: 25, min: 0, max: 60, unit: " %" }
    ],
    analyze: {
      size: 320,
      start: function (p, o) { return { w: o.w, h: o.h, fps: o.fps, prev: null, x: [], y: [], a: [], s: [], t: [], cx: 0, cy: 0, ca: 0, cs: 0 }; },
      frame: function (A, img, i, tm) {
        var g = gray(img);
        if (A.prev) { var m = motion(A.prev, g, A.w, A.h); A.cx += m.dx / A.w; A.cy += m.dy / A.w; A.ca += m.da; A.cs += m.ds; }
        A.prev = g; A.x.push(+A.cx.toFixed(6)); A.y.push(+A.cy.toFixed(6)); A.a.push(+A.ca.toFixed(6)); A.s.push(+A.cs.toFixed(6)); A.t.push(tm);
      },
      end: function (A) { return { n: A.x.length, fps: A.fps, w: A.w, h: A.h, t0: A.t[0] || 0, x: A.x, y: A.y, a: A.a, s: A.s }; }
    },
    render: function (c) {
      var p = c.p, A = p.data, s = c.state;
      if (!A || !A.n) { c.util.copy(c.src, c.dst); return; }
      var key = [A.n, A.x[A.n - 1], p.typ, p.str, p.rot, p.zmax].join("|");
      if (s.key !== key) { s.key = key; s.C = plan(A, p); }
      var C = s.C, f = (c.t - A.t0) * A.fps, i0 = Math.max(0, Math.min(A.n - 1, Math.floor(f))), i1 = Math.min(A.n - 1, i0 + 1), k = Math.max(0, Math.min(1, f - i0));
      var lp = function (arr) { return arr[i0] + (arr[i1] - arr[i0]) * k; };
      var dx = lp(C.x) * c.w, dy = lp(C.y) * c.w, da = lp(C.a), z = Math.exp(lp(C.s)) * (p.edge === "zoom" ? C.zoom : 1);
      var x = c.dst.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, c.w, c.h);
      x.imageSmoothingQuality = "high";
      x.translate(c.w / 2, c.h / 2); x.scale(z, z); x.translate(dx, dy); x.rotate(da); x.drawImage(c.src, -c.w / 2, -c.h / 2); x.setTransform(1, 0, 0, 1, 0, 0);
    }
  });
})();
