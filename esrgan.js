/* Color Space · KI-Aufwertung mit Real-ESRGAN „realesr-general-x4v3“ (Xintao Wang, BSD-3, siehe skapeform-ai/LICENSE-Real-ESRGAN.txt).
   Gemeinsames Modul für EZ Crop und SkapeForm: rechnet ein Bild per WebGPU durch das Netz und vergrößert es ×4.
   Netz: Faltung 3→64, 32 × (Faltung 64→64 + PReLU), Faltung 64→48, Pixel-Shuffle ×4, plus das ×4 vergrößerte Eingangsbild.
   Gewichte: skapeform-ai/realesr-general-x4v3.bin (float16, erst x4v3, dann die Entrausch-Variante wdn). Der Entrausch-Regler mischt
   beide wie im Original: Gewichte = (1 − e) · x4v3 + e · wdn.

   Seit v2 (EZ Crop 0.52 / SkapeForm 0.53) auf Tempo gebaut:
   - Rechenkern: jeder Thread rechnet 2 × 2 Bildpunkte × 16 Kanäle (Werte aus dem gemeinsamen Speicher werden 4- bzw. 16-mal genutzt),
     Schleifen sind beim Erzeugen des Shaders ausgeschrieben.
   - Zwischenergebnisse als float16, wenn die Grafikkarte das kann (shader-f16): halber Speicherverkehr. Gerechnet wird weiter in float32.
     Klappt das nicht, wird automatisch float32 genommen.
   - Kein Warten nach jedem Bild: bis zu 3 Bilder sind gleichzeitig unterwegs (throttle).
   - frame(): Ergebnis wird auf der Grafikkarte auf die Ausgabegröße gebracht und direkt als VideoFrame für den Encoder geliefert.

   Nutzung: await CSEsrgan.init(entrauschen 0…1) → Objekt oder null
            CSEsrgan.run(quelle, sw, sh, Win, Hin) → Canvas (4·Win × 4·Hin), synchron (für Zeichnen auf eine 2D-Canvas)
            CSEsrgan.frame(quelle, sw, sh, Win, Hin, OW, OH, {timestamp, duration}) → VideoFrame in OW × OH
            await CSEsrgan.throttle() nach jedem Bild, await CSEsrgan.idle() am Ende; CSEsrgan.info() → { f16, adapter } */
