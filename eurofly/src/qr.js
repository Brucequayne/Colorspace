// ===== qr.js · QR-Code als SVG (seit Euro Flight Simulator v0.74) =====
// Kleiner eigener Erzeuger nach ISO/IEC 18004: nur Bytes (Adressen), Fehlerschutz Stufe M, Größe 1 bis 10 (bis 213 Zeichen). Benutzt von handy.js.
//   qrMatrix(text) → Feld aus Zeilen mit true = schwarz · qrSvg(text) → <svg> mit 4 Feldern weißem Rand
/* Stufe M: [Prüfbytes je Block, Blöcke 1, Datenbytes 1, Blöcke 2, Datenbytes 2] */
const M = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
const AUS = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
const mal = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function pruef(D, n) {
  let G = [1]; for (let i = 0; i < n; i++) { const H = new Array(G.length + 1).fill(0); G.forEach((g, k) => { H[k] ^= g; H[k + 1] ^= mal(g, EXP[i]); }); G = H; }
  const R = D.concat(new Array(n).fill(0)); for (let i = 0; i < D.length; i++) { const f = R[i]; if (f) G.forEach((g, k) => { R[i + k] ^= mal(g, f); }); } return R.slice(D.length);
}
const MASKE = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0];
export function qrMatrix(text) {
  const B = Array.from(new TextEncoder().encode(text)); let v = 1; const platz = (q) => M[q][1] * M[q][2] + M[q][3] * M[q][4]; while (v <= 10 && B.length + (v < 10 ? 2 : 3) > platz(v)) v++; if (v > 10) throw new Error("QR: zu lang");
  const bits = [], dazu = (w, n) => { for (let i = n - 1; i >= 0; i--) bits.push(w >> i & 1); }; dazu(4, 4); dazu(B.length, v < 10 ? 8 : 16); B.forEach((b) => dazu(b, 8)); const N = platz(v); for (let i = 0; i < 4 && bits.length < N * 8; i++) bits.push(0); while (bits.length % 8) bits.push(0);
  const D = []; for (let i = 0; i < bits.length; i += 8) D.push(parseInt(bits.slice(i, i + 8).join(""), 2)); for (let i = 0; D.length < N; i++) D.push(i % 2 ? 0x11 : 0xEC);
  const Q = M[v], bl = []; let p = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < Q[1 + k * 2]; i++) { const d = D.slice(p, p + Q[2 + k * 2]); p += d.length; bl.push([d, pruef(d, Q[0])]); }
  const F = []; for (let i = 0; i < Math.max(Q[2], Q[4]); i++) bl.forEach((b) => { if (i < b[0].length) F.push(b[0][i]); }); for (let i = 0; i < Q[0]; i++) bl.forEach((b) => F.push(b[1][i]));
  const n = 17 + 4 * v, A = Array.from({ length: n }, () => new Array(n).fill(null)), setz = (r, c, w) => { if (r >= 0 && c >= 0 && r < n && c < n) A[r][c] = w; };
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => { for (let i = -1; i < 8; i++) for (let k = -1; k < 8; k++) setz(r + i, c + k, i >= 0 && k >= 0 && i < 7 && k < 7 && (i % 6 === 0 || k % 6 === 0 || (i > 1 && i < 5 && k > 1 && k < 5))); });
  const P = AUS[v]; P.forEach((r) => P.forEach((c) => { if (A[r][c] !== null) return; for (let i = -2; i < 3; i++) for (let k = -2; k < 3; k++) setz(r + i, c + k, Math.max(Math.abs(i), Math.abs(k)) !== 1); }));
  for (let i = 8; i < n - 8; i++) { A[6][i] = A[i][6] = i % 2 === 0; }
  const fmt = (m) => { let d = m, r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537); const w = (d << 10 | r) ^ 0x5412; return (i) => (w >> i & 1) === 1; };   /* Stufe M = 00 */
  const formate = (X, m) => { const f = fmt(m); for (let i = 0; i < 6; i++) X[i][8] = f(i); X[7][8] = f(6); X[8][8] = f(7); X[8][7] = f(8); for (let i = 9; i < 15; i++) X[8][14 - i] = f(i); for (let i = 0; i < 8; i++) X[8][n - 1 - i] = f(i); for (let i = 8; i < 15; i++) X[n - 15 + i][8] = f(i); X[n - 8][8] = true; };
  formate(A, 0); if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1F25); const w = v << 12 | r; for (let i = 0; i < 18; i++) { const b = (w >> i & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); A[a][c] = b; A[c][a] = b; } }
  const frei = A.map((z) => z.map((w) => w === null)); let k = 0; for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c = 5; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = c - j, hoch = ((c + 1) & 2) === 0, y = hoch ? n - 1 - i : i; if (!frei[y][x]) continue; A[y][x] = k < F.length * 8 ? (F[k >> 3] >> (7 - (k & 7)) & 1) === 1 : false; k++; } }
  let best = null, bw = 1e9; MASKE.forEach((f, m) => { const X = A.map((z, r) => z.map((w, c) => (frei[r][c] && f(r, c) ? !w : w))); formate(X, m); const w = strafe(X, n); if (w < bw) { bw = w; best = X; } }); return best;
}
function strafe(X, n) {
  let s = 0, z = 0; const reihe = (f) => { for (let a = 0; a < n; a++) { let l = 1; for (let b = 1; b <= n; b++) { if (b < n && f(a, b) === f(a, b - 1)) l++; else { if (l >= 5) s += l - 2; l = 1; } } for (let b = 0; b + 11 <= n; b++) { let t = ""; for (let i = 0; i < 11; i++) t += f(a, b + i) ? 1 : 0; if (t === "10111010000" || t === "00001011101") s += 40; } } }; reihe((a, b) => X[a][b]); reihe((a, b) => X[b][a]);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (X[r][c]) z++; if (r && c && X[r][c] === X[r - 1][c] && X[r][c] === X[r][c - 1] && X[r][c] === X[r - 1][c - 1]) s += 3; } return s + Math.floor(Math.abs(z / (n * n) - 0.5) * 20) * 10;
}
export function qrSvg(text) { const X = qrMatrix(text), n = X.length + 8; let d = ""; X.forEach((z, r) => { for (let c = 0; c < z.length; c++) if (z[c]) { let l = 1; while (z[c + l]) l++; d += "M" + (c + 4) + " " + (r + 4) + "h" + l + "v1h-" + l + "z"; c += l; } }); return '<svg viewBox="0 0 ' + n + " " + n + '" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="#0B1118"/></svg>'; }
