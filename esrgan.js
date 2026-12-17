/* Color Space · KI-Aufwertung mit Real-ESRGAN „realesr-general-x4v3“ (Xintao Wang, BSD-3, siehe skapeform-ai/LICENSE-Real-ESRGAN.txt).
   Gemeinsames Modul (seit EZ Crop v0.5): rechnet ein Bild per WebGPU durch das Netz und vergrößert es ×4.
   Nutzung: await CSEsrgan.init(entrauschen 0…1) → Objekt oder null; CSEsrgan.run(quelle, sw, sh, Win, Hin) → Canvas (4·Win × 4·Hin), synchron;
   danach vor dem nächsten Bild await CSEsrgan.idle(). CSEsrgan.error() liefert den Grund, falls es nicht geht.
   Gleiche Rechnung wie in SkapeForm (dort fest eingebaut). Gewichte: skapeform-ai/realesr-general-x4v3.bin. */
(function () {
  "use strict";
  function canvasEl(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  /* Real-ESRGAN „realesr-general-x4v3“ (SRVGGNetCompact, BSD-3, Xintao Wang) als WebGPU-Rechnung im Browser.
     Netz: Faltung 3→64, 32 × (Faltung 64→64 + PReLU), Faltung 64→48, Pixel-Shuffle ×4, plus das ×4 vergrößerte Eingangsbild.
     Gewichte: skapeform-ai/realesr-general-x4v3.bin (float16, erst x4v3, dann die Entrausch-Variante wdn). Der Entrausch-Regler
     mischt beide wie im Original (Gewichte = (1 − e) · x4v3 + e · wdn). Gerechnet wird in Streifen mit 36 Zeilen Überlappung,
     damit große Bilder in die Speichergrenzen der Grafikkarte passen; die Ränder der Streifen sind dadurch exakt. */
  var AI = null, AI_HALO = 36, AI_URL = "skapeform-ai/realesr-general-x4v3.bin";
  var AI_LAYERS = (function () {
    var L = [], off = 0, ci = 3;
    for (var i = 0; i < 34; i++) {
      var co = i === 33 ? 48 : 64, l = { ci: ci, co: co, w: off }; off += co * ci * 9; l.b = off; off += co;
      if (i < 33) { l.a = off; off += co; } else l.a = 0;
      L.push(l); ci = co;
    }
    L.n = off; return L;
  })();
  var AI_CONV = "struct P{W:u32,H:u32,CI:u32,CO:u32,wo:u32,bo:u32,ao:u32,act:u32};" +
    "@group(0)@binding(0)var<uniform>p:P;@group(0)@binding(1)var<storage,read>wt:array<f32>;@group(0)@binding(2)var<storage,read>src:array<f32>;@group(0)@binding(3)var<storage,read_write>dst:array<f32>;" +
    "var<workgroup>tile:array<f32,2592>;var<workgroup>wsh:array<f32,1152>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u,@builtin(local_invocation_id)l:vec3u,@builtin(workgroup_id)wg:vec3u,@builtin(local_invocation_index)li:u32){" +
    "let co0=wg.z*16u;let ox=i32(wg.x*16u)-1;let oy=i32(wg.y*16u)-1;let WH=p.W*p.H;var acc:array<f32,16>;for(var k=0u;k<16u;k++){acc[k]=0.0;}" +
    "for(var c0=0u;c0<p.CI;c0+=8u){let nc=min(8u,p.CI-c0);" +
    "for(var i=li;i<2592u;i+=256u){let c=i/324u;let r=i%324u;let sx=ox+i32(r%18u);let sy=oy+i32(r/18u);var v=0.0;" +
    "if(c<nc&&sx>=0&&sy>=0&&sx<i32(p.W)&&sy<i32(p.H)){v=src[(c0+c)*WH+u32(sy)*p.W+u32(sx)];}tile[i]=v;}" +
    "for(var i=li;i<1152u;i+=256u){let co=i/72u;let r=i%72u;let c=r/9u;let t=r%9u;var v=0.0;" +
    "if(co0+co<p.CO&&c<nc){v=wt[p.wo+((co0+co)*p.CI+c0+c)*9u+t];}wsh[i]=v;}" +
    "workgroupBarrier();" +
    "for(var c=0u;c<nc;c++){for(var t=0u;t<9u;t++){let v=tile[c*324u+(l.y+t/3u)*18u+l.x+t%3u];let wb=c*9u+t;" +
    "for(var k=0u;k<16u;k++){acc[k]+=v*wsh[k*72u+wb];}}}" +
    "workgroupBarrier();}" +
    "if(g.x<p.W&&g.y<p.H){for(var k=0u;k<16u;k++){let co=co0+k;if(co<p.CO){var o=acc[k]+wt[p.bo+co];if(p.act==1u&&o<0.0){o=o*wt[p.ao+co];}dst[co*WH+g.y*p.W+g.x]=o;}}}}";
  var AI_PREP = "struct Q{W:u32,H:u32,r0:u32,Hin:u32,Win:u32,n:u32,a:u32,b:u32};" +
    "@group(0)@binding(0)var<uniform>q:Q;@group(0)@binding(1)var tx:texture_2d<f32>;@group(0)@binding(2)var sm:sampler;@group(0)@binding(3)var<storage,read_write>dst:array<f32>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){if(g.x>=q.W||g.y>=q.H){return;}" +
    "let Y=f32(q.r0+g.y);let X=f32(g.x);var c=vec3f(0.0);let n=f32(q.n);" +
    "for(var j=0u;j<q.n;j++){for(var i=0u;i<q.n;i++){let uv=vec2f((X+(f32(i)+0.5)/n)/f32(q.Win),(Y+(f32(j)+0.5)/n)/f32(q.Hin));c+=textureSampleLevel(tx,sm,uv,0.0).rgb;}}" +
    "c/=n*n;let WH=q.W*q.H;let o=g.y*q.W+g.x;dst[o]=c.r;dst[WH+o]=c.g;dst[2u*WH+o]=c.b;}";
  var AI_POST = "struct R{W:u32,H:u32,y0:u32,y1:u32,r0:u32,a:u32,b:u32,c:u32};" +
    "@group(0)@binding(0)var<uniform>r:R;@group(0)@binding(1)var<storage,read>f:array<f32>;@group(0)@binding(2)var<storage,read>inp:array<f32>;@group(0)@binding(3)var out:texture_storage_2d<rgba8unorm,write>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){let X=g.x;let Yl=g.y+r.y0*4u;if(X>=r.W*4u||Yl>=r.y1*4u){return;}" +
    "let ix=X/4u;let iy=Yl/4u;let WH=r.W*r.H;let o=iy*r.W+ix;let s=(Yl%4u)*4u+X%4u;var c=vec3f(0.0);" +
    "for(var ch=0u;ch<3u;ch++){c[ch]=f[(ch*16u+s)*WH+o]+inp[ch*WH+o];}" +
    "textureStore(out,vec2u(X,(r.r0+iy)*4u+Yl%4u),vec4f(clamp(c,vec3f(0.0),vec3f(1.0)),1.0));}";
  var AI_BLIT = "@group(0)@binding(0)var tx:texture_2d<f32>;@group(0)@binding(1)var sm:sampler;struct O{@builtin(position)p:vec4f,@location(0)uv:vec2f};" +
    "@vertex fn vs(@builtin(vertex_index)i:u32)->O{var P=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));var o:O;o.p=vec4f(P[i],0.,1.);o.uv=vec2f((P[i].x+1.)*.5,1.-(P[i].y+1.)*.5);return o;}" +
    "@fragment fn fs(i:O)->@location(0)vec4f{return textureSampleLevel(tx,sm,i.uv,0.0);}";
  function f16(h) { var s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024); }
  async function aiInit(den) {
    if (AI && AI.err) return null;
    try {
      if (!AI) {
        if (!navigator.gpu) throw new Error("WebGPU");
        var ad = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!ad) throw new Error("WebGPU");
        var lim = ad.limits, dev = await ad.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize } });
        var res = await fetch(AI_URL); if (!res.ok) throw new Error(AI_URL);
        var u16 = new Uint16Array(await res.arrayBuffer()); if (u16.length !== AI_LAYERS.n * 2) throw new Error("weights");
        var A = { dev: dev, raw: u16, den: -1, maxB: Math.min(lim.maxStorageBufferBindingSize, lim.maxBufferSize) };
        var cp = function (code) { var m = dev.createShaderModule({ code: code }); return dev.createComputePipeline({ layout: "auto", compute: { module: m, entryPoint: "main" } }); };
        A.conv = cp(AI_CONV); A.prep = cp(AI_PREP); A.post = cp(AI_POST);
        var bm = dev.createShaderModule({ code: AI_BLIT }); A.fmt = navigator.gpu.getPreferredCanvasFormat();
        A.blit = dev.createRenderPipeline({ layout: "auto", vertex: { module: bm, entryPoint: "vs" }, fragment: { module: bm, entryPoint: "fs", targets: [{ format: A.fmt }] }, primitive: { topology: "triangle-list" } });
        A.smp = dev.createSampler({ magFilter: "linear", minFilter: "linear" });
        A.wbuf = dev.createBuffer({ size: AI_LAYERS.n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        A.ubuf = []; for (var i = 0; i < 36; i++) A.ubuf.push(dev.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
        A.gcv = canvasEl(4, 4); A.ctx = A.gcv.getContext("webgpu"); A.ctx.configure({ device: dev, format: A.fmt, alphaMode: "opaque" });
        A.out2 = canvasEl(4, 4); A.ox = A.out2.getContext("2d");
        dev.lost.then(function () { if (AI) AI.err = true; });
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
    var dev = A.dev;
    ["inp", "fa", "fb", "src", "out"].forEach(function (k) { if (A[k]) A[k].destroy(); });
    var rows = Math.floor(A.maxB / (64 * Win * 4)) - 2 * AI_HALO; if (rows < 16) throw new Error("zu breit");
    A.rows = Math.min(Hin, rows); A.HS = Math.min(Hin, A.rows + 2 * AI_HALO);
    A.inp = dev.createBuffer({ size: 3 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.fa = dev.createBuffer({ size: 64 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.fb = dev.createBuffer({ size: 64 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.src = dev.createTexture({ size: [sw, sh], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    A.out = dev.createTexture({ size: [Win * 4, Hin * 4], format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    A.Win = Win; A.Hin = Hin; A.sw = sw; A.sh = sh;
    var bg = function (pl, ents) { return dev.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: ents.map(function (r, i) { return { binding: i, resource: r }; }) }); };
    A.bConv = AI_LAYERS.map(function (l, i) { var s = i === 0 ? A.inp : i % 2 ? A.fa : A.fb, d = i % 2 ? A.fb : A.fa; return bg(A.conv, [{ buffer: A.ubuf[i] }, { buffer: A.wbuf }, { buffer: s }, { buffer: d }]); });
    A.bPrep = bg(A.prep, [{ buffer: A.ubuf[34] }, A.src.createView(), A.smp, { buffer: A.inp }]);
    A.bPost = bg(A.post, [{ buffer: A.ubuf[35] }, { buffer: A.fb }, { buffer: A.inp }, A.out.createView()]);
    A.bBlit = bg(A.blit, [A.out.createView(), A.smp]);
    A.gcv.width = Win * 4; A.gcv.height = Hin * 4; A.out2.width = Win * 4; A.out2.height = Hin * 4;
  }
  /* Rechnet ein Quellbild (Canvas, VideoFrame oder Video in sw × sh) auf Win × Hin verkleinert durch das Netz und gibt eine Canvas in 4 × Win × 4 × Hin zurück. */
  function aiRun(src, sw, sh, Win, Hin) {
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
    var e2 = dev.createCommandEncoder(), rp = e2.beginRenderPass({ colorAttachments: [{ view: A.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
    rp.setPipeline(A.blit); rp.setBindGroup(0, A.bBlit); rp.draw(3); rp.end(); q.submit([e2.finish()]);
    A.ox.drawImage(A.gcv, 0, 0);                          /* im selben Schritt in eine normale Canvas kopieren */
    return A.out2;
  }

  window.CSEsrgan = {
    init: aiInit, run: aiRun,
    idle: function () { return AI && AI.dev ? AI.dev.queue.onSubmittedWorkDone() : Promise.resolve(); },
    error: function () { return AI && AI.err ? (AI.msg || "WebGPU") : ""; },
    available: function () { return !!navigator.gpu; }
  };
})();
