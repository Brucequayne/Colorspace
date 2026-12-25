// ===== main.js · The Rivals: Hülle (Start, Zustände, Schleife, Gestaltung, Maps laden, Style-Editor) =====
import { RIV, KEYS, store, el, t } from "riv/core.js";
import { Engine } from "riv/engine.js";
import { World } from "riv/world.js";
import { Menu } from "riv/menu.js";
import { Play } from "riv/play.js";
import { Replay } from "riv/replay.js";
import { Editor } from "riv/editor.js";
import { WeaponEd } from "riv/weaponed.js";
import { StyleSystem } from "riv/style.js";
import { StyleEditor } from "riv/styleui.js";
import { loadGfx, applyGfx, GfxPanel } from "riv/gfx.js";
import { MAPS } from "riv/maps.js";
import { Sfx } from "riv/weapons.js";

const ACC = "#E2621B";
// ---------- Design v0.22: modern, ruhig, abgerundet (angelehnt an WeFX), dunkel für das Spiel ----------
const DESIGN = `
.rv-root{--pan:rgba(17,18,21,.88);--pan2:rgba(255,255,255,.05);--ln:rgba(255,255,255,.08);--ln2:rgba(255,255,255,.16);--ink:#F1EFEA;--soft:#9EA2A9;--acc:#ED6A5E;--accs:rgba(237,106,94,.18);font-size:13px;letter-spacing:.005em}
.rv-root button{border-radius:10px;background:var(--pan2);border:1px solid var(--ln);color:var(--ink);padding:8px 12px;transition:background .12s,border-color .12s,color .12s}
.rv-root button:hover{background:rgba(255,255,255,.1);border-color:var(--ln2)}
.rv-root button[aria-pressed=true]{background:var(--accs);border-color:rgba(237,106,94,.6);color:#fff}
.rv-root .rv-pri{background:var(--acc);border-color:var(--acc);color:#fff;border-radius:999px;padding-left:16px;padding-right:16px}.rv-root .rv-pri:hover{background:#F27E73;border-color:#F27E73}
.rv-root input[type=text],.rv-root input[type=password],.rv-root input[type=number],.rv-root select{border-radius:8px;background:rgba(255,255,255,.06);border:1px solid var(--ln)}
.rv-root input[type=range]{accent-color:var(--acc);height:18px}
.rv-seg{gap:2px;padding:3px;background:rgba(255,255,255,.04);border:1px solid var(--ln);border-radius:11px}.rv-seg button{border:0!important;background:transparent;border-radius:8px}.rv-seg button+button{border-left:0}
.rv-seg button[aria-pressed=true]{background:var(--ink);color:#141518}
.rv-toast{border-radius:999px;border:0;background:rgba(20,21,24,.94);box-shadow:0 8px 28px rgba(0,0,0,.35),inset 0 0 0 1px var(--accs)}
.rv-card{border-radius:18px;background:#111215;border:1px solid var(--ln);padding:22px 24px}
.rv-mtop nav{background:rgba(255,255,255,.04);border:1px solid var(--ln);border-radius:999px;padding:4px}.rv-mtop nav button{border:0!important;border-radius:999px;padding:9px 18px;font-size:15px}
.rv-mtop nav button[aria-pressed=true]{background:var(--ink);color:#141518}
.rv-mode{border-radius:16px!important}.rv-bigcode{border-radius:14px}.rv-stat div{border-radius:99px;overflow:hidden}.rv-stat i{border-radius:99px}
.rv-box,.rv-board{border-radius:18px;border:1px solid var(--ln);background:rgba(17,18,21,.94);box-shadow:0 20px 60px rgba(0,0,0,.45)}
.rv-top,.rv-feed div,.rv-click{border-radius:999px;backdrop-filter:blur(8px)}.rv-hpbar{border-radius:99px;overflow:hidden;border:0;background:rgba(255,255,255,.14)}.rv-hpbar i{border-radius:99px}.rv-rl,.rv-rl i{border-radius:99px}
.rv-rx{border-top:0;background:var(--pan);backdrop-filter:blur(12px);border-radius:18px 18px 0 0}
.rv-se{right:10px;top:10px;bottom:106px;border-radius:18px;border:1px solid var(--ln);background:var(--pan);backdrop-filter:blur(14px);box-shadow:0 20px 50px rgba(0,0,0,.4);overflow:hidden}
.rv-sehead{border-bottom:1px solid var(--ln)}.rv-setabs{border-bottom:1px solid var(--ln)}.rv-seart{border-radius:12px}
.rv-gfx{bottom:10px}.rv-gfx .rv-sebody h4{margin:18px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--soft)}
/* Editor */
.rv-brand{left:18px;top:16px}
.rv-tools{left:12px;top:48px;gap:2px;padding:6px;background:var(--pan);border:1px solid var(--ln);border-radius:18px;backdrop-filter:blur(14px);max-height:calc(100% - 60px);overflow-y:auto;scrollbar-width:none;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.rv-tl{position:relative;width:70px;min-height:50px;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:5px 2px!important;border:0!important;background:transparent!important;border-radius:12px!important}
.rv-tl:hover{background:rgba(255,255,255,.08)!important}.rv-tl[aria-pressed=true]{background:var(--acc)!important;color:#fff}
.rv-tl span{font-size:10.5px;font-weight:600;line-height:1.1;text-align:center}.rv-tl kbd{position:absolute;right:5px;top:4px;font:600 8.5px var(--f-body,system-ui);opacity:.45}
.rv-tl svg{width:20px!important;height:20px!important}.rv-sep{height:1px!important;margin:4px 8px;background:var(--ln)}
.rv-ur{display:flex;gap:2px}.rv-tlh{width:34px!important;min-height:44px}.rv-tlh span{font-size:9.5px}
.rv-right{top:10px;right:10px;gap:4px;padding:5px;background:var(--pan);border:1px solid var(--ln);border-radius:16px;backdrop-filter:blur(14px);flex-wrap:wrap;justify-content:flex-end;max-width:calc(100% - 330px)}
.rv-tb{height:38px!important;border-radius:11px!important;border:0!important;background:transparent!important;font-size:12.5px!important;gap:6px!important;padding:0 11px!important}.rv-tb:hover{background:rgba(255,255,255,.08)!important}
.rv-tb.rv-pri{background:var(--acc)!important;color:#fff;border-radius:999px!important;padding:0 16px!important}.rv-tb svg{width:18px!important;height:18px!important}
.rv-pop,.rv-brush,.rv-props{top:66px;right:10px;border-radius:16px;border:1px solid var(--ln);background:var(--pan);backdrop-filter:blur(14px);padding:14px 16px;box-shadow:0 16px 40px rgba(0,0,0,.35)}
.rv-brush,.rv-props{width:290px}.rv-brush h3,.rv-props h3,.rv-pop b{font-size:15px;color:#fff;margin:0 0 10px}
.rv-bl{margin:12px 0 4px}.rv-layers{gap:4px}.rv-layers button{border-radius:10px}.rv-layers i{border-radius:4px;border:0}
.rv-ctx{top:64px;padding:5px;background:var(--pan);border:1px solid var(--ln);border-radius:16px;backdrop-filter:blur(14px)}.rv-ctx .rv-ib{border-radius:10px}
.rv-sw{border-radius:8px!important}.rv-cust{border-radius:8px!important}
.rv-ib{border-radius:10px}.rv-hint{left:104px}
.rv-prog{border-radius:99px;overflow:hidden;border:0;background:rgba(255,255,255,.08)}.rv-dimlab{border-radius:8px}
.rv-how{margin:8px 0;background:rgba(255,255,255,.04);border-radius:10px;padding:6px 10px}.rv-how summary{cursor:pointer;font-weight:700;color:var(--ink);list-style:none}
.rv-ok{color:#8FCB8A!important;font-weight:600}.rv-warnt{color:#E8C547!important;font-weight:600}
/* Waffen-Editor */
.rv-wemod{border-radius:16px}.rv-wemod{background:var(--pan);border:1px solid var(--ln);backdrop-filter:blur(14px)}
`;
const CSS = `
.rv-root{position:fixed;inset:0;z-index:30;background:#000;color:#ECEAE4;font:500 13px var(--f-body,system-ui,sans-serif);overflow:hidden;user-select:none;-webkit-user-select:none}
.rv-root *{box-sizing:border-box;font-style:normal}
.rv-cv{position:absolute;inset:0;width:100%;height:100%;display:block;outline:0}
.rv-root[data-mode=menu] .rv-cv{visibility:hidden}
.rv-ui{position:absolute;inset:0;pointer-events:none}.rv-ui>*{pointer-events:none}.rv-ui>*>*{pointer-events:auto}
.rv-root button{font:600 12px var(--f-body,system-ui,sans-serif);color:#ECEAE4;background:rgba(24,25,28,.86);border:1px solid #3A3D42;padding:7px 11px;cursor:pointer}
.rv-root button:hover{border-color:#8A8E96}.rv-root button[aria-pressed=true]{background:#ECEAE4;color:#141518;border-color:#ECEAE4}
.rv-root button:disabled{opacity:.4;cursor:default}.rv-root .rv-pri{background:${ACC};border-color:${ACC};color:#fff}.rv-root .rv-pri:hover{border-color:#fff}
.rv-root input[type=range]{width:100%;accent-color:${ACC};margin:2px 0 6px}
.rv-root input[type=text],.rv-root input[type=password],.rv-root input[type=number],.rv-root select{width:100%;background:#1B1C1F;color:#ECEAE4;border:1px solid #3A3D42;padding:7px 8px;font:500 13px var(--f-body,system-ui,sans-serif);user-select:text}
.rv-toast{position:absolute;left:50%;top:70px;transform:translateX(-50%);background:rgba(20,21,24,.92);border:1px solid ${ACC};padding:9px 15px;font-weight:600;pointer-events:none!important;z-index:40}
.rv-seg{display:flex;flex-wrap:wrap}.rv-seg button{flex:1 1 auto}.rv-seg button+button{border-left:0}
.rv-chk{display:flex!important;align-items:center;gap:7px;cursor:pointer;margin:10px 0!important;font-weight:600}.rv-chk input{accent-color:${ACC};margin:0}
.rv-dim{color:#8A8E96}.rv-err{color:#ED6A5E;font-weight:600;min-height:1em}
/* Menü */
.rv-menu{position:absolute;inset:0;background:#000;display:flex;flex-direction:column}
.rv-mtop{display:flex;align-items:center;gap:28px;padding:22px 5vw 0}
.rv-mtop h1{margin:0;font:800 30px var(--f-display,system-ui,sans-serif);letter-spacing:.06em;color:#fff;white-space:nowrap}.rv-mtop h1 b{color:${ACC}}
.rv-mtop nav{display:flex;gap:2px}.rv-mtop nav button{background:none;border:0;border-bottom:3px solid transparent;font-size:16px;padding:12px 16px;color:#A9ACB2}
.rv-mtop nav button[aria-pressed=true]{background:none;color:#fff;border-bottom-color:${ACC}}
.rv-devtab{margin-left:auto;opacity:.18;background:none!important;border:0!important;font-size:11px!important}.rv-devtab:hover,.rv-devtab[aria-pressed=true]{opacity:.85;color:#fff!important}
.rv-mbody{flex:1;overflow-y:auto;padding:28px 5vw}
.rv-card{background:#0E0F11;border:1px solid #26282C;padding:20px;max-width:560px;display:flex;flex-direction:column;gap:6px}
.rv-card h2{margin:0 0 6px;font:800 20px var(--f-display,system-ui,sans-serif);color:#fff}.rv-card p{margin:2px 0 6px;color:#A9ACB2;line-height:1.45}
.rv-two{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}.rv-two>.rv-card{flex:1 1 320px}.rv-card.rv-two{max-width:860px;flex-direction:row}.rv-card.rv-two>div{flex:1 1 300px;display:flex;flex-direction:column;gap:6px}
.rv-l{display:flex;justify-content:space-between;color:#A9ACB2;font-weight:600;margin:8px 0 2px}.rv-l em{color:#ECEAE4}
.rv-big{font-size:15px!important;padding:12px 16px!important;margin-top:10px}
.rv-row{display:flex;gap:6px;align-items:center}.rv-col{display:flex;flex-direction:column;gap:6px}
.rv-modes{display:flex;flex-wrap:wrap;gap:10px}.rv-mode{display:flex!important;flex-direction:column;align-items:flex-start;gap:6px;width:240px;min-height:120px;padding:16px!important;text-align:left;border-color:#3A3D42!important}
.rv-mode b{font:800 20px var(--f-display,system-ui,sans-serif);color:#fff}.rv-mode span{color:#A9ACB2;font-weight:500;line-height:1.4}.rv-mode:hover{border-color:${ACC}!important}
.rv-soon{background:transparent;border:1px dashed #33363B;opacity:.6}
.rv-maps{display:flex;flex-wrap:wrap;gap:6px}.rv-maps button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;min-width:150px}.rv-maps small{font-weight:500;opacity:.75}
.rv-code{font:800 22px ui-monospace,monospace!important;letter-spacing:.25em;text-transform:uppercase}
.rv-bigcode{flex:1;font:800 40px ui-monospace,monospace;letter-spacing:.2em;color:#fff;background:#141518;border:1px solid ${ACC};padding:6px 14px;user-select:text}
.rv-plist{list-style:none;margin:8px 0;padding:0}.rv-plist li{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #1F2124;font-weight:600}.rv-plist i{width:12px;height:12px;display:inline-block}.rv-plist em{color:${ACC};font-size:11px}
.rv-card .rv-row button{margin:6px 6px 0 0}.rv-test{list-style:none;margin:10px 0;padding:0}.rv-test li{display:flex;justify-content:space-between;gap:14px;padding:7px 0;border-bottom:1px solid #2A2C30}.rv-test b{color:#8A8E96;text-align:right}.rv-test small{font-weight:500;color:#8A8E96}.rv-test .rv-tok b{color:#7FC08A}.rv-test .rv-tnein b{color:#ED6A5E}.rv-test .rv-tlauf b{color:#E8A04A}.rv-terg{font-weight:700}
.rv-link{background:none!important;border:0!important;color:#A9ACB2!important;padding:8px 0!important;text-align:left}
.rv-wsel{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}
.rv-stat{display:grid;grid-template-columns:100px 1fr 34px;align-items:center;gap:8px;margin:3px 0}.rv-stat span{color:#C6C5B9;font-weight:600}.rv-stat div{height:8px;background:#1B1C1F}.rv-stat i{display:block;height:100%;background:${ACC}}.rv-stat b{text-align:right}
.rv-wfacts{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;color:#A9ACB2}.rv-wfacts b{color:#fff}
.rv-mfoot{display:flex;justify-content:space-between;gap:16px;padding:14px max(5vw,250px) 14px 5vw;color:#6E7176;font-size:12px}.rv-mfoot a{color:#A9ACB2;text-decoration:none;font-weight:600}.rv-mfoot a:hover{color:#fff}
/* Spiel-HUD */
.rv-hud{position:absolute;inset:0}.rv-hud>*{pointer-events:none}
.rv-xh{position:absolute;left:50%;top:50%;width:0;height:0;--g:6px}.rv-bd{position:absolute;left:-4px;top:-4px;width:8px;height:8px;border:1.5px solid rgba(255,255,255,.9);box-shadow:0 0 0 1px rgba(0,0,0,.45);pointer-events:none;opacity:0;transition:border-color .1s}.rv-bd.rv-blk{border-color:#ED6A5E}.rv-xh i{position:absolute;background:#fff;box-shadow:0 0 2px rgba(0,0,0,.7)}
.rv-xh i:nth-child(1){width:2px;height:8px;left:-1px;top:calc(-1 * var(--g) - 8px)}.rv-xh i:nth-child(2){width:2px;height:8px;left:-1px;top:var(--g)}
.rv-xh i:nth-child(3){height:2px;width:8px;top:-1px;left:calc(-1 * var(--g) - 8px)}.rv-xh i:nth-child(4){height:2px;width:8px;top:-1px;left:var(--g)}
.rv-xh b{position:absolute;left:-10px;top:-10px;width:20px;height:20px;opacity:0;transition:opacity .08s;background:linear-gradient(45deg,transparent 45%,#fff 45%,#fff 55%,transparent 55%),linear-gradient(-45deg,transparent 45%,#fff 45%,#fff 55%,transparent 55%)}
.rv-xh b.rv-head{background:linear-gradient(45deg,transparent 43%,#ED6A5E 43%,#ED6A5E 57%,transparent 57%),linear-gradient(-45deg,transparent 43%,#ED6A5E 43%,#ED6A5E 57%,transparent 57%)}
.rv-hurt{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,rgba(160,20,10,0) 50%,rgba(160,20,10,.6) 100%)}
.rv-dmgdir{position:absolute;left:50%;top:50%}.rv-dmgdir i{position:absolute;left:-60px;top:-110px;width:120px;height:16px;transform-origin:60px 110px;background:radial-gradient(ellipse at 50% 0,rgba(237,106,94,.9),rgba(237,106,94,0) 70%);animation:rvfade .9s forwards}
@keyframes rvfade{to{opacity:0}}
.rv-hp{position:absolute;left:28px;bottom:26px;display:flex;align-items:center;gap:10px}.rv-hpbar{width:220px;height:10px;background:rgba(20,21,24,.6);border:1px solid rgba(255,255,255,.2)}.rv-hpbar i{display:block;height:100%;background:#ECEAE4;transition:width .15s}
.rv-hp b{font:800 26px var(--f-display,system-ui,sans-serif);text-shadow:0 1px 6px rgba(0,0,0,.6);min-width:50px}
.rv-ammo{position:absolute;right:28px;bottom:22px;text-align:right;text-shadow:0 1px 6px rgba(0,0,0,.6)}.rv-ammo span{display:block;font-weight:700;opacity:.85}.rv-ammo b{font:800 40px var(--f-display,system-ui,sans-serif)}.rv-ammo em{font-weight:700;opacity:.7;margin-left:6px;font-size:16px}
.rv-ammo small{display:block;color:#E8C547;font-weight:700}.rv-rl{width:160px;height:4px;background:rgba(255,255,255,.2);margin:4px 0 0 auto}.rv-rl i{display:block;height:100%;background:#E8C547;width:0}
.rv-top{position:absolute;left:50%;top:14px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;background:rgba(14,15,17,.6);padding:6px 14px;font-weight:700;white-space:nowrap}.rv-top b{font-size:18px;color:#fff}.rv-top em{display:flex;align-items:center;gap:6px;color:#C6C5B9}.rv-top i{width:10px;height:10px;display:inline-block}
.rv-feed{position:absolute;right:18px;top:16px;display:flex;flex-direction:column;align-items:flex-end;gap:4px}.rv-feed div{background:rgba(14,15,17,.65);padding:4px 10px;font-weight:600}.rv-feed span{color:#A9ACB2;margin:0 6px}.rv-feed .rv-info{color:#C6C5B9}
.rv-msg{position:absolute;left:50%;top:60%;transform:translateX(-50%);font:700 16px var(--f-body,system-ui);text-shadow:0 1px 8px rgba(0,0,0,.7);white-space:nowrap}
.rv-spd{position:absolute;left:28px;top:16px;font:600 12px ui-monospace,monospace;text-shadow:0 1px 4px #000;opacity:.85}
.rv-keys{position:absolute;left:50%;bottom:70px;transform:translateX(-50%);max-width:min(860px,80vw);text-align:center;font-size:12px;opacity:.75;text-shadow:0 1px 5px rgba(0,0,0,.8);transition:opacity 1.5s}
.rv-click{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);background:rgba(20,21,24,.85);padding:12px 18px;font-weight:700;font-size:15px}.rv-click[hidden]{display:none}
.rv-board{position:absolute;left:50%;top:18%;transform:translateX(-50%);min-width:420px;background:rgba(14,15,17,.88);border:1px solid #2E3035;padding:14px 18px}.rv-board[hidden]{display:none}.rv-board h3{margin:0 0 8px}
.rv-tab{width:100%;border-collapse:collapse}.rv-tab th,.rv-tab td{padding:5px 8px;text-align:left;border-bottom:1px solid #22252A}.rv-tab th{color:#8A8E96;font-size:11px}.rv-tab td i{display:inline-block;width:10px;height:10px;margin-right:8px}.rv-tab .rv-me td{color:${ACC};font-weight:700}
.rv-over{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,11,13,.45);pointer-events:auto!important}.rv-over[hidden]{display:none}
.rv-box{display:flex;flex-direction:column;gap:6px;min-width:300px;background:rgba(18,19,22,.96);border:1px solid #3A3D42;padding:20px}.rv-box h2{margin:0 0 8px;font:800 24px var(--f-display,system-ui,sans-serif)}.rv-box button{padding:10px!important;font-size:14px!important}
/* Replay */
.rv-rx{position:absolute;left:0;right:0;bottom:0;background:rgba(14,15,17,.92);border-top:1px solid #2E3035;padding:8px 14px;display:flex;flex-direction:column;gap:6px;z-index:6}
.rv-rxrow{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.rv-rxrow b{margin-right:10px}.rv-rxrow input[type=range]{flex:1;margin:0 10px}.rv-rxrow select{width:auto;min-width:120px}.rv-sp{flex:0 0 14px}
.rv-rxhelp{font-size:11px;color:#8A8E96}
/* Style-Editor (aus Euro Flight Simulator) */
.rv-row{display:block;margin:10px 0 0}.rv-row span{display:flex;justify-content:space-between;font-weight:600;font-size:12px}.rv-row em{color:#A9ACB2}
.rv-btns{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}.rv-btns.rv-col{flex-direction:column}
.rv-se{position:absolute;right:0;top:0;bottom:96px;width:min(400px,100vw);display:flex;flex-direction:column;background:rgba(18,19,22,.95);border-left:1px solid #2E3035;z-index:7}
.rv-sehead{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #2E3035}.rv-sehead b{white-space:nowrap;color:#fff}.rv-sehead input{flex:1;min-width:0;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:5px 7px;font:500 12px var(--f-body,system-ui)}
.rv-selayers{display:flex;align-items:center;gap:4px;padding:8px 12px 0;font-size:12px;color:#A9ACB2}.rv-selayers span{margin-right:4px}.rv-selayers button{padding:4px 10px!important}.rv-selayers .rv-seoff{opacity:.55}
.rv-setabs{display:flex;flex-wrap:wrap;gap:3px;padding:8px 12px;border-bottom:1px solid #2E3035}.rv-setabs button{padding:5px 8px!important;font-size:12px!important}
.rv-sebody{flex:1;overflow-y:auto;padding:4px 12px 14px;scrollbar-width:thin}.rv-sebody h4{margin:16px 0 2px;font-size:13px;color:#ECEAE4}.rv-sebody p{font-size:12px;line-height:1.45;margin:10px 0 0}.rv-sebody .rv-dim{color:#8A8E96}
.rv-sebody .rv-row{margin:8px 0 0}.rv-sebody .rv-row span{font-weight:500}.rv-secol{display:flex!important;align-items:center;justify-content:space-between}.rv-secol input{width:46px;height:24px;padding:0;border:1px solid #44474D;background:none}
.rv-sebody select{width:100%;margin-top:4px}.rv-senote{color:#F0B9A9;background:rgba(237,106,94,.1);border-left:3px solid #ED6A5E;padding:6px 8px}
.rv-sewrap button{font-size:12px!important;padding:5px 8px!important}
.rv-sehsl{display:grid;grid-template-columns:62px 1fr 1fr 1fr;gap:2px 6px;align-items:center;font-size:11px;margin-top:6px}.rv-sehsl b{font-weight:600;color:#A9ACB2;font-size:10px}.rv-sehsl input{margin:0!important}
.rv-seart{border:1px solid #2E3035;padding:6px 8px 8px;margin-top:6px;background:rgba(255,255,255,.02)}.rv-seart.rv-seon{border-color:#62929E;background:rgba(98,146,158,.1)}.rv-seart h4{margin:2px 0}
.rv-searthead{display:flex;gap:3px}.rv-searthead button{padding:3px 7px!important}.rv-seopen{flex:1;text-align:left;background:none!important;border:0!important;padding-left:0!important;font-weight:700!important}
.rv-seartp{border-top:1px dashed #33363B;margin-top:8px;padding-top:2px}
.rv-sepal{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.rv-sepal input{width:30px;height:26px;padding:0;border:1px solid #44474D;background:none}
.rv-sepre{display:flex;align-items:center;gap:6px;margin-top:6px}.rv-sepre span{flex:1;font-size:12px}.rv-sepre button{padding:4px 8px!important}
.rv-sefoot{border-top:1px solid #2E3035;padding:8px 12px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px}.rv-sefoot .rv-chk{margin:0!important}.rv-sefoot input[type=range]{width:90px;margin:0}.rv-sefoot .rv-btns{margin-top:4px;width:100%}.rv-sefoot .rv-btns button{padding:5px 8px!important;font-size:12px!important}
`;

