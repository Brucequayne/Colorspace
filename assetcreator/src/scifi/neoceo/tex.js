// ===== scifi/neoceo/tex.js · glatte Verbundplatten und heller Plattenboden für „Neo-CEO“ (seit v0.36) =====
// Vorlage: weiße, sehr saubere Schale mit hauchdünnen Fugen. Keine Nieten, keine Klappen, kein Rost. Neutral hell, die Farbe kommt aus den Vertex-Farben.
// Abnutzung heißt hier nur: leichte Schlieren unter den Fugen und etwas Staub. Alles kachelt nahtlos.
import { rng, clamp } from "ac/core.js";
import { CACHE, mk, normalFrom, wrapper, blot, grain } from "ac/scifi/tex.js";

export const tile = { hull: 12, slab: 9 };
const name = (k, wear, size, fein) => "nc" + k + Math.round(wear * 10) / 10 + "|" + size + (fein ? "|f" : "");
export const da = (wear, size, fein) => CACHE.has(name("h", wear, size, fein));

export function schale(wear, size, fein) {
  wear = Math.round(wear * 10) / 10; const key = name("h", wear, size, fein); if (CACHE.has(key)) return CACHE.get(key);
  const T = tile.hull, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(6203), px = T / size, f = Math.max(px * 1.1, 0.014), P = []; A.cT = T;
  A.rect(0, 0, T, T, "rgb(244,244,243)"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  /* ruhige große Platten: Reihen zu 3 und 4,5 m, Stöße versetzt */
  let y = 0; [4.5, 3, 4.5].forEach((h, k) => { let x = k * 1.5; [4, 2.5, 5.5].forEach((w) => { P.push([x % T, y, w, h]); x += w; }); y += h; });
  P.forEach((q) => { const g = 0.982 + r() * 0.03; A.rect(q[0], q[1], q[2], q[3], "rgb(" + [246, 246, 245].map((v) => Math.min(255, Math.round(v * g))).join(",") + ")"); });
  P.forEach((q) => { A.rect(q[0], q[1], q[2], f, "rgba(70,74,82,0.5)"); A.rect(q[0], q[1], f, q[3], "rgba(70,74,82,0.44)"); H.rect(q[0], q[1], q[2], f, "rgb(84,84,84)"); H.rect(q[0], q[1], f, q[3], "rgb(84,84,84)"); });
  if (fein) {   /* Hoch: feine Teilfugen und einzelne bündige Klappen */
    const d = Math.max(px, 0.008); P.forEach((q) => { const n = Math.round(q[2] / 1.4); for (let i = 1; i < n; i++) if (r() < 0.55) A.rect(q[0] + q[2] * i / n, q[1], d, q[3], "rgba(80,84,92,0.2)"); if (r() < 0.5) { const a = q[0] + 0.4 + r() * (q[2] - 1.6), b = q[1] + 0.5 + r() * (q[3] - 1.4); [[a, b, 0.8, d], [a, b + 0.5, 0.8, d], [a, b, d, 0.5], [a + 0.8, b, d, 0.5]].forEach((e) => { A.rect(e[0], e[1], e[2], e[3], "rgba(70,74,82,0.42)"); H.rect(e[0], e[1], e[2], e[3], "rgb(104,104,104)"); }); } });
  }
  if (wear > 0) {
    for (let i = 0; i < Math.round(150 * wear); i++) { const q = P[Math.floor(r() * P.length)], w = 0.04 + r() * 0.3, x = q[0] + r() * q[2], l = 0.5 + r() * 2.6, al = (0.03 + r() * 0.08) * (0.4 + wear); A.rep(x, q[1], w, l, (a, b, e, h) => { const g = A.c.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, "rgba(84,80,74," + al + ")"); g.addColorStop(1, "rgba(84,80,74,0)"); A.c.fillStyle = g; A.c.fillRect(a, b, e, h); }); }
    blot(A, r, Math.round(22 * wear), "96,90,80", 0.1, 1.6);
  }
  grain(cv, 0.012, 77); const o = { map: cv, normal: normalFrom(hc, size / 1024 * 1.3), wrap: "repeat", nscale: 0.5 }; CACHE.set(key, o); return o;
}

/* Boden: großformatige Platten, einzelne dunklere Felder */
export function platten(wear, size) {
  const key = name("s", wear, size); if (CACHE.has(key)) return CACHE.get(key);
  const T = tile.slab, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(8111), f = 0.022; A.cT = T; A.rect(0, 0, T, T, "#e4e4e4"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) { const x = (i * 3 + (j % 2) * 1.5) % T, y = j * 1.5, g = 0.95 + r() * 0.07, k = r() < 0.12 ? 0.9 : 1; A.rect(x, y, 3, 1.5, "rgb(" + [230, 230, 231].map((v) => Math.round(clamp(v * g * k, 0, 255))).join(",") + ")"); [[x, y, 3, f], [x, y, f, 1.5]].forEach((e) => { A.rect(e[0], e[1], e[2], e[3], "rgba(60,62,68,0.5)"); H.rect(e[0], e[1], e[2], e[3], "rgb(80,80,80)"); }); }
  blot(A, r, 5 + Math.round(20 * wear), "90,86,80", 0.05 + 0.12 * wear, 1.4); grain(cv, 0.035, 41); const o = { map: cv, normal: normalFrom(hc, size / 1024 * 1.4), wrap: "repeat", nscale: 0.55 }; CACHE.set(key, o); return o;
}