(function () {
  "use strict";
  function canvasEl(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  var AI = null, AI_HALO = 36, AI_URL = "skapeform-ai/realesr-general-x4v3.bin", INFLIGHT = 3;
  var AI_LAYERS = (function () {
    var L = [], off = 0, ci = 3;
    for (var i = 0; i < 34; i++) {
      var co = i === 33 ? 48 : 64, l = { ci: ci, co: co, w: off }; off += co * ci * 9; l.b = off; off += co;
      if (i < 33) { l.a = off; off += co; } else l.a = 0;
      L.push(l); ci = co;
    }
    L.n = off; return L;
  })();

  /* Faltung 3×3: Arbeitsgruppe 8 × 8 Threads = 16 × 16 Bildpunkte, je Thread 2 × 2 Bildpunkte × 16 Ausgangskanäle (16 vec4-Summen).
     Eingang wird in Blöcken zu 8 Kanälen (18 × 18 Kachel) und die passenden Gewichte (16 × 8 × 9) in den gemeinsamen Speicher geladen. */
  function convCode(f16) {
    var ST = f16 ? "f16" : "f32", L = [];
    L.push((f16 ? "enable f16;" : "") + "struct P{W:u32,H:u32,CI:u32,CO:u32,wo:u32,bo:u32,ao:u32,act:u32};");
    L.push("@group(0)@binding(0)var<uniform>p:P;@group(0)@binding(1)var<storage,read>wt:array<f32>;@group(0)@binding(2)var<storage,read>src:array<" + ST + ">;@group(0)@binding(3)var<storage,read_write>dst:array<" + ST + ">;");
    L.push("var<workgroup>tile:array<f32,2592>;var<workgroup>wsh:array<f32,1152>;");
    L.push("@compute @workgroup_size(8,8,1)fn main(@builtin(local_invocation_id)l:vec3u,@builtin(workgroup_id)wg:vec3u,@builtin(local_invocation_index)li:u32){");
    L.push("let co0=wg.z*16u;let bx=wg.x*16u;let by=wg.y*16u;let ox=i32(bx)-1;let oy=i32(by)-1;let WH=p.W*p.H;let px0=l.x*2u;let py0=l.y*2u;");
    var k, t, y, x;
    for (k = 0; k < 16; k++) L.push("var A" + k + "=vec4f(0.0);");
    L.push("for(var c0=0u;c0<p.CI;c0+=8u){let nc=min(8u,p.CI-c0);");
    L.push("for(var i=li;i<2592u;i+=64u){let c=i/324u;let r=i%324u;let sx=ox+i32(r%18u);let sy=oy+i32(r/18u);var v=0.0;" +
      "if(c<nc&&sx>=0&&sy>=0&&sx<i32(p.W)&&sy<i32(p.H)){v=f32(src[(c0+c)*WH+u32(sy)*p.W+u32(sx)]);}tile[i]=v;}");
    L.push("for(var i=li;i<1152u;i+=64u){let co=i/72u;let r=i%72u;let c=r/9u;let t=r%9u;var v=0.0;" +
      "if(co0+co<p.CO&&c<nc){v=wt[p.wo+((co0+co)*p.CI+c0+c)*9u+t];}wsh[i]=v;}");
    L.push("workgroupBarrier();");
    L.push("for(var c=0u;c<nc;c++){let tb=c*324u+py0*18u+px0;let wb=c*9u;");
    for (y = 0; y < 4; y++) for (x = 0; x < 4; x++) L.push("let v" + y + x + "=tile[tb+" + (y * 18 + x) + "u];");
    for (t = 0; t < 9; t++) {
      var ky = Math.floor(t / 3), kx = t % 3;
      L.push("{let q=vec4f(v" + ky + kx + ",v" + ky + (kx + 1) + ",v" + (ky + 1) + kx + ",v" + (ky + 1) + (kx + 1) + ");");
      for (k = 0; k < 16; k++) L.push("A" + k + "+=q*wsh[" + (k * 72) + "u+wb+" + t + "u];");
      L.push("}");
    }
    L.push("}workgroupBarrier();}");
    L.push("for(var q=0u;q<4u;q++){let x=bx+px0+(q&1u);let y=by+py0+(q>>1u);if(x>=p.W||y>=p.H){continue;}let o0=y*p.W+x;");
    for (k = 0; k < 16; k++) L.push("{let co=co0+" + k + "u;if(co<p.CO){var o=A" + k + "[q]+wt[p.bo+co];if(p.act==1u&&o<0.0){o=o*wt[p.ao+co];}dst[co*WH+o0]=" + ST + "(o);}}");
    L.push("}}");
    return L.join("\n");
  }
  function prepCode(f16) {
    var ST = f16 ? "f16" : "f32";
    return (f16 ? "enable f16;" : "") + "struct Q{W:u32,H:u32,r0:u32,Hin:u32,Win:u32,n:u32,a:u32,b:u32};" +
      "@group(0)@binding(0)var<uniform>q:Q;@group(0)@binding(1)var tx:texture_2d<f32>;@group(0)@binding(2)var sm:sampler;@group(0)@binding(3)var<storage,read_write>dst:array<" + ST + ">;" +
      "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){if(g.x>=q.W||g.y>=q.H){return;}" +
      "let Y=f32(q.r0+g.y);let X=f32(g.x);var c=vec3f(0.0);let n=f32(q.n);" +
      "for(var j=0u;j<q.n;j++){for(var i=0u;i<q.n;i++){let uv=vec2f((X+(f32(i)+0.5)/n)/f32(q.Win),(Y+(f32(j)+0.5)/n)/f32(q.Hin));c+=textureSampleLevel(tx,sm,uv,0.0).rgb;}}" +
      "c/=n*n;let WH=q.W*q.H;let o=g.y*q.W+g.x;dst[o]=" + ST + "(c.r);dst[WH+o]=" + ST + "(c.g);dst[2u*WH+o]=" + ST + "(c.b);}";
  }
  function postCode(f16) {
    var ST = f16 ? "f16" : "f32";
    return (f16 ? "enable f16;" : "") + "struct R{W:u32,H:u32,y0:u32,y1:u32,r0:u32,a:u32,b:u32,c:u32};" +
      "@group(0)@binding(0)var<uniform>r:R;@group(0)@binding(1)var<storage,read>f:array<" + ST + ">;@group(0)@binding(2)var<storage,read>inp:array<" + ST + ">;@group(0)@binding(3)var out:texture_storage_2d<rgba8unorm,write>;" +
      "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){let X=g.x;let Yl=g.y+r.y0*4u;if(X>=r.W*4u||Yl>=r.y1*4u){return;}" +
      "let ix=X/4u;let iy=Yl/4u;let WH=r.W*r.H;let o=iy*r.W+ix;let s=(Yl%4u)*4u+X%4u;var c=vec3f(0.0);" +
      "for(var ch=0u;ch<3u;ch++){c[ch]=f32(f[(ch*16u+s)*WH+o])+f32(inp[ch*WH+o]);}" +
      "textureStore(out,vec2u(X,(r.r0+iy)*4u+Yl%4u),vec4f(clamp(c,vec3f(0.0),vec3f(1.0)),1.0));}";
  }
  /* Ausgabe auf eine Canvas: 1:1 (ein Abgriff) oder verkleinert (4 Abgriffe je Ausgabepunkt, bei 2:1 ein 4 × 4-Kasten) */
  var BLIT = "@group(0)@binding(0)var tx:texture_2d<f32>;@group(0)@binding(1)var sm:sampler;@group(0)@binding(2)var<uniform>d:vec4f;struct O{@builtin(position)p:vec4f,@location(0)uv:vec2f};" +
    "@vertex fn vs(@builtin(vertex_index)i:u32)->O{var P=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));var o:O;o.p=vec4f(P[i],0.,1.);o.uv=vec2f((P[i].x+1.)*.5,1.-(P[i].y+1.)*.5);return o;}" +
    "@fragment fn fs(i:O)->@location(0)vec4f{let a=textureSampleLevel(tx,sm,i.uv,0.0);" +
    "let b=(textureSampleLevel(tx,sm,i.uv+vec2f(-d.x,-d.y),0.0)+textureSampleLevel(tx,sm,i.uv+vec2f(d.x,-d.y),0.0)+textureSampleLevel(tx,sm,i.uv+vec2f(-d.x,d.y),0.0)+textureSampleLevel(tx,sm,i.uv+vec2f(d.x,d.y),0.0))*.25;" +
    "return select(a,b,d.z>0.5);}";

  function f16(h) { var s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024); }

  async function buildPipes(A, useF16) {
    var dev = A.dev;
    var cp = function (code) { return dev.createComputePipelineAsync({ layout: "auto", compute: { module: dev.createShaderModule({ code: code }), entryPoint: "main" } }); };
    var r = await Promise.all([cp(convCode(useF16)), cp(prepCode(useF16)), cp(postCode(useF16))]);
    A.conv = r[0]; A.prep = r[1]; A.post = r[2]; A.f16 = useF16; A.Win = 0;
  }
  async function aiInit(den) {
    if (AI && AI.err) return null;
    try {
      if (!AI) {
        if (!navigator.gpu) throw new Error("WebGPU");
        var ad = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!ad) throw new Error("WebGPU");
        var hasF16 = ad.features.has("shader-f16") && !window.CS_NOF16, lim = ad.limits;
        var dev = await ad.requestDevice({ requiredFeatures: hasF16 ? ["shader-f16"] : [], requiredLimits: { maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize } });
        var res = await fetch(AI_URL); if (!res.ok) throw new Error(AI_URL);
        var u16 = new Uint16Array(await res.arrayBuffer()); if (u16.length !== AI_LAYERS.n * 2) throw new Error("weights");
        var A = { dev: dev, raw: u16, den: -1, maxB: Math.min(lim.maxStorageBufferBindingSize, lim.maxBufferSize), pend: [], info: (ad.info && (ad.info.description || ((ad.info.vendor || "") + " " + (ad.info.architecture || "")).trim())) || "" };
        dev.lost.then(function () { if (AI) AI.err = true; });
        try { await buildPipes(A, hasF16); } catch (e1) { if (!hasF16) throw e1; await buildPipes(A, false); }   /* float16 geht nicht: float32 */
        var bm = dev.createShaderModule({ code: BLIT }); A.fmt = navigator.gpu.getPreferredCanvasFormat();
        A.blit = dev.createRenderPipeline({ layout: "auto", vertex: { module: bm, entryPoint: "vs" }, fragment: { module: bm, entryPoint: "fs", targets: [{ format: A.fmt }] }, primitive: { topology: "triangle-list" } });
        A.smp = dev.createSampler({ magFilter: "linear", minFilter: "linear" });
        A.wbuf = dev.createBuffer({ size: AI_LAYERS.n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        A.ubuf = []; for (var i = 0; i < 36; i++) A.ubuf.push(dev.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
        A.dbuf = [dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })];
        A.gcv = canvasEl(4, 4); A.ctx = A.gcv.getContext("webgpu"); A.ctx.configure({ device: dev, format: A.fmt, alphaMode: "opaque" });
        A.ecv = canvasEl(4, 4); A.ectx = A.ecv.getContext("webgpu"); A.ectx.configure({ device: dev, format: A.fmt, alphaMode: "opaque" });
        A.out2 = canvasEl(4, 4); A.ox = A.out2.getContext("2d");
        AI = A;
      }
      if (Math.abs(AI.den - den) > 1e-4) {                     /* Entrausch-Mischung wie im Original: (1 − e) · x4v3 + e · wdn */
        var n = AI_LAYERS.n, f = new Float32Array(n), r = AI.raw;
        for (var k = 0; k < n; k++) f[k] = (1 - den) * f16(r[k]) + den * f16(r[n + k]);
        AI.dev.queue.writeBuffer(AI.wbuf, 0, f); AI.den = den;
      }
      return AI;
    } catch (e) { AI = { err: true, msg: (e && e.message) || String(e) }; return null; }
  }
  function aiAlloc(A, Win, Hin, sw, sh) {
    if (A.Win === Win && A.Hin === Hin && A.sw === sw && A.sh === sh) return;
    var dev = A.dev, B = A.f16 ? 2 : 4;
    ["inp", "fa", "fb", "src", "out"].forEach(function (k) { if (A[k]) A[k].destroy(); });
    var rows = Math.floor(A.maxB / (64 * Win * B)) - 2 * AI_HALO; if (rows < 16) throw new Error("zu breit");
    A.rows = Math.min(Hin, rows); A.HS = Math.min(Hin, A.rows + 2 * AI_HALO);
    var al = function (n) { return Math.ceil(n / 4) * 4; };
    A.inp = dev.createBuffer({ size: al(3 * Win * A.HS * B), usage: GPUBufferUsage.STORAGE });
    A.fa = dev.createBuffer({ size: al(64 * Win * A.HS * B), usage: GPUBufferUsage.STORAGE });
    A.fb = dev.createBuffer({ size: al(64 * Win * A.HS * B), usage: GPUBufferUsage.STORAGE });
    A.src = dev.createTexture({ size: [sw, sh], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    A.out = dev.createTexture({ size: [Win * 4, Hin * 4], format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    A.Win = Win; A.Hin = Hin; A.sw = sw; A.sh = sh;
    var bg = function (pl, ents) { return dev.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: ents.map(function (r, i) { return { binding: i, resource: r }; }) }); };
    A.bConv = AI_LAYERS.map(function (l, i) { var s = i === 0 ? A.inp : i % 2 ? A.fa : A.fb, d = i % 2 ? A.fb : A.fa; return bg(A.conv, [{ buffer: A.ubuf[i] }, { buffer: A.wbuf }, { buffer: s }, { buffer: d }]); });
    A.bPrep = bg(A.prep, [{ buffer: A.ubuf[34] }, A.src.createView(), A.smp, { buffer: A.inp }]);
    A.bPost = bg(A.post, [{ buffer: A.ubuf[35] }, { buffer: A.fb }, { buffer: A.inp }, A.out.createView()]);
    A.bBlit = [bg(A.blit, [A.out.createView(), A.smp, { buffer: A.dbuf[0] }]), bg(A.blit, [A.out.createView(), A.smp, { buffer: A.dbuf[1] }])];
    A.gcv.width = Win * 4; A.gcv.height = Hin * 4; A.out2.width = Win * 4; A.out2.height = Hin * 4;
  }
  /* Netz rechnen (Ergebnis in A.out, 4·Win × 4·Hin). Alles wird nur in die Warteschlange der Grafikkarte gestellt. */
  function compute(src, sw, sh, Win, Hin) {
    var A = AI; if (!A || A.err) return null;
    aiAlloc(A, Win, Hin, sw, sh);
    var dev = A.dev, q = dev.queue, n = Math.max(1, Math.min(4, Math.round(sw / Win)));
    q.copyExternalImageToTexture({ source: src }, { texture: A.src }, [sw, sh]);
    for (var y0 = 0; y0 < Hin; y0 += A.rows) {
      var y1 = Math.min(Hin, y0 + A.rows), r0 = Math.max(0, y0 - AI_HALO), r1 = Math.min(Hin, y1 + AI_HALO), H = r1 - r0;
      q.writeBuffer(A.ubuf[34], 0, new Uint32Array([Win, H, r0, Hin, Win, n, 0, 0]));
      AI_LAYERS.forEach(function (l, i) { q.writeBuffer(A.ubuf[i], 0, new Uint32Array([Win, H, l.ci, l.co, l.w, l.b, l.a, i < 33 ? 1 : 0])); });
      q.writeBuffer(A.ubuf[35], 0, new Uint32Array([Win, H, y0 - r0, y1 - r0, r0, 0, 0, 0]));
      var enc = dev.createCommandEncoder(), ps = enc.beginComputePass();
      ps.setPipeline(A.prep); ps.setBindGroup(0, A.bPrep); ps.dispatchWorkgroups(Math.ceil(Win / 16), Math.ceil(H / 16));
      ps.setPipeline(A.conv);
      for (var i = 0; i < AI_LAYERS.length; i++) { ps.setBindGroup(0, A.bConv[i]); ps.dispatchWorkgroups(Math.ceil(Win / 16), Math.ceil(H / 16), Math.ceil(AI_LAYERS[i].co / 16)); }
      ps.setPipeline(A.post); ps.setBindGroup(0, A.bPost); ps.dispatchWorkgroups(Math.ceil(Win * 4 / 16), Math.ceil((y1 - y0) * 4 / 16));
      ps.end(); q.submit([enc.finish()]);
    }
    return A;
  }
  function blitTo(A, ctx, which, W, H) {
    var q = A.dev.queue, down = W < A.Win * 4 - 0.5;
    q.writeBuffer(A.dbuf[which], 0, new Float32Array([0.25 / W, 0.25 / H, down ? 1 : 0, 0]));
    var e2 = A.dev.createCommandEncoder(), rp = e2.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
    rp.setPipeline(A.blit); rp.setBindGroup(0, A.bBlit[which]); rp.draw(3); rp.end(); q.submit([e2.finish()]);
    A.pend.push(q.onSubmittedWorkDone());
  }
  /* Ergebnis in voller Netzgröße als normale Canvas (für Zeichnen auf eine 2D-Canvas, z. B. SkapeForm mit Animationen) */
  function aiRun(src, sw, sh, Win, Hin) {
    var A = compute(src, sw, sh, Win, Hin); if (!A) return null;
    blitTo(A, A.ctx, 0, Win * 4, Hin * 4);
    A.ox.drawImage(A.gcv, 0, 0);                          /* im selben Schritt in eine normale Canvas kopieren */
    return A.out2;
  }
  /* Ergebnis direkt in Ausgabegröße als VideoFrame (für den Encoder, ohne Umweg über eine 2D-Canvas) */
  function aiFrame(src, sw, sh, Win, Hin, OW, OH, init) {
    var A = compute(src, sw, sh, Win, Hin); if (!A) return null;
    if (A.ecv.width !== OW || A.ecv.height !== OH) { A.ecv.width = OW; A.ecv.height = OH; }
    blitTo(A, A.ectx, 1, OW, OH);
    if (!A.noVF && !window.CS_NOVF) { try { return new VideoFrame(A.ecv, init); } catch (e) { A.noVF = true; } }
    if (!A.fc || A.fc.width !== OW || A.fc.height !== OH) { A.fc = canvasEl(OW, OH); A.fx = A.fc.getContext("2d", { alpha: false }); }
    A.fx.drawImage(A.ecv, 0, 0); return new VideoFrame(A.fc, init);
  }
  async function throttle(max) {
    var A = AI; if (!A || !A.pend) return;
    max = max == null ? INFLIGHT : max;
    while (A.pend.length > max) await A.pend.shift();
  }

  window.CSEsrgan = {
    init: aiInit, run: aiRun, frame: aiFrame, throttle: throttle,
    idle: function () { return throttle(0); },
    info: function () { return AI && !AI.err ? { f16: !!AI.f16, adapter: AI.info, directFrames: !AI.noVF } : null; },
    error: function () { return AI && AI.err ? (AI.msg || "WebGPU") : ""; },
    available: function () { return !!navigator.gpu; }
  };
})();