let A = null;
export function mount(host, lang, stamp) {
  if (A) unmount();
  RIV.lang = lang === "en" ? "en" : "de"; RIV.stamp = stamp || "";
  if (!document.getElementById("rv-css")) { const s = document.createElement("style"); s.id = "rv-css"; s.textContent = CSS + (window.RV_EDCSS || "") + DESIGN; document.head.appendChild(s); }
  host.innerHTML = "";
  const root = el("div", "rv-root"); host.appendChild(root);
  const engine = new Engine(root), ui = el("div", "rv-ui"); root.appendChild(ui);
  const settings = Object.assign({ name: "Spieler", sens: 1, adsSens: 0.8, invert: false, fov: 100, vol: 0.7, scale: 1, shadows: true, style: true, showSpeed: false }, store.get(KEYS.settings, {}));
  engine.quality({ shadows: settings.shadows, scale: settings.scale });
  engine.style = new StyleSystem(engine); engine.style.setImSpiel(settings.style);
  const world = new World(engine);
  const app = A = { engine: engine, world: world, ui: ui, root: root, settings: settings, mode: null, modeName: "", raf: 0, last: performance.now(), sfx: new Sfx(settings.vol), lastRec: null };
  // Schatten und Auflösung kommen seit v0.22 aus dem Grafik-Tweaker (gfx.js)
  app.gfx = loadGfx(); applyGfx(app, app.gfx, true);
  app.saveSettings = () => { store.set(KEYS.settings, settings); engine.style.setImSpiel(settings.style); app.sfx.setVol(settings.vol); };
  app.gfxOpen = () => !!(app.gfxPanel && app.gfxPanel.offen);
  app.openGfx = (on) => { if (!app.gfxPanel) { if (!on) return; app.gfxPanel = new GfxPanel(app); } app.gfxPanel.toggle(on); };
  app.go = (name, opts) => {
    if (app.mode) { if (app.mode.lobby && opts && opts.keepNet) app.mode.keepNet = true; app.mode.dispose(); }
    app.openStyle(false); app.openGfx(false);
    app.modeName = name; root.setAttribute("data-mode", name); ui.setAttribute("data-mode", name);
    // Patchnotes-Leiste der Seite (unten rechts) liegt im Spiel über der Munitionsanzeige: im Spiel und im Replay ausblenden
    const fb = document.querySelector(".fbar"); if (fb) fb.style.display = name === "play" || name === "replay" ? "none" : "";
    app.mode = name === "editor" ? new Editor(app, opts) : name === "play" ? new Play(app, opts) : name === "replay" ? new Replay(app, opts) : name === "weaponed" ? new WeaponEd(app, opts) : new Menu(app, opts);
  };
  app.toast = (msg, ms) => { const tEl = el("div", "rv-toast"); tEl.textContent = msg; ui.appendChild(tEl); setTimeout(() => tEl.remove(), ms || 2400); };
  // Maps: eingebaute (Datei in rivals/maps/ oder aus Code) und die Arbeits-Map des Editors
  app.mapList = () => {
    const L = MAPS.map((m) => ({ id: m.id, n: RIV.lang === "en" ? m.en : m.de, d: RIV.lang === "en" ? m.d[1] : m.d[0] }));
    const ed = store.get(KEYS.map, null); if (ed && ed.structs) L.push({ id: "editor", n: (ed.name || "Map") + " (Editor)", d: RIV.lang === "en" ? "Your map from the map editor" : "Deine Map aus dem Map-Editor" });
    return L;
  };
  app.mapData = async (id) => {
    if (id === "editor") { const m = store.get(KEYS.map, null); if (m) { const b = store.get(KEYS.bake, null); if (b && b.map === m.id) m.bake = b.data; } return m; }
    const M = MAPS.find((m) => m.id === id) || MAPS[0];
    if (M.file) { try { const r = await fetch("rivals/maps/" + M.file + (RIV.stamp ? "?v=" + RIV.stamp : "")); if (r.ok) { const o = await r.json(); if (o && o.structs) { o.__ref = M.id; return o; } } } catch (e) {} }
    const o = M.gen(); o.__ref = M.id; return o;
  };
  app.loadMap = async (m) => { if (typeof m === "string") m = await app.mapData(m); if (m && m.ref) m = await app.mapData(m.ref); const c = Object.assign({}, m); delete c.__ref; world.load(c); await world.bakeReady; return m; };
  app.startGame = async (o) => { app.go("menu", { tab: "train" }); await app.loadMap(o.map); app.go("play", o); };
  app.startOnline = async (net, msg, map) => {
    if (app.mode && app.mode.lobby) app.mode.keepNet = true;
    await app.loadMap(map || msg.map);
    app.go("play", { kind: "online", net: net, players: msg.players, scoreLimit: msg.rules && msg.rules.scoreLimit, timeLimit: msg.rules && msg.rules.timeLimit, mapRef: msg.map,
      color: (msg.players.find((p) => p.id === net.myId) || {}).color, name: settings.name });
  };
  // Style-Editor (aus Euro Flight Simulator): öffnet sich über dem laufenden Bild
  app.styleOpen = () => !!(app.styleEd && app.styleEd.offen);
  app.openStyle = (on) => {
    if (!app.styleEd) { if (!on) return; app.engine = engine; app.styleEd = new StyleEditor(app); }
    if (on && document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    if (on) app.openGfx(false); app.styleEd.toggle(on);
  };
  app.onKey = (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return;
    if (app.mode && app.mode.key && app.mode.key(e)) e.preventDefault();
  };
  app.onKeyUp = (e) => { if (app.mode && app.mode.keyUp) app.mode.keyUp(e); };
  app.onResize = () => engine.resize();
  window.addEventListener("keydown", app.onKey); window.addEventListener("keyup", app.onKeyUp); window.addEventListener("resize", app.onResize);
  const loop = (now) => {
    app.raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - app.last) / 1000); app.last = now;
    if (app.mode) app.mode.update(dt);
    // Beim Backen nur ~5 Bilder/s zeichnen: die Prozessorkerne gehören den Strahlen.
    if (app.mode && app.mode.baking) { app.bf = (app.bf || 0) + 1; if (app.bf % 12) return; }
    if (app.modeName !== "menu") { app.world.veg.update(dt, engine.camera.position); engine.render(); }
  };
  app.go("menu");
  app.raf = requestAnimationFrame(loop);
  window.RIVDBG = app;
}
export function unmount() {
  if (!A) return;
  cancelAnimationFrame(A.raf); window.removeEventListener("keydown", A.onKey); window.removeEventListener("keyup", A.onKeyUp); window.removeEventListener("resize", A.onResize);
  if (A.mode) A.mode.dispose();
  if (A.styleEd) A.styleEd.toggle(false);
  A.sfx.dispose(); A.world.dispose(); A.engine.dispose(); A.root.remove(); A = null; window.RIVDBG = null;
  const fb = document.querySelector(".fbar"); if (fb) fb.style.display = "";
}
