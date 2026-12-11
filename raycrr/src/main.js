// ===== main.js · Hülle: Start, Zustände (Menü, Spielen, Map-Editor, Haus-Editor, Auto-Test), Schleife, Gestaltung =====
import { PR, KEYS, store, el, storeUsage, kb } from "rc/core.js";
import { Engine } from "rc/engine.js";
import { World } from "rc/world.js";
import { Input } from "rc/input.js";
import { Menu } from "rc/menu.js";
import { ReplayEditor } from "rc/replay.js";
import { Editor } from "rc/editor.js";
import { Drive } from "rc/drive.js";
import { CarEditor } from "rc/careditor.js";
import { Play } from "rc/play.js";
import { HouseEditor } from "rc/houseeditor.js";
import { CharEditor } from "rc/charedit.js";
import { charakter } from "rc/save.js";
import { WindIcon } from "rc/wind.js";
import { autosave, savedIsCurrent, loadStandard, loadSaved, loadText, fetchTrack } from "rc/sceneio.js";
import { autoRace } from "rc/strecken.js";

const CSS = `
/* Raycrr v0.17.1: Kamera-Vorschau im Map-Editor */
.rc-ed>.rc-camlab{position:absolute;left:50%;top:58px;transform:translateX(-50%);background:rgba(22,23,26,.85);color:#F2F0EA;font-weight:700;font-size:13px;padding:6px 12px;pointer-events:none;white-space:nowrap}
.rc-ed>.rc-camframe{position:absolute;border:1px solid rgba(255,211,74,.75);box-shadow:0 0 0 9999px rgba(0,0,0,.28);pointer-events:none}
.rc-cefly{position:absolute;left:190px;top:58px;background:rgba(22,23,26,.85);color:#F2F0EA;font-weight:700;font-size:13px;padding:6px 12px;pointer-events:none;white-space:nowrap;z-index:6}
.rc-fov[hidden]{display:none}.rc-ce .rc-fov{left:280px}
.rc-fov{position:absolute;left:12px;bottom:40px;display:flex;align-items:center;gap:8px;background:rgba(22,23,26,.85);border-left:3px solid #62929E;color:#F2F0EA;font-size:12px;padding:6px 10px}.rc-fov input{width:130px}.rc-fov b{min-width:34px;text-align:right}
.rc-camviewing .rc-tools,.rc-camviewing .rc-status{opacity:.25}
/* Raycrr v0.17: Runden-Wahl, Auto-Wahl mit Vorschau und Fahrzeugwerten, lokale Autos rot */
.rc-trwrap[hidden]{display:none!important}
.rc-trlaps{display:inline-flex;align-items:center;gap:6px;margin-right:12px;color:#ED6A5E}.rc-trlaps select{padding:2px 4px;background:#26292E;color:#fff;border:1px solid #44474D;font:inherit;font-weight:700}
.rc-menu.rc-picking{background:none}.rc-menu.rc-picking>.rc-reset,.rc-menu.rc-picking>.rc-devbox,.rc-menu.rc-picking>.rc-mfoot{display:none}
.rc-pick{position:absolute;inset:0;pointer-events:none}.rc-pick>*{pointer-events:auto}
.rc-pkhead{position:absolute;left:4vw;top:22px;display:flex;align-items:center;gap:16px;background:rgba(22,23,26,.9);padding:10px 16px 10px 12px}.rc-pkhead h2{margin:0;font-size:28px;color:#fff}.rc-pkhead small{color:#C6C5B9;font-weight:700;font-size:14px}
.rc-pkl{position:absolute;left:4vw;top:112px;width:250px;max-height:calc(100vh - 200px);overflow-y:auto;background:rgba(22,23,26,.9);border-left:4px solid #ED6A5E;padding:12px}
.rc-pkl h4{margin:12px 0 6px;color:#ED6A5E;font-size:13px}
.rc-pkcars{display:flex;flex-direction:column;gap:4px}.rc-pkcars button{display:flex;align-items:center;gap:8px;text-align:left;padding:9px 10px!important;font-size:15px!important}.rc-pkcars button[aria-pressed="true"]{background:#4A6D7C;border-color:#62929E;color:#fff}
.rc-pkcars i{width:14px;height:14px;flex:none;border:1px solid rgba(255,255,255,.4)}
.rc-root .rc-pkloc,.rc-root .rc-pkcars button.rc-pkloc{color:#FF5A4C!important}
.rc-pkr{position:absolute;right:4vw;top:22px;width:340px;max-height:calc(100vh - 120px);overflow-y:auto;background:rgba(22,23,26,.9);border-right:4px solid #ED6A5E;padding:14px 16px}
.rc-pkr h3{margin:0 0 6px;font-size:22px;color:#fff}.rc-pkr h4{margin:6px 0 2px;color:#C6C5B9;font-size:13px}
.rc-pkbest{margin:10px 0 2px;font-size:13px;color:#C6C5B9}.rc-pkbest b{color:#fff;font-size:15px}.rc-menu .rc-pkbest{color:var(--rc-dim)}
.rc-pkstats{display:flex;flex-direction:column;gap:5px;margin-top:6px}.rc-pkstats>div{display:grid;grid-template-columns:1fr auto;gap:2px 10px;font-size:13px;color:#C6C5B9}.rc-pkstats b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}
.rc-pkbar{grid-column:1/3;display:block;height:4px;background:#34383C}.rc-pkbar b{display:block;height:100%;background:#62929E}
.rc-pkgo{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);font-size:20px!important;padding:14px 42px!important}
.rc-pkdrag{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);margin:0;color:#A9ACB2;font-size:12px;pointer-events:none!important}
@media (max-width:900px){.rc-pkl{width:190px}.rc-pkr{width:260px;top:96px}}
/* Raycrr v0.12: Rennstrecken, Rennanzeige, Maussteuerung */
.rc-mbox[hidden]{display:none!important}
.rc-srange{width:100%;accent-color:#ED6A5E;margin:2px 0 0}
.rc-trwrap{position:absolute;left:7vw;top:50%;transform:translateY(-50%);width:min(560px,86vw);max-height:86vh;overflow-y:auto;background:rgba(22,23,26,.92);border-left:4px solid #ED6A5E;padding:18px 20px}
.rc-trhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.rc-trhead h2{margin:0;font-size:28px}
.rc-trcar{display:flex;align-items:center;gap:10px;margin:0 0 12px;color:#C6C5B9;font-weight:700}.rc-trcar select{flex:1;padding:6px 8px;background:#26292E;color:#fff;border:1px solid #44474D;font:inherit}
.rc-trk{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #34383C}.rc-trk>div{flex:1;display:flex;flex-direction:column;gap:3px}.rc-trk b{font-size:17px;color:#fff}.rc-trk small{color:#A9ACB2}
.rc-trk span{color:#C6C5B9;font-weight:700;font-size:13px;font-variant-numeric:tabular-nums}.rc-trk span i{font-style:normal;color:#ED6A5E;margin-right:10px}.rc-trk button{min-width:96px}
.rc-rtimer{top:64px!important}.rc-rtimer small{color:#A9ACB2;font-weight:600}
.rc-result p{margin:2px 0;color:#C6C5B9;font-weight:700;font-variant-numeric:tabular-nums}.rc-resbig{font-size:22px}.rc-resbig b{color:#fff;font-size:30px}.rc-resgood{color:#7FC8D4!important}.rc-resbad{color:#ED6A5E}
.rc-reslaps{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;max-width:520px;margin:6px 0;color:#C6C5B9;font-weight:700;font-variant-numeric:tabular-nums}
.rc-aim{position:absolute;left:50%;top:46%;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid rgba(242,240,234,.75);pointer-events:none}.rc-aim.rc-aimtxt{width:auto;height:auto;margin:0;transform:translateX(-50%);border:0;background:rgba(22,23,26,.7);color:#fff;font-weight:700;padding:6px 12px;white-space:nowrap}
/* Raycrr v0.11: Rückgängig-Pfeile im Auto-Ersteller */
.rc-cekeysb[hidden]{display:none}
.rc-cekeys{position:absolute;left:50%;bottom:42px;transform:translateX(-50%);width:min(1180px,calc(100vw - 24px));max-height:60vh;overflow:auto;background:rgba(22,23,26,.95);border-left:4px solid #62929E;padding:12px 16px;z-index:6;user-select:none}
.rc-cekeys[hidden]{display:none}.rc-kh{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.rc-kh b{font-size:15px;color:#fff}.rc-kh button{padding:2px 10px!important}
.rc-kcols{display:grid;grid-template-columns:1.15fr 1fr 1fr;gap:6px 22px}.rc-kcols h5{margin:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#62929E}
.rc-krow{display:grid;grid-template-columns:minmax(118px,auto) 1fr;align-items:center;gap:10px;padding:3px 0;border-bottom:1px solid #26292D;color:#C6C5B9;font-size:13px}.rc-kcs{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.rc-kc{display:inline-block;min-width:28px;padding:3px 9px;border:1px solid #62929E;border-bottom-width:3px;background:#1D2023;color:#fff;font:700 12px var(--f-body,system-ui,sans-serif);text-align:center}.rc-kp{color:#8A8E96;font-style:normal;margin:0 1px}
@media(max-width:1000px){.rc-kcols{grid-template-columns:1fr 1fr}}@media(max-width:640px){.rc-kcols{grid-template-columns:1fr}}
.rc-ceundo{display:inline-flex;gap:4px;margin-right:6px}.rc-ceundo[hidden]{display:none}.rc-ceundo button{min-width:38px;font-size:20px!important;line-height:1;padding:4px 10px!important}.rc-ceundo button:disabled{opacity:.35;cursor:default}
.rc-root{position:fixed;inset:0;z-index:30;background:#111214;color:#ECEAE4;font:500 14px var(--f-body,system-ui,sans-serif);overflow:hidden;user-select:none}
.rc-root *{box-sizing:border-box;border-radius:0!important;font-style:normal}
.rc-cv{position:absolute;inset:0;width:100%;height:100%;display:block;outline:0}
.rc-ui{position:absolute;inset:0;pointer-events:none}.rc-ui>*{pointer-events:auto}
.rc-root button{font:600 13px var(--f-body,system-ui,sans-serif);color:#ECEAE4;background:#2A2C30;border:1px solid #44474D;padding:7px 11px;cursor:pointer}
.rc-root button:hover{border-color:#8A8E96}.rc-root button[aria-pressed=true]{background:#ECEAE4;color:#141518;border-color:#ECEAE4}
.rc-root button:disabled{opacity:.45;cursor:default}.rc-root .rc-pri{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.rc-root input[type=range]{width:100%;accent-color:#ED6A5E;margin:4px 0 0}
.rc-root input[type=text],.rc-root input[type=password],.rc-root select{width:100%;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:6px 8px;font:500 13px var(--f-body,system-ui,sans-serif)}
.rc-toast{position:absolute;left:50%;top:64px;transform:translateX(-50%);max-width:min(640px,86%);background:#1B1C1F;border:1px solid #ED6A5E;padding:10px 16px;font-weight:600;pointer-events:none;z-index:20}
/* Menü */
.rc-menu{position:absolute;inset:0;display:flex;align-items:center;padding:0 7vw;background:linear-gradient(90deg,rgba(14,15,17,.88),rgba(14,15,17,.35) 45%,rgba(14,15,17,0) 70%)}
.rc-mbox{display:flex;flex-direction:column;gap:8px;width:min(340px,86vw)}
.rc-mbox h1{font:800 54px/0.95 var(--f-display,system-ui,sans-serif);letter-spacing:.02em;margin:0 0 18px;color:#fff}.rc-mbox h1 span{display:block;color:#ED6A5E}
.rc-mb{font-size:17px!important;padding:13px 16px!important;text-align:left}.rc-mb small{opacity:.7;font-weight:500;margin-left:6px}
.rc-code{display:flex;flex-direction:column;gap:6px;padding:10px;background:#1B1C1F;border:1px solid #44474D}.rc-code[hidden]{display:none}.rc-code div{display:flex;gap:6px}.rc-code span{color:#E8503A;font-weight:600}
.rc-set{background:#1B1C1F;border:1px solid #44474D;padding:8px 10px}.rc-set summary{cursor:pointer;font-weight:700}.rc-set label{display:block;margin:10px 0 4px;color:#A9ACB2;font-weight:600}
.rc-seg{display:flex;flex-wrap:wrap}.rc-seg button{flex:1 1 auto}.rc-seg button+button{border-left:0}
.rc-mlink{color:#A9ACB2;text-decoration:none;margin-top:6px;font-weight:600}.rc-mlink:hover{color:#fff}
.rc-mfoot{position:absolute;left:7vw;bottom:18px;max-width:min(560px,60vw);display:flex;flex-direction:column;color:#8A8E96;font-size:12px;gap:4px;pointer-events:none}
/* Developer Tool */
.rc-ed{position:absolute;inset:0;pointer-events:none}.rc-ed>*{pointer-events:auto}
.rc-top{position:absolute;left:0;right:0;top:0;height:46px;display:flex;align-items:center;gap:8px;padding:0 10px;background:#16171A;border-bottom:1px solid #2E3035}
.rc-top b{font-size:15px}.rc-name{color:#A9ACB2}.rc-sp{flex:1}
.rc-tools{position:absolute;left:10px;top:58px;display:flex;flex-direction:column;gap:4px;width:150px}
.rc-tools button{text-align:left;padding:9px 10px;background:rgba(27,28,31,.92)}.rc-tools i{display:inline-block;width:18px;color:#8A8E96}
.rc-tools button[aria-pressed=true] i{color:#141518}
.rc-panel{position:absolute;right:10px;top:58px;bottom:66px;width:310px;overflow-y:auto;background:rgba(22,23,26,.95);border:1px solid #2E3035;padding:12px;scrollbar-width:thin}
.rc-panel h3{margin:0 0 10px;font-size:15px}.rc-panel h4{margin:14px 0 6px;font-size:13px;color:#A9ACB2}.rc-panel p{color:#A9ACB2;font-size:12px;line-height:1.45;margin:10px 0 0}.rc-panel .rc-dim{color:#8A8E96}
.rc-numf{display:flex;align-items:center;gap:6px;margin:6px 0 0;font-size:11px;color:#A9ACB2}.rc-numf span{flex:1;white-space:nowrap}.rc-numf input{width:90px!important;flex:none;padding:4px 6px;background:#1F2125;border:1px solid #44474D;color:#fff;font:inherit;font-size:12px;text-align:right}.rc-numf input:focus{border-color:#62929E;outline:none}.rc-numf input.rc-bad{border-color:#ED6A5E}.rc-numf i{font-style:normal;width:14px}.rc-btns.rc-hrfine{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}.rc-btns.rc-hr4{grid-template-columns:repeat(4,1fr)}.rc-hrfine button{padding:5px 0!important;font-size:11px!important;min-width:0}
.rc-row{display:block;margin:10px 0 0}.rc-row span{display:flex;justify-content:space-between;font-weight:600;font-size:12px}.rc-row em{color:#A9ACB2}
.rc-chk{display:flex;align-items:center;gap:7px;margin:10px 0 0;font-weight:600;font-size:12px;cursor:pointer}.rc-chk input{accent-color:#ED6A5E}
.rc-btns{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}.rc-btns.rc-col{flex-direction:column}
.rc-box{border:1px solid #34363B;padding:10px;margin-top:10px;background:#1B1C1F}
.rc-layers,.rc-groups{display:grid;grid-template-columns:1fr 1fr;gap:4px}.rc-layers button,.rc-groups button{text-align:left;display:flex;align-items:center;gap:6px;font-size:12px!important}
.rc-layers i{width:14px;height:14px;flex:none;border:1px solid rgba(0,0,0,.3)}
.rc-item{display:grid;grid-template-columns:1fr 26px;gap:2px 6px;margin-top:8px;align-items:center}.rc-item span{grid-column:1/3;display:flex;justify-content:space-between;font-size:12px;font-weight:600}.rc-item em{color:#A9ACB2}.rc-item button{padding:2px 0}
.rc-box select{margin-top:10px}
.rc-status{position:absolute;left:0;right:0;bottom:0;height:30px;display:flex;justify-content:flex-start;padding-right:260px!important;align-items:center;gap:16px;padding:0 12px;background:#16171A;border-top:1px solid #2E3035;color:#8A8E96;font-size:12px}
/* Testfahrt */
.rc-hud{position:absolute;inset:0;pointer-events:none!important}
.rc-spd{position:absolute;right:28px;bottom:54px;text-align:right}.rc-spd b{font:800 64px/1 var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.6)}.rc-spd span{display:block;color:#ddd;font-weight:700}
.rc-gear{position:absolute;right:28px;bottom:150px;font:800 34px/1 var(--f-display,system-ui,sans-serif);color:#E8A04A;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.rc-rpm{position:absolute;right:28px;bottom:40px;width:220px;height:8px;background:rgba(0,0,0,.5)}.rc-rpm i{display:block;height:100%;width:0;background:#E8A04A}
.rc-cpd{position:absolute;left:50%;top:14px;transform:translateX(-50%);color:#C6C5B9;font-weight:700;font-size:13px;background:rgba(22,23,26,.45);padding:3px 9px;min-width:54px;text-align:center}.rc-cpd:empty{display:none}
.rc-delta{position:absolute;left:50%;top:44px;transform:translateX(-50%);font:800 22px/1 var(--f-display,system-ui,sans-serif);color:#eee;text-shadow:0 2px 6px rgba(0,0,0,.6);transition:opacity .2s;white-space:pre}.rc-delta.rc-good{color:#7FC8D4}.rc-delta.rc-bad{color:#ED6A5E}
.rc-timer{position:absolute;left:20px;top:16px;color:#eee;font-weight:700;font-size:15px;line-height:1.5;text-shadow:0 1px 4px rgba(0,0,0,.8);font-variant-numeric:tabular-nums}
.rc-info{position:absolute;left:20px;bottom:44px;color:#eee;font-weight:600;text-shadow:0 1px 4px rgba(0,0,0,.8)}
.rc-help{position:absolute;left:20px;right:20px;bottom:14px;color:#ccc;font-size:12px;text-shadow:0 1px 4px rgba(0,0,0,.8)}
.rc-legend{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:10px;font-size:11px;color:#A9ACB2}.rc-lg{display:flex;align-items:center;gap:5px}.rc-lg i{width:12px;height:12px;display:inline-block}
.rc-wind{position:absolute;top:14px;right:14px;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;color:#C6C5B9;font-size:11px;font-weight:700;background:rgba(22,23,26,.55);padding:6px 8px 5px}
.rc-wind.rc-wed{top:58px;right:332px}
.rc-pause{position:absolute;inset:0;background:rgba(10,11,13,.6);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
.rc-pause h2{margin:0 0 10px;font-size:28px}.rc-pfov{width:260px;margin-top:10px;display:flex;flex-direction:column;gap:4px}.rc-pfov label{display:flex;justify-content:space-between;font-size:13px}.rc-pfov input{width:100%}.rc-pause button{width:260px;font-size:15px!important;padding:11px!important}
/* Leaarn: Menü */
.rc-mbox h1 span{color:#ED6A5E}.rc-msub{margin:-8px 0 14px;color:#C6C5B9;font-weight:600}
.rc-macc{display:flex;justify-content:space-between;align-items:baseline;background:rgba(27,28,31,.85);border:1px solid #44474D;padding:9px 12px;margin-bottom:6px}.rc-macc span{color:#A9ACB2;font-weight:600}.rc-macc b{font:800 20px var(--f-display,system-ui,sans-serif);color:#fff}
/* Spielen */
.rc-money{position:absolute;right:16px;top:14px;display:flex;flex-direction:column;align-items:flex-end;background:rgba(22,23,26,.72);border-left:4px solid #ED6A5E;padding:6px 12px 7px;pointer-events:none}
.rc-money b{font:800 24px/1.1 var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums}
.rc-gain{position:absolute;right:16px;top:60px;font:800 22px var(--f-display,system-ui,sans-serif);color:#7FC8D4;opacity:0;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.rc-gain.rc-show{animation:rc-gain 2.4s ease-out}
@keyframes rc-gain{0%{opacity:0;transform:translateY(10px)}12%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.rc-prompt:empty{display:none}.rc-prompt{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);background:rgba(22,23,26,.82);border:1px solid #ED6A5E;padding:9px 16px;font-weight:700;font-size:15px;pointer-events:none;white-space:pre}
.rc-where{position:absolute;left:16px;top:14px;color:#C6C5B9;font-weight:700;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none}
.rc-hud .rc-help{position:absolute;left:16px;right:16px;bottom:12px;color:#ddd;font-size:12px;text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none}
.rc-hud{position:absolute;inset:0;pointer-events:none!important}.rc-dimhud .rc-help,.rc-dimhud .rc-prompt{display:none}
/* Laptop */
.rc-lap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(12,13,15,.45);z-index:10}
.rc-lapf{width:min(900px,94vw);display:flex;flex-direction:column;align-items:center}
.rc-scr{width:100%;height:min(560px,76vh);background:#2B3536;border:14px solid #222428;border-bottom-width:18px;box-shadow:0 20px 60px rgba(0,0,0,.55);display:flex;flex-direction:column;overflow:hidden}
.rc-lbase{width:108%;height:14px;background:linear-gradient(#5A5F63,#3A3D42);clip-path:polygon(0 0,100% 0,96% 100%,4% 100%)}
.rc-lhint{margin-top:8px;color:#A9ACB2;font-size:12px}
.rc-bar{display:flex;align-items:center;gap:10px;padding:6px 10px;background:#475657;border-bottom:1px solid #3A4647}.rc-bar b{font:800 15px var(--f-display,system-ui,sans-serif);letter-spacing:.08em;color:#fff}
.rc-bar .rc-acc{font-weight:800;color:#fff;font-variant-numeric:tabular-nums}.rc-bar button{padding:2px 10px;font-size:16px!important;background:transparent;border-color:#62929E}.rc-sp{flex:1}
.rc-lbody{flex:1;overflow-y:auto;padding:16px 18px;scrollbar-width:thin}
.rc-lbody h2{margin:0 0 12px;font:700 20px var(--f-display,system-ui,sans-serif);color:#fff}.rc-lbody h4{margin:16px 0 6px;color:#C6C5B9}
.rc-lbody:has(>.rc-subj){display:flex;flex-direction:column}
.rc-subj{flex:1;min-height:0;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:minmax(86px,1fr);gap:10px}
.rc-subj button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:10px 8px;background:#33403F;border-color:#4A5A5B}
.rc-subj i,.rc-lhead i{display:flex;align-items:center;justify-content:center;width:40px;height:40px;font:800 15px var(--f-display,system-ui,sans-serif);color:#1B1C1F}
.rc-subj button i{width:52px;height:52px;font-size:20px}
@media (max-width:760px){.rc-subj{grid-template-columns:repeat(2,1fr)}}
.rc-subj b{font-size:16px}.rc-subj small{color:#A9ACB2;font-weight:600}.rc-subj .rc-off{opacity:.5}.rc-subj button:not(.rc-off):hover{border-color:#ED6A5E}
.rc-lhead{display:flex;align-items:center;gap:10px;margin-bottom:12px}.rc-lhead h2{margin:0}.rc-lhead i{width:34px;height:34px}.rc-dim{color:#A9ACB2;font-size:12px}
.rc-topics{display:flex;flex-direction:column;gap:6px}
.rc-topic{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;background:#33403F;border:1px solid #4A5A5B;padding:9px 12px}
.rc-topic.rc-off{opacity:.5}.rc-topic b{display:block}.rc-topic small{display:block;color:#A9ACB2;font-size:12px;margin-top:2px}.rc-topic em{color:#A9ACB2;font-weight:600}
.rc-kl{background:#62929E;color:#10191B;font-weight:800;font-size:12px;padding:3px 7px;white-space:nowrap}
.rc-dots{display:flex;gap:5px;margin:4px 0 18px}.rc-dots i{flex:1;height:8px;background:#3E4B4C}.rc-dots i.rc-now{background:#C6C5B9}.rc-dots i.rc-ok{background:#62929E}.rc-dots i.rc-no{background:#ED6A5E}
.rc-q{font:800 54px/1.1 var(--f-display,system-ui,sans-serif);color:#fff;text-align:center;margin:8px 0 18px;font-variant-numeric:tabular-nums}
.rc-in{display:flex;gap:8px;justify-content:center}.rc-in input{outline:0;width:200px!important;font:800 30px var(--f-display,system-ui,sans-serif)!important;text-align:center;padding:8px!important;background:#1B1C1F!important;border:2px solid #62929E!important}
.rc-in input.rc-good{border-color:#7FC8D4!important;color:#7FC8D4!important}.rc-in input.rc-bad{border-color:#ED6A5E!important;color:#ED6A5E!important}.rc-in button{font-size:18px!important;padding:0 22px!important}
.rc-pad{display:grid;grid-template-columns:repeat(3,64px);gap:6px;justify-content:center;margin-top:14px}.rc-pad button{font-size:20px!important;padding:9px 0!important;background:#33403F}
.rc-fb{min-height:28px;margin-top:14px;text-align:center;font-weight:800;font-size:18px}.rc-fb.rc-good,.rc-good{color:#7FC8D4}.rc-fb.rc-bad{color:#ED6A5E}
.rc-mc{display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:640px;margin:0 auto}.rc-mc button{text-align:left;font-size:16px!important;padding:12px!important;background:#33403F}.rc-mc kbd{display:inline-block;width:22px;color:#A9ACB2;font:700 13px var(--f-body,system-ui)}
.rc-mc button.rc-good{border-color:#7FC8D4;color:#7FC8D4}.rc-mc button.rc-bad{border-color:#ED6A5E;color:#ED6A5E}
.rc-done{text-align:center}.rc-big{font:800 86px/1 var(--f-display,system-ui,sans-serif);color:#fff}.rc-big small{font-size:34px;color:#A9ACB2}
.rc-earn{display:inline-block;margin:6px 0 4px;background:#ED6A5E;color:#1B1C1F;padding:8px 18px;font-weight:700;font-size:16px}.rc-earn b{font-size:22px}
.rc-mist{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.rc-mist span{background:#33403F;padding:5px 9px}.rc-mist em{color:#ED6A5E;margin-left:6px}
.rc-done .rc-btns{justify-content:center;margin-top:16px}
/* Haus-Editor */
.rc-hparts{position:absolute;left:10px;top:58px;bottom:40px;width:236px;display:flex;flex-direction:column;gap:6px}
.rc-cats{display:grid!important;grid-template-columns:1fr 1fr}.rc-cats button{text-align:left}.rc-cats i{display:inline-block;width:16px;color:#8A8E96}.rc-cats button[aria-pressed=true] i{color:#141518}
.rc-plist{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:3px;background:rgba(22,23,26,.9);border:1px solid #2E3035;padding:6px;scrollbar-width:thin}
.rc-plist button{display:flex;align-items:center;gap:8px;text-align:left;font-size:12px!important;padding:6px 8px!important}.rc-plist i{width:14px;height:14px;flex:none;border:1px solid rgba(0,0,0,.35)}
.rc-hl{display:flex;flex-direction:column;gap:3px}.rc-hl button{text-align:left}
/* Farb-Spiel (Kunst) */
.rc-cg,.rc-copts,.rc-ccmp{display:flex;justify-content:center;align-items:flex-start;gap:14px}
.rc-cbox{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:104px}.rc-cbox small{color:#C6C5B9;font-weight:700;font-size:12px;min-height:15px}
.rc-sw{position:relative;overflow:hidden;width:104px;height:104px;border:3px solid rgba(236,234,228,.16);display:flex;align-items:center;justify-content:center;font:800 44px var(--f-display,system-ui,sans-serif);color:#C6C5B9;transition:background-color .5s,border-color .2s}
.rc-slot{border:3px dashed #62929E;background:#25302F}.rc-drop.rc-hot{border-color:#ED6A5E;border-style:solid}
.rc-op{font:800 38px/104px var(--f-display,system-ui,sans-serif);color:#fff}
.rc-fx{position:absolute;inset:-40%;opacity:0;pointer-events:none}
.rc-stir{animation:rc-stir .9s ease-in-out forwards}
@keyframes rc-stir{0%{opacity:0;transform:rotate(0)}15%{opacity:.95}75%{opacity:.95;transform:rotate(520deg)}100%{opacity:0;transform:rotate(620deg)}}
.rc-copts{margin-top:20px;gap:26px}.rc-copts .rc-sw{width:84px;height:84px;cursor:grab;touch-action:none}
.rc-copts kbd{position:absolute;left:4px;top:3px;font:700 12px var(--f-body,system-ui);color:rgba(20,21,24,.65);text-shadow:0 0 3px rgba(255,255,255,.6)}
.rc-drag:hover{border-color:#ED6A5E}.rc-lift{opacity:.35}.rc-used{opacity:.3}.rc-dim2{opacity:.55}.rc-copts .rc-right{opacity:1;border-color:#7FC8D4;outline:3px solid #7FC8D4}
.rc-ghost{position:fixed;z-index:9999;pointer-events:none;border:3px solid #ECEAE4;box-shadow:0 10px 26px rgba(0,0,0,.5)}
.rc-ccmp{margin-top:14px;align-items:flex-start}.rc-ccmp .rc-sw{width:64px;height:64px}.rc-ccmp .rc-op{line-height:64px;font-size:30px}.rc-ccmp.rc-good .rc-op{color:#7FC8D4}.rc-ccmp.rc-bad .rc-op{color:#ED6A5E}.rc-ccmp .rc-cbox{min-width:84px}
.rc-chint{text-align:center;margin-top:14px}
.rc-msw{display:inline-block;width:18px;height:18px;vertical-align:-4px;border:1px solid rgba(236,234,228,.3)}.rc-mcol em{margin:0 4px 0 8px}
/* Zwischenkonto, Einsammeln (v0.12) */
.rc-money{z-index:11}.rc-money.rc-bump{animation:rc-bump .25s ease-out}
@keyframes rc-bump{0%{transform:scale(1)}40%{transform:scale(1.12);border-left-color:#7FC8D4}100%{transform:scale(1)}}
.rc-bill{position:fixed;left:0;top:0;width:58px;height:30px;z-index:9999;pointer-events:none;background:linear-gradient(135deg,#7FB0BA,#62929E 60%,#4A6D7C);border:2px solid #C6C5B9;box-shadow:0 3px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
.rc-bill span{display:flex;align-items:center;justify-content:center;width:20px;height:20px;border:1px solid rgba(236,234,228,.75);font:800 11px var(--f-body,system-ui);color:#ECEAE4}
.rc-pend{color:#C6C5B9;font-size:13px;font-weight:600}.rc-pend b{color:#fff;font-size:15px;font-variant-numeric:tabular-nums}.rc-pend.rc-bump{animation:rc-bump .5s ease-out}
.rc-bar .rc-col{font-size:12px!important;padding:4px 10px!important}.rc-bar .rc-col:disabled{opacity:.4}
.rc-earn small{font-size:12px;font-weight:600}
.rc-colbig:not(:disabled){background:#62929E!important;border-color:#62929E!important;color:#10191B!important}
/* Color Guesser */
.rc-gshow{position:relative;height:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border:3px solid rgba(236,234,228,.16)}
.rc-gshow b{background:rgba(20,21,24,.7);padding:5px 12px;font-size:15px}.rc-gshow span{font:800 64px var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.45)}
.rc-gbar{position:absolute;left:0;bottom:0;height:8px;width:100%;background:#ECEAE4;transform-origin:left;animation:rc-gbar linear forwards}
@keyframes rc-gbar{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.rc-gmix{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:stretch}
.rc-gprev{min-height:300px;border:3px solid rgba(236,234,228,.16);display:flex;align-items:flex-start;justify-content:flex-start;padding:10px}.rc-gprev b{background:rgba(20,21,24,.7);padding:4px 10px;font-size:13px}
.rc-gsl{display:flex;flex-direction:column;gap:14px;justify-content:center}
.rc-grow span{display:flex;justify-content:space-between;font-weight:700;font-size:13px;margin-bottom:6px}.rc-grow em{color:#C6C5B9;font-variant-numeric:tabular-nums}
.rc-root input.rc-gr{-webkit-appearance:none;appearance:none;width:100%;height:30px;margin:0;border:2px solid rgba(236,234,228,.2);outline:0;cursor:pointer}
.rc-gr:focus{border-color:#ECEAE4!important}
.rc-gr::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:34px;background:#fff;border:2px solid #141518;box-shadow:0 0 0 1px #fff}
.rc-gr::-moz-range-thumb{width:10px;height:32px;background:#fff;border:2px solid #141518;border-radius:0}
.rc-gsub{font-size:16px!important;padding:11px!important;margin-top:4px}
.rc-gres{display:grid;grid-template-columns:1fr 1fr;height:220px;border:3px solid rgba(236,234,228,.16)}
.rc-gres div{display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:10px}.rc-gres small,.rc-gres span{background:rgba(20,21,24,.7);padding:3px 8px;font-weight:700;font-size:12px}
.rc-grate{display:flex;align-items:baseline;justify-content:center;gap:10px;margin-top:12px}.rc-grate b{font:800 60px var(--f-display,system-ui,sans-serif);color:#fff}.rc-grate b.rc-good{color:#7FC8D4}.rc-grate b.rc-bad{color:#ED6A5E}.rc-grate small{color:#A9ACB2;font-weight:700}
.rc-gnb{justify-content:center}
.rc-gsum{display:flex;justify-content:center;gap:8px;margin:10px 0}.rc-grow2{display:flex;flex-direction:column;align-items:center;gap:3px;background:#33403F;padding:6px 8px}
.rc-grow2 span{color:#A9ACB2;font-size:11px;font-weight:700}.rc-grow2 i{display:block;width:44px;height:22px}.rc-grow2 b{font-variant-numeric:tabular-nums}.rc-grow2 b.rc-bad{color:#ED6A5E}
/* v0.13: Bulldozer, Charakter-Editor, Zurücksetzen */
.rc-bull{width:100%;text-align:left;margin-bottom:2px}.rc-bull i{display:inline-block;width:16px;color:#8A8E96}.rc-bull[aria-pressed=true]{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}.rc-bull[aria-pressed=true] i{color:#141518}
.rc-bullon .rc-plist{opacity:.45}
.rc-char{position:absolute;inset:0;display:flex;align-items:center;padding:0 6vw;background:linear-gradient(90deg,rgba(14,15,17,.9),rgba(14,15,17,.55) 40%,rgba(14,15,17,0) 62%)}
.rc-cbox2{width:min(400px,90vw);display:flex;flex-direction:column;gap:10px}.rc-cbox2 h2{margin:0;font:800 34px var(--f-display,system-ui,sans-serif);color:#fff}.rc-cbox2 p{margin:0;color:#C6C5B9;font-weight:600;line-height:1.4}
.rc-cfield{display:grid;grid-template-columns:1fr 90px;gap:8px}.rc-cfield label{display:flex;flex-direction:column;gap:4px;color:#A9ACB2;font-weight:700;font-size:12px}
.rc-cfield input{width:100%;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:8px;font:600 15px var(--f-body,system-ui,sans-serif)}
.rc-crow span{display:block;color:#A9ACB2;font-weight:700;font-size:12px;margin-bottom:4px}.rc-csw{display:flex;flex-wrap:wrap;gap:5px}
.rc-csw button{width:28px;height:28px;padding:0!important;border:2px solid rgba(236,234,228,.18)!important}.rc-csw button[aria-pressed=true]{border-color:#fff!important;outline:2px solid #ED6A5E;outline-offset:1px}
.rc-cown{position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:2px dashed #8A8E96;color:#C6C5B9;font-weight:800;cursor:pointer}.rc-cown input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
.rc-cmsg{color:#ED6A5E!important;min-height:18px}.rc-chint2{position:absolute;right:20px;bottom:14px;color:#A9ACB2;font-size:12px;pointer-events:none}
.rc-mb small{opacity:.8;font-weight:600;margin-left:6px}
.rc-devkit{top:44px!important}.rc-devbox{position:absolute;top:76px;right:16px;display:flex;flex-direction:column;gap:6px;padding:10px;background:rgba(27,28,31,.92);border:1px solid #44474D;min-width:200px}.rc-devbox[hidden]{display:none}.rc-fullmsg{max-width:260px;font-size:12px;line-height:1.4;color:#ED6A5E}.rc-devbox label{font-size:12px;color:#A9ACB2}.rc-devbox div{display:flex;gap:6px}.rc-devbox input{width:120px}.rc-devbox span{color:#ED6A5E;font-size:12px;font-weight:600}.rc-devbox>button{text-align:left}
.rc-reset{position:absolute;top:14px;right:16px;background:transparent!important;border:1px solid transparent!important;color:#8A8E96!important;font-size:12px!important;padding:5px 9px!important}.rc-reset:hover{border-color:#ED6A5E!important;color:#ED6A5E!important}
.rc-dlg{position:absolute;inset:0;background:rgba(10,11,13,.7);display:flex;align-items:center;justify-content:center;z-index:30}
.rc-dlg>div{width:min(460px,90vw);background:#1B1C1F;border:1px solid #ED6A5E;padding:20px}.rc-dlg h3{margin:0 0 8px;font-size:18px}.rc-dlg p{color:#A9ACB2;margin:0 0 12px;font-size:13px;line-height:1.45}
.rc-danger{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}
.rc-money span{display:block;color:#C6C5B9;font-weight:700;font-size:11px}
/* v0.14: Laptop-Menü, Vollbild, Statistiken */
.rc-lmain{flex:1;display:flex;min-height:0}
.rc-nav{width:150px;flex:none;display:flex;flex-direction:column;gap:4px;padding:12px 8px;background:#26302F;border-right:1px solid #3A4647}
.rc-nav button{text-align:left;background:transparent;border-color:transparent;padding:9px 10px!important}.rc-nav button[aria-pressed=true]{background:#475657;color:#fff;border-color:#475657}.rc-nav button:hover{border-color:#62929E}
.rc-lmain .rc-lbody{flex:1;min-width:0}
.rc-bar .rc-fullb{font-size:12px!important;padding:4px 10px!important;background:transparent;border-color:#62929E}
.rc-full .rc-lapf{width:100vw;height:100%}.rc-full .rc-scr{height:100%;border-width:0;box-shadow:none}.rc-full .rc-lbase,.rc-full .rc-lhint{display:none}.rc-full{background:#2B3536;z-index:12!important}
.rc-stats{position:relative}.rc-stats h4{margin:14px 0 6px;color:#C6C5B9;font-size:13px}.rc-stats h4 small{color:#A9ACB2;font-weight:600}
.rc-kpis{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:8px}.rc-kpi{background:#33403F;padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.rc-kpi small{color:#A9ACB2;font-weight:700;font-size:11px}.rc-kpi b{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}.rc-kpi span{color:#C6C5B9;font-size:12px;font-weight:600}
.rc-kpi i{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;font:800 11px var(--f-display,system-ui,sans-serif);color:#1B1C1F}
.rc-kpitop{border-left:4px solid #ED6A5E}
.rc-per{display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0 2px}.rc-per b{min-width:220px;text-align:center}.rc-per button{padding:2px 12px!important;font-size:16px!important}
.rc-charts{display:grid;grid-template-columns:1fr;gap:10px}.rc-chart{background:#2F3A39;padding:2px 10px 8px}
.rc-svg{width:100%;height:auto;display:block}.rc-grid{stroke:#4A5A5B;stroke-width:1}.rc-ax{fill:#A9ACB2;font:600 10px var(--f-body,system-ui,sans-serif)}.rc-val{fill:#ECEAE4;font:700 10px var(--f-body,system-ui,sans-serif)}
.rc-svg g:hover rect[fill="transparent"]{fill:rgba(236,234,228,.06)}
.rc-hbars{display:flex;flex-direction:column;gap:5px;padding:4px 0}.rc-hb{display:grid;grid-template-columns:170px 1fr 40px;gap:10px;align-items:center;font-size:13px}
.rc-hb span{display:flex;align-items:center;gap:7px;color:#ECEAE4;font-weight:600}.rc-hb span i{width:10px;height:10px;display:inline-block}.rc-hb div{height:14px;background:#3E4B4C}.rc-hb em{display:block;height:100%;background:#62929E}.rc-hb b{text-align:right;font-variant-numeric:tabular-nums}
.rc-fin{margin-top:10px}.rc-fin h5{margin:12px 0 4px;font-size:12px;color:#A9ACB2}.rc-kpis3{grid-template-columns:1fr 1fr 1fr;margin-top:4px}.rc-kpi b.rc-pos,.rc-buch b.rc-pos{color:#9CCB8A}.rc-kpi b.rc-neg,.rc-buch b.rc-neg{color:#ED6A5E}.rc-fin .rc-hb{grid-template-columns:150px 1fr 90px}
.rc-buch{display:flex;flex-direction:column}.rc-buch div{display:grid;grid-template-columns:120px 10px 1fr auto;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid #3E4B4C;font-size:13px}.rc-buch small{color:#A9ACB2;font-variant-numeric:tabular-nums}.rc-buch i{width:10px;height:10px}.rc-buch em{font-style:normal;color:#A9ACB2;margin-left:4px}.rc-buch b{font-variant-numeric:tabular-nums}
.rc-tip{position:absolute;display:none;pointer-events:none;background:#1B1C1F;border:1px solid #62929E;padding:4px 8px;font-size:12px;font-weight:700;white-space:nowrap;z-index:5}
/* Inventar, Schnellauswahl, Ghettoblaster */
.rc-hotbar{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);display:flex;gap:4px;z-index:9}
.rc-hotbar::after{content:attr(data-name);position:absolute;left:0;right:0;top:-20px;text-align:center;color:#ECEAE4;font-size:12px;font-weight:700;text-shadow:0 1px 3px rgba(0,0,0,.8);pointer-events:none}
.rc-ui:has(.rc-lap) .rc-hotbar,.rc-ui:has(.rc-pause) .rc-hotbar{display:none}
.rc-slot2{position:relative;width:52px;height:52px;background:rgba(22,23,26,.72);border:2px solid #44474D;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none}
.rc-slot2 svg{width:36px;height:36px;pointer-events:none}.rc-slot2 kbd{position:absolute;left:3px;top:1px;font:700 10px var(--f-body,system-ui);color:#8A8E96}.rc-slot2 b{position:absolute;right:3px;bottom:1px;font-size:11px;color:#fff}
.rc-slot2.rc-on{border-color:#ED6A5E;background:rgba(40,30,29,.85)}.rc-slot2.rc-hot{border-color:#C6C5B9;background:rgba(98,146,158,.35)}.rc-slot2.rc-from{opacity:.35}
.rc-inv{position:absolute;inset:0;background:rgba(10,11,13,.5);display:flex;align-items:center;justify-content:center;z-index:8}
.rc-ibox{background:#1B1C1F;border:1px solid #44474D;padding:14px 16px;margin-bottom:90px}.rc-ibox h3{margin:0 0 10px}.rc-igrid{display:grid;grid-template-columns:repeat(9,52px);gap:4px}.rc-ibox p{margin:10px 0 0}
.rc-ighost{position:fixed;width:44px;height:44px;z-index:9999;pointer-events:none}.rc-ighost svg{width:44px;height:44px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.5))}
.rc-music{position:absolute;left:50%;top:50%;transform:translate(-50%,-55%);z-index:8}.rc-mbox2{width:min(420px,90vw);background:#1B1C1F;border:1px solid #ED6A5E;padding:16px}.rc-mbox2 h3{margin:0 0 6px}.rc-now{color:#C6C5B9;font-weight:700;margin:0 0 10px}
.rc-cds{display:flex;flex-direction:column;gap:6px}.rc-cd{display:grid;grid-template-columns:36px 1fr auto;gap:10px;align-items:center;background:#26302F;padding:6px}.rc-cd svg{width:36px;height:36px}.rc-cd small{display:block;color:#A9ACB2}
.rc-pal{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin:6px 0 8px}.rc-pal button{aspect-ratio:1;min-width:0;padding:0;border:1px solid rgba(0,0,0,.35)}.rc-pal button[aria-pressed=true]{outline:2px solid #ED6A5E;outline-offset:1px}.rc-pstil{flex-wrap:wrap}.rc-paintp p{font-size:12px}
.rc-plotb[aria-pressed=true]{background:#62929E!important;border-color:#62929E!important;color:#141518!important}.rc-cats .rc-plotb{grid-column:1/3}
.rc-plotp{padding:10px!important;gap:8px!important}.rc-plotp p{margin:0;color:#C6C5B9;font-size:12px;line-height:1.45}
/* v0.15: Stufen statt Jahrgänge, Vokabeltest Englisch */
.rc-kl{min-width:112px;text-align:center}.rc-kl1{background:#62929E}.rc-kl2{background:#C6C5B9}.rc-kl3{background:#ED6A5E}.rc-kl0{background:#4A6D7C;color:#ECEAE4}
.rc-vset{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(250px,1fr);gap:18px;align-items:start}.rc-vset h4:first-child{margin-top:0}
.rc-vkat{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:5px}
.rc-vkat button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:7px 10px!important}.rc-vkat button small{color:#A9ACB2;font-size:11px;font-weight:600}
.rc-vkat button[aria-pressed=true]{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}.rc-vkat button[aria-pressed=true] small{color:#3A2523}
.rc-vside{background:#33403F;border:1px solid #4A5A5B;padding:12px 14px}
.rc-vlab{display:flex;justify-content:space-between;font-weight:700;font-size:12px;color:#8A8E96;margin-top:2px}.rc-vlab .rc-vsel{color:#fff}
#rc-vlinfo{margin:8px 0 0;line-height:1.5}#rc-vlinfo em{font-style:normal;font-weight:700}
.rc-vgo{font-size:16px!important;padding:8px 20px!important}
.rc-vlist{display:flex;flex-direction:column;gap:6px;max-width:880px;margin:4px auto 0}
.rc-vrow{display:grid;grid-template-columns:24px minmax(130px,1fr) minmax(180px,1.4fr) 46px 64px;gap:6px 10px;align-items:center;background:#33403F;border:1px solid #4A5A5B;border-left:4px solid #4A5A5B;padding:8px 10px;transition:border-color .2s}
.rc-vnr{color:#8A8E96;font-weight:800}
.rc-vq b{display:block;font:800 20px var(--f-display,system-ui,sans-serif);color:#fff;overflow-wrap:anywhere}.rc-vq small{color:#A9ACB2;font-size:11px;font-weight:700;letter-spacing:.04em}
.rc-root .rc-vrow input{width:100%;font:700 18px var(--f-body,system-ui,sans-serif);padding:8px 10px;background:#1B1C1F;border:2px solid #62929E;outline:0}.rc-root .rc-vrow input:focus{border-color:#ED6A5E}
.rc-vok{align-self:stretch;font-size:18px!important;font-weight:800}
.rc-vpt{text-align:right}.rc-vp{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;white-space:nowrap}.rc-vp i{font-style:normal;color:#ED6A5E;font-size:15px}
.rc-vsol{grid-column:2/-1;display:none;font-size:13px;color:#C6C5B9}.rc-vdone .rc-vsol{display:block}.rc-vsol b{color:#fff}
.rc-vtypo{font-style:normal;color:#ED6A5E;font-weight:700;margin-left:6px}
.rc-vrow.rc-vg{border-left-color:#7FC8D4}.rc-vrow.rc-vh{border-left-color:#C6C5B9}.rc-vrow.rc-vb{border-left-color:#ED6A5E}
.rc-root .rc-vg input{border-color:#7FC8D4;color:#7FC8D4}.rc-root .rc-vh input{border-color:#C6C5B9;color:#C6C5B9}.rc-root .rc-vb input{border-color:#ED6A5E;color:#ED6A5E}
.rc-vg .rc-vp{color:#7FC8D4}.rc-vb .rc-vp{color:#ED6A5E}
.rc-vhint{text-align:center;margin-top:10px}.rc-vendb{justify-content:center}
#rc-vsum{color:#fff;display:inline-block}.rc-done .rc-dim b,#rc-vtiers b{color:#fff}
.rc-vresl{display:flex;flex-direction:column;gap:4px;max-width:780px;margin:14px auto 0;text-align:left}
.rc-vres{display:grid;grid-template-columns:1fr 1fr 1.5fr 60px;gap:10px;align-items:center;background:#33403F;border-left:4px solid #4A5A5B;padding:6px 10px;font-size:13px;color:#C6C5B9}
.rc-vres>b{color:#fff;font-size:15px}.rc-vres em{font-style:normal;color:#8A8E96}.rc-vres .rc-vp{font-size:17px;text-align:right}
.rc-vres.rc-vg{border-left-color:#7FC8D4}.rc-vres.rc-vh{border-left-color:#C6C5B9}.rc-vres.rc-vb{border-left-color:#ED6A5E}
@media (max-width:820px){.rc-vset{grid-template-columns:1fr}.rc-vrow{grid-template-columns:22px 1fr 46px 54px}.rc-vrow input{grid-column:2/3;grid-row:2}.rc-vrow .rc-vq{grid-column:2/-1}.rc-vrow .rc-vok{grid-row:2;grid-column:3}.rc-vrow .rc-vpt{grid-row:2;grid-column:4}.rc-vres{grid-template-columns:1fr 1fr 56px}.rc-vres>span:nth-of-type(2){grid-column:1/3}}
/* v0.21: Outfit am Kleiderschrank */.rc-outfit{left:auto;right:4vw;transform:translate(0,-50%)}.rc-outfit .rc-mbox2{width:min(470px,92vw);max-height:82vh;overflow-y:auto}.rc-orow{display:grid;grid-template-columns:104px 1fr;gap:8px;align-items:center;margin:7px 0}.rc-orow>span{font-size:13px;color:#C6C5B9;font-weight:700}.rc-osw{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.rc-osw button{width:42px;height:42px;padding:4px;background:#26302F;border:1px solid #3A4746}.rc-osw button svg{width:32px;height:32px;display:block}.rc-osw button[aria-pressed=true]{outline:2px solid #ED6A5E;outline-offset:-1px;background:#33403F}.rc-osw .rc-ono{width:auto;padding:0 10px;font-size:12px}
/* v0.16: Möbel-Lager (Kleiderschrank, Regal, Kühlschrank) */
.rc-sbox{display:grid;grid-template-columns:auto auto;gap:6px 22px;align-items:start}.rc-sbox h3 small{font-weight:600;font-size:12px;margin-left:6px}
.rc-shint{margin:-4px 0 8px!important}.rc-sfoot{grid-column:1/-1}
.rc-sgrid{display:grid;grid-template-columns:repeat(8,46px);gap:4px}.rc-store .rc-igrid{grid-template-columns:repeat(9,46px)}.rc-store .rc-ibox .rc-slot2{width:46px;height:46px}.rc-store .rc-ibox .rc-slot2 svg{width:32px;height:32px}
.rc-sgrid .rc-slot2{background:rgba(74,109,124,.22);border-color:#4A6D7C}
.rc-slot2.rc-nope{animation:rc-nope .45s ease-out}@keyframes rc-nope{0%,60%{border-color:#ED6A5E;background:rgba(237,106,94,.35)}100%{}}
@media (max-width:1000px){.rc-sbox{grid-template-columns:auto}}
.rc-ui:has(.rc-inv) .rc-prompt,.rc-ui:has(.rc-music) .rc-prompt{display:none}
/* v0.17: Fokus-Leiste, Fokus im Laptop, Einkaufen */
.rc-focus{position:absolute;left:16px;top:14px;display:grid;grid-template-columns:auto 170px auto;align-items:center;gap:9px;background:rgba(22,23,26,.72);border-left:4px solid #62929E;padding:7px 12px;pointer-events:none;z-index:11}
.rc-focus span{font-weight:800;font-size:13px;color:#ECEAE4;letter-spacing:.04em}
.rc-focus i{display:block;height:10px;background:#2A2C30;border:1px solid #44474D;overflow:hidden}.rc-focus i b{display:block;height:100%;width:0;background:#62929E;transition:width .4s linear}
.rc-focus em{font-style:normal;font-weight:800;font-size:12px;color:#C6C5B9;min-width:42px;font-variant-numeric:tabular-nums}
.rc-focus.rc-up i b{background:#7FC8D4}.rc-focus.rc-full{border-left-color:#ED6A5E}.rc-focus.rc-full i b{background:#ED6A5E;animation:rc-fglow 1.6s ease-in-out infinite}.rc-focus.rc-full em{color:#ED6A5E}
@keyframes rc-fglow{50%{filter:brightness(1.35)}}
.rc-where{top:52px!important}
.rc-lfok{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#C6C5B9;margin-right:6px}.rc-lfok i{display:block;width:70px;height:8px;background:#2A2C30;border:1px solid #62929E;overflow:hidden}.rc-lfok i b{display:block;height:100%;width:0;background:#62929E}
.rc-lfok em{font-style:normal;color:#fff;font-variant-numeric:tabular-nums;min-width:44px}.rc-lfok.rc-up i b{background:#7FC8D4}.rc-lfok.rc-full i b{background:#ED6A5E}.rc-lfok.rc-full em{color:#ED6A5E}
.rc-fboost{display:inline-block;margin:4px 0 0;padding:3px 10px;background:rgba(237,106,94,.16);border:1px solid #ED6A5E;color:#ED6A5E;font-weight:800}
.rc-shop .rc-cds{max-height:min(56vh,520px);overflow-y:auto;padding-right:4px}.rc-shop .rc-cd button{white-space:nowrap}.rc-shop .rc-cd small{max-width:220px}
/* v0.19.1: Periodensystem (Chemie) */
.rc-phint{margin:-4px 0 8px}
.rc-pse{position:relative}
.rc-ptab{display:grid;grid-template-columns:repeat(18,minmax(26px,1fr));grid-template-rows:repeat(7,minmax(34px,auto)) 8px repeat(2,minmax(34px,auto));gap:2px}
.rc-root .rc-pe{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1px 0!important;min-width:0;background:var(--c)!important;border:1px solid rgba(0,0,0,.25)!important;color:#fff!important;cursor:pointer;transition:transform .12s,opacity .2s;line-height:1}
.rc-pe small{font-size:9px;font-weight:700;opacity:.8}.rc-pe b{font-size:14px;font-weight:800}
.rc-root .rc-pe:hover{transform:scale(1.35);z-index:3;outline:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.5)}.rc-root .rc-pe.rc-on{outline:3px solid #ED6A5E;z-index:2}
.rc-pe.rc-pdim{opacity:.38}.rc-pe.rc-pdim:hover{opacity:1}
.rc-pph{display:flex;align-items:center;justify-content:center;background:var(--c);opacity:.55;font-size:9px;font-weight:800;color:#fff}
.rc-plab{display:flex;align-items:center;justify-content:flex-end;padding-right:6px;font-size:11px;font-weight:700;color:#A9ACB2}
.rc-pinfo{display:none;position:absolute;z-index:5;width:310px;background:#2E3A39;border:1px solid #62929E;box-shadow:0 10px 28px rgba(0,0,0,.55);padding:12px}.rc-pinfo.rc-pvis{display:block}.rc-pinfo.rc-popen{animation:rc-popen .2s ease-out}
.rc-root .rc-px{position:absolute;right:6px;top:6px;padding:0 8px!important;font-size:18px!important;line-height:26px}
@keyframes rc-popen{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.rc-pcard{display:flex;gap:12px;align-items:center;margin-bottom:8px;padding-right:22px}.rc-pcard h3{margin:0;font-size:20px}.rc-pcard p{margin:2px 0 0}
.rc-ptile{display:flex;flex-direction:column;align-items:center;justify-content:center;width:74px;height:74px;flex:none;background:var(--c);color:#fff;border:1px solid rgba(0,0,0,.3)}
.rc-ptile small{font-size:12px;font-weight:700;align-self:flex-start;margin-left:6px;opacity:.85}.rc-ptile b{font-size:30px;font-weight:800;line-height:1}.rc-ptile i{font-style:normal;font-size:11px;opacity:.85}
.rc-prad{font-style:normal;color:#ED6A5E;font-weight:700}
.rc-prows>div{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px solid #44514F;font-size:13px}.rc-prows span{color:#A9ACB2}.rc-prows b{text-align:right}.rc-prows b small{display:block;font-weight:500}
.rc-pbohr{display:flex;gap:10px;align-items:center;margin-top:8px}.rc-pbohr p{margin:0;font-size:13px;line-height:1.45;color:#C6C5B9}.rc-pbohr svg{flex:none}
.rc-plg{margin:8px 0}
.rc-pctl{display:grid;grid-template-columns:minmax(220px,1fr) minmax(0,1.4fr);gap:18px;align-items:start;margin-top:6px}
.rc-pq{max-width:560px;margin:0 auto;text-align:center}.rc-pq .rc-btns{justify-content:center}.rc-pq h3{margin:14px 0 12px;font-size:20px}
.rc-ptile.rc-pbig{width:130px;height:130px;margin:6px auto 0}.rc-ptile.rc-pbig b{font-size:60px}
.rc-pin{display:flex;gap:8px;justify-content:center}.rc-root .rc-pin input{flex:1;max-width:340px;font:700 20px var(--f-body,system-ui,sans-serif);padding:9px 12px;background:#1B1C1F;border:2px solid #62929E;outline:0}.rc-root .rc-pin input:focus{border-color:#ED6A5E}
.rc-pfb{margin:14px auto 4px;padding:10px 12px;border-left:4px solid #4A5A5B;background:#33403F;display:flex;flex-direction:column;gap:4px;text-align:left}
.rc-pfb.rc-vg{border-left-color:#7FC8D4}.rc-pfb.rc-vg>b{color:#7FC8D4}.rc-pfb.rc-vh{border-left-color:#C6C5B9}.rc-pfb.rc-vb{border-left-color:#ED6A5E}.rc-pfb.rc-vb>b{color:#ED6A5E}
.rc-dots i.rc-half{background:#C6C5B9}
.rc-pmini{display:inline-flex;align-items:center;justify-content:center;width:34px;height:28px;background:var(--c);color:#fff;font-weight:800}
@media (max-width:980px){.rc-pctl{grid-template-columns:1fr}}
/* v0.19.2: Schalenmodelle bauen (Chemie) */
.rc-sset{display:grid;grid-template-columns:220px minmax(0,1fr);gap:18px;align-items:start}.rc-slist{margin:4px 0 12px;padding-left:18px;line-height:1.7}
.rc-sbuild{position:relative;display:flex;gap:12px;align-items:flex-start}.rc-sbig{flex-direction:column;align-items:stretch}.rc-sbig .rc-swork{width:100%}/* v0.21: großes Periodensystem im Steckbrief */.rc-bigpse h4{margin:14px 0 6px}.rc-bscroll{overflow-x:auto;padding-bottom:4px}.rc-bpt{display:grid;grid-template-columns:20px repeat(18,minmax(50px,1fr));grid-template-rows:auto repeat(7,60px) 10px repeat(2,60px);gap:2px;min-width:960px}.rc-bpe{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:2px 2px 3px;background:var(--c);color:#fff;border:1px solid rgba(0,0,0,.25);line-height:1.1;overflow:hidden;user-select:none}.rc-bpe small{position:absolute;left:3px;top:2px;font-size:11px;font-weight:700}.rc-bpe b{font-size:19px;font-weight:800}.rc-bpe span{font-size:8.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.95}.rc-bpe i{font-style:normal;font-size:9.5px;opacity:.9}.rc-bph2{justify-content:center;font-size:11px;font-weight:700}.rc-bgh{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:11px;color:#A9ACB2;padding-bottom:2px}.rc-bgh b{color:#E8E6DF;font-size:12px}.rc-bph{display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#E8E6DF}.rc-blab{display:flex;align-items:center;justify-content:flex-end;padding-right:6px;font-size:11px;color:#A9ACB2}.rc-swork{flex:1;min-width:0}.rc-swork h3{margin:2px 0 8px}
.rc-sarea{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:start}
.rc-ssvg{background:#2A3534;border:1px solid #44514F;display:flex;justify-content:center;padding:6px}
.rc-shit{stroke:transparent;cursor:pointer;pointer-events:stroke}.rc-shit:hover{stroke:rgba(237,106,94,.18)}
.rc-sctl h4{margin:4px 0 4px}.rc-srow{display:grid;grid-template-columns:1fr 30px 38px 30px;align-items:center;gap:4px;margin-bottom:4px;font-size:13px}
.rc-srow b{text-align:center;font-size:16px}.rc-root .rc-srow button{padding:2px 0!important;font-size:16px!important;font-weight:800}.rc-shelp{font-size:12px;margin:8px 0 4px}
.rc-spse{flex:none;width:44px;align-self:stretch}.rc-spse.rc-sopen{position:absolute;right:0;top:0;z-index:6;width:min(390px,70%);max-height:100%;overflow:auto;background:#2E3A39;border:1px solid #62929E;box-shadow:-10px 0 26px rgba(0,0,0,.5);padding:8px;animation:rc-sdraw .2s ease-out}
@keyframes rc-sdraw{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
.rc-root .rc-stab{writing-mode:vertical-rl;height:100%;min-height:200px;width:40px;padding:10px 0!important;font-weight:800}
.rc-shead{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px}.rc-root .rc-shead button{padding:2px 9px!important}
.rc-smini{grid-template-columns:repeat(18,minmax(0,1fr));grid-template-rows:repeat(7,24px) 4px repeat(2,24px);gap:1px}
.rc-smini .rc-pe small{display:none}.rc-smini .rc-pe b{font-size:10px}.rc-root .rc-smini .rc-pe:hover{transform:scale(1.6)}
.rc-sfact{font-size:13px;margin-top:8px;line-height:1.45}
.rc-sfb{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:14px;margin-top:10px;background:#33403F;padding:10px;border:1px solid #44514F}
.rc-sfl>div{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;padding:3px 0;font-size:13px}.rc-sfl b{white-space:nowrap}.rc-sfl i{font-style:normal;font-weight:800}
.rc-sfl .rc-vg i{color:#7FC8D4}.rc-sfl .rc-vb i,.rc-sfl .rc-vb small{color:#ED6A5E}.rc-sgot{margin:6px 0 0;font-weight:800}.rc-scmp{text-align:center}.rc-scmp small{color:#A9ACB2;font-weight:700}
.rc-sdone{display:grid;grid-template-columns:40px 1fr auto 50px;gap:10px;align-items:center;background:#33403F;border-left:4px solid #4A5A5B;padding:6px 10px}
.rc-sdone.rc-vg{border-left-color:#7FC8D4}.rc-sdone.rc-vh{border-left-color:#C6C5B9}.rc-sdone.rc-vb{border-left-color:#ED6A5E}.rc-sdone b{color:#fff}
.rc-sicons{display:flex;gap:4px}.rc-sicons i{font-style:normal;font-weight:800;width:20px;text-align:center}.rc-sicons .rc-ok{color:#7FC8D4}.rc-sicons .rc-no{color:#ED6A5E}.rc-sdone .rc-vp{text-align:right}
@media (max-width:700px){.rc-sfb{grid-template-columns:1fr}}
.rc-srow.rc-slock b{color:#A9ACB2}.rc-srow.rc-slock button{opacity:.35}
.rc-subj button{position:relative}.rc-subj button .rc-bban em{display:none}.rc-subj button .rc-bban{position:absolute;top:0;right:0;margin:0!important;padding:2px 7px!important;align-self:auto;display:flex;justify-content:space-between;gap:6px;margin-top:7px;padding:3px 6px;background:#ED6A5E;color:#1B1C1F;font-size:11px;font-weight:800}
.rc-subj button .rc-bban{flex-wrap:wrap}.rc-bban b,.rc-bban em{white-space:nowrap}.rc-bban b{font-size:11px!important}.rc-bban em{font-style:normal;font-variant-numeric:tabular-nums}
.rc-bbar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;margin:0 0 10px;padding:7px 10px;background:#ED6A5E;color:#1B1C1F;font-size:13px}
.rc-bbar em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}
.rc-ebon{color:#ED6A5E!important}
.rc-tset{max-width:640px}
.rc-tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.rc-tf{display:flex;flex-direction:column;gap:3px;background:#33403F;border:1px solid #44514F;padding:7px 8px}
.rc-tf label{font-size:12px;font-weight:700;color:#C6C5B9}
.rc-tf input{width:100%;box-sizing:border-box;font-size:17px;font-weight:800;padding:4px 6px}
.rc-tf.rc-vg{border-color:#62929E}.rc-tf.rc-vb{border-color:#ED6A5E}
.rc-tfr{min-height:14px;font-size:12px;font-weight:800}.rc-tf.rc-vg .rc-tfr{color:#7FC8D4}.rc-tf.rc-vb .rc-tfr{color:#ED6A5E}
.rc-thg{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.rc-thg button{padding:3px 0!important;font-size:12px!important;font-weight:800}
.rc-thg button.rc-vsel{background:#62929E;border-color:#62929E;color:#1B1C1F}
.rc-tdone{max-width:460px;margin:10px auto;text-align:left}
.rc-kmaps{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-bottom:10px}
.rc-kmaps button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:8px 10px}
.rc-kmaps button small{color:#A9ACB2;font-weight:600}
.rc-kmaps button.rc-vsel{border-color:#ED6A5E;background:#3A4746}
.rc-khint{margin:2px 0 6px}
.rc-kq{display:flex;flex-direction:column;height:100%;min-height:340px}
.rc-kq .rc-lhead h2{margin-bottom:0}
.rc-kwrap{position:relative;flex:1;min-height:240px;background:#26302F;border:1px solid #44514F;user-select:none}
.rc-ksvg{position:absolute;inset:0;display:block;width:100%;height:100%}
.rc-ksvg path{fill:#3E4C4B;stroke:#62929E;stroke-width:.7px;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.rc-ksvg path:not([data-ld]){fill:#323C3C}
.rc-ksvg path.rc-kt{fill:#ED6A5E;cursor:pointer;animation:rc-kpulse 1.1s ease-in-out infinite}
.rc-ksvg path.rc-kcur{fill:#C6C5B9}
.rc-klupe{position:absolute;width:230px;height:230px;border-radius:50%;overflow:hidden;border:3px solid #ECEAE4;box-shadow:0 8px 26px rgba(0,0,0,.55);background:#26302F;pointer-events:none;z-index:4}
.rc-klsvg{display:block;width:100%;height:100%}.rc-klsvg path{fill:#3E4C4B;stroke:#62929E;stroke-width:.8px;vector-effect:non-scaling-stroke;stroke-linejoin:round}.rc-klsvg path:not([data-ld]){fill:#323C3C}.rc-klsvg path.rc-kt{fill:#ED6A5E}.rc-klsvg path.rc-kcur{fill:#C6C5B9}
.rc-klsvg path.rc-kok{fill:#62929E}.rc-klsvg path.rc-khalf{fill:#8E8C6E}.rc-klsvg path.rc-kno{fill:#7E3F38}.rc-klsvg .rc-khit{fill:transparent;stroke:none}.rc-klsvg circle.rc-kr{fill:none;stroke:#ED6A5E;stroke-width:1.5px;vector-effect:non-scaling-stroke}
.rc-klupe>i{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;background:linear-gradient(#ECEAE4,#ECEAE4) center/2px 100% no-repeat,linear-gradient(#ECEAE4,#ECEAE4) center/100% 2px no-repeat;opacity:.85}
.rc-klupe>b{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font-size:11px;font-weight:800;color:#fff;background:rgba(27,28,31,.75);padding:1px 6px}
.rc-klon{cursor:crosshair}.rc-klegend{position:absolute;left:8px;bottom:8px;display:flex;align-items:center;gap:7px;padding:5px 9px;background:rgba(27,28,31,.82);border:1px solid #4A6D7C;color:#ECEAE4;font-size:12px;font-weight:700;pointer-events:none;z-index:3}.rc-klegend svg{color:#7FC8D4;flex:none}
.rc-ksvg path.rc-kok{fill:#62929E}.rc-ksvg path.rc-khalf{fill:#8E8C6E}.rc-ksvg path.rc-kno{fill:#7E3F38}
@keyframes rc-kpulse{0%,100%{fill:#ED6A5E}50%{fill:#6B3732}}
.rc-kr{fill:none;stroke:#ED6A5E;stroke-width:2px;vector-effect:non-scaling-stroke;transform-box:fill-box;transform-origin:center}
.rc-krp{animation:rc-kring 1.1s ease-in-out infinite}
@keyframes rc-kring{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.6);opacity:.45}}
.rc-khit{fill:transparent;cursor:pointer}
.rc-kpop{position:absolute;z-index:5;width:250px;background:#2E3A39;border:1px solid #ED6A5E;box-shadow:0 8px 24px rgba(0,0,0,.5)}
.rc-kdrag{display:flex;align-items:center;gap:6px;padding:5px 6px 5px 8px;background:#475657;font-size:12px;font-weight:800;cursor:move;touch-action:none}
.rc-kdrag span{color:#A9ACB2}.rc-kdrag button{margin-left:auto;padding:0 6px!important;font-size:14px!important}
.rc-kin{display:flex;gap:4px;padding:8px}
.rc-kin input{flex:1;min-width:0;font-size:15px;font-weight:700;padding:5px 7px}
.rc-kin input.rc-half{border-color:#C6C5B9;color:#C6C5B9}
#rc-kfb{padding:0 8px}#rc-kfb p{margin:0 0 6px;font-weight:700;font-size:13px}#rc-kfb .rc-btns{margin:0 0 8px}
.rc-khalft{color:#C6C5B9}
.rc-kdone{max-width:520px}
.rc-lbody{position:relative}
.rc-pinfo.rc-win{z-index:8}
.rc-wbar{display:flex;align-items:center;gap:6px;margin:-12px -12px 10px;padding:4px 5px 4px 9px;background:#475657;font-size:12px;font-weight:800;color:#ECEAE4;cursor:move;touch-action:none;user-select:none}
.rc-wbar>span{color:#A9ACB2}.rc-wbar button{padding:1px 8px!important;font-size:12px!important}.rc-wbar button:last-child{margin-left:auto;font-size:15px!important}
.rc-wbar button+button{margin-left:auto}
#rc-sfloat{width:300px}
#rc-sfloat .rc-pcard{padding-right:0}
.rc-hunger{position:absolute;left:16px;top:52px;display:grid;grid-template-columns:auto 170px auto;align-items:center;gap:9px;background:rgba(22,23,26,.72);border-left:4px solid #E8C66A;padding:7px 12px;pointer-events:none;z-index:11}
.rc-hunger span{font-weight:800;font-size:13px;color:#ECEAE4;letter-spacing:.04em;min-width:42px}
.rc-hunger i{display:block;height:10px;background:#2A2C30;border:1px solid #44474D;overflow:hidden}.rc-hunger i b{display:block;height:100%;width:0;background:#E8C66A;transition:width .4s linear}
.rc-hunger em{font-style:normal;font-weight:800;font-size:12px;color:#C6C5B9;min-width:42px;font-variant-numeric:tabular-nums}
.rc-hunger.rc-low{border-left-color:#ED6A5E}.rc-hunger.rc-low i b{background:#ED6A5E;animation:rc-fglow 1.2s ease-in-out infinite}.rc-hunger.rc-low em{color:#ED6A5E}
.rc-hud .rc-where{top:90px!important}
.rc-dimhud .rc-hunger{opacity:.9}
.rc-faint{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1.2s ease;z-index:30;display:flex;align-items:center;justify-content:center;pointer-events:none}
.rc-faint.rc-on{opacity:1;pointer-events:auto}.rc-faint p{color:#C6C5B9;font-size:18px;font-weight:700}
.rc-makler button[disabled]{opacity:.45;cursor:default}
.rc-loadmap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#111214;color:#C6C5B9;font-size:15px;z-index:40}
/* v0.22: Minispiele (Kopfrechen-Kette, Fehler-Detektiv, Mi familia, Tierklassen, Phänomene, Zeitstrahl) */
.rc-root .rc-gset em,.rc-root .rc-fe em,.rc-root .rc-mf em,.rc-root .rc-zs em,.rc-root .rc-kk em{font-style:normal}
.rc-kk{display:flex;justify-content:center;margin-top:6px}
.rc-kkcard{min-width:320px;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#33403F;border:3px solid #4A5A5B;padding:18px 26px}
.rc-kkcard small{color:#A9ACB2;font-weight:800;font-size:13px;letter-spacing:.04em}.rc-kkcard>b{font:800 76px var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums;line-height:1}
.rc-kkcard[data-k]>b{animation:rc-kkin .18s ease-out}.rc-kkstart{border-color:#62929E}.rc-kkstart>b{color:#7FC8D4}.rc-kkask{border-color:#ED6A5E;min-height:0}
@keyframes rc-kkin{from{transform:scale(.82);opacity:.2}to{transform:scale(1);opacity:1}}
.rc-kkway{display:flex;flex-wrap:wrap;gap:4px 8px;justify-content:center;margin:6px auto 0;max-width:640px;font-variant-numeric:tabular-nums}.rc-kkway span{background:#33403F;padding:4px 8px}.rc-kkway b{color:#fff}
.rc-mcx{max-width:680px;margin:0 auto}.rc-mcxq{background:#33403F;border-left:4px solid #62929E;padding:14px 16px;margin-bottom:12px}.rc-mcxq small{display:block;color:#A9ACB2;font-weight:800;font-size:12px;letter-spacing:.04em;margin-bottom:4px}
.rc-mcxq p{margin:0;font:800 22px/1.3 var(--f-display,system-ui,sans-serif);color:#fff}.rc-mcxsub{margin-top:8px;color:#C6C5B9;font-size:14px;font-weight:600}
.rc-tk .rc-mc{grid-template-columns:repeat(5,1fr)}.rc-tk .rc-mc button{text-align:center}.rc-tk .rc-mc kbd{display:block;width:auto;margin-bottom:2px}.rc-tk .rc-mcxq p{font-size:30px}
.rc-ph .rc-mc{grid-template-columns:1fr}.rc-fo .rc-mc{grid-template-columns:1fr}.rc-fo .rc-mc button{font:700 18px/1.35 "Cambria Math","STIX Two Math","Times New Roman",serif;letter-spacing:.01em}
.rc-mcxe{margin-top:12px;background:#33403F;border-left:4px solid #4A5A5B;padding:10px 14px;line-height:1.45}.rc-mcxe.rc-vg{border-left-color:#7FC8D4}.rc-mcxe.rc-vg b{color:#7FC8D4}.rc-mcxe.rc-vb{border-left-color:#ED6A5E}.rc-mcxe.rc-vb b{color:#ED6A5E}
.rc-mcx .rc-btns{justify-content:center}.rc-root .rc-mcx .rc-mc button:disabled{opacity:.5}.rc-root .rc-mcx .rc-mc button.rc-good:disabled,.rc-root .rc-mcx .rc-mc button.rc-bad:disabled{opacity:1}
.rc-fe{display:flex;flex-direction:column;gap:8px;max-width:820px;margin:4px auto 0}
.rc-fesatz{display:grid;grid-template-columns:26px 1fr;gap:2px 8px;align-items:baseline;background:#33403F;border:1px solid #4A5A5B;border-left:4px solid #4A5A5B;padding:9px 12px}
.rc-fesatz>i{font-style:normal;color:#8A8E96;font-weight:800}.rc-fesatz p{margin:0;font-size:19px;line-height:1.9;color:#ECEAE4}.rc-fesatz small{grid-column:2;font-size:12px;font-weight:700;color:#A9ACB2}
.rc-fesatz.rc-vg{border-left-color:#7FC8D4}.rc-fesatz.rc-vm{border-left-color:#C6C5B9}.rc-fesatz.rc-vb{border-left-color:#ED6A5E}
.rc-root .rc-few{font:inherit!important;color:inherit;background:transparent;border:0;border-bottom:2px solid transparent;padding:0 1px!important;line-height:1.3}
.rc-root .rc-few:hover:not(:disabled){border-bottom-color:#62929E;background:rgba(98,146,158,.18)}.rc-root .rc-few:disabled{opacity:1}
.rc-root .rc-few.rc-fef{color:#fff}.rc-few s{color:#ED6A5E}.rc-few.rc-fef b{color:#7FC8D4}.rc-root .rc-few.rc-fex{border-bottom-color:#ED6A5E}.rc-few em{color:#ED6A5E;font-weight:700}
.rc-root .rc-fein{font:700 18px var(--f-body,system-ui,sans-serif)!important;padding:1px 6px!important;background:#1B1C1F;border:2px solid #ED6A5E;color:#fff;outline:0;width:auto!important}
.rc-feon{display:inline-flex;align-items:center;gap:2px}.rc-root .rc-fexx{padding:0 6px!important;font-size:14px!important;line-height:1.6;background:#ED6A5E!important;color:#fff!important;border:0!important}
.rc-femulti p{font-size:18px;line-height:2}.rc-feart{text-decoration:none;font-size:11px;font-weight:800;color:#1B1C1F;background:#C6C5B9;padding:0 4px;margin-left:2px;vertical-align:2px}
.rc-ztwrap{overflow-x:auto}.rc-zt{width:100%;border-collapse:collapse;font-size:14px}.rc-zt th,.rc-zt td{border:1px solid #3E4B4C;padding:6px 7px;text-align:left;vertical-align:middle}
.rc-zt thead th{background:#4A6D7C;color:#fff;font-size:13px;font-weight:800}.rc-zt thead th small{display:block;font-size:10.5px;font-weight:600;color:#D6E4E8;margin-top:2px}.rc-zt tbody th{white-space:nowrap;font-weight:600;color:#C6C5B9;background:#2A3133}.rc-zt tbody th b{color:#fff}
.rc-zt input{width:100%;min-width:110px;padding:5px 6px;background:#1F2125;border:1px solid #44474D;color:#fff;font:inherit}.rc-zt input:focus{border-color:#62929E;outline:none}
.rc-ztgiv{background:#3C4A3F;color:#E3EED8;font-weight:800}.rc-ztok{background:rgba(127,163,107,.22);color:#CFE6C2}.rc-ztno{background:rgba(237,106,94,.16)}.rc-ztno s{color:#D99089}.rc-ztno b{color:#fff}.rc-ztres{margin:8px 0 0}
.rc-fe~.rc-btns,.rc-mf~.rc-btns,.rc-zs~.rc-btns{justify-content:center}
.rc-mf{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.rc-mftree{position:relative;height:340px;background:#2E3A39;border:1px solid #4A5A5B}
.rc-mflin{position:absolute;inset:0;width:100%;height:100%}.rc-mflin line{stroke:#62929E;stroke-width:2px;vector-effect:non-scaling-stroke}
.rc-root .rc-mfp{position:absolute;transform:translate(-50%,-50%);width:20%;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;background:#33403F;border:2px dashed #8A8E96;padding:4px!important}
.rc-mfp small{color:#A9ACB2;font-size:11px;font-weight:800}.rc-mfp b{font-size:15px;color:#fff}.rc-mfp em{font-size:12px;color:#7FC8D4;font-weight:800}
.rc-root .rc-mfp.rc-mffix{border-style:solid;border-color:#4A6D7C;background:#3B4A4A;opacity:1}.rc-root .rc-mfp.rc-mfset{border-style:solid;border-color:#C6C5B9}.rc-root .rc-mfp.rc-mfaim:not(.rc-mffix){border-color:#ED6A5E}
.rc-root .rc-mfp.rc-vg{border:2px solid #7FC8D4;opacity:1}.rc-root .rc-mfp.rc-vb{border:2px solid #ED6A5E;opacity:1}.rc-mfp.rc-vb b{color:#ED6A5E;text-decoration:line-through}
.rc-mfside h4{margin:0 0 6px;font-size:13px;color:#A9ACB2}.rc-mfside ol{margin:0 0 10px;padding-left:20px;line-height:1.5;font-size:15px}.rc-mfside li{margin-bottom:2px}
.rc-mfpool{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.rc-root .rc-mfn{font-size:15px!important;padding:7px 12px!important;background:#33403F}.rc-root .rc-mfn.rc-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}.rc-root .rc-mfn.rc-mfused{opacity:.35}
.rc-mfgl{display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;font-size:11px;line-height:1.35;color:#A9ACB2}.rc-mfgl h4{grid-column:1/-1}.rc-mfgl b{color:#ECEAE4}
.rc-zs{max-width:900px;margin:0 auto}.rc-zsaxis{display:flex;justify-content:space-between;font-size:12px;font-weight:800;color:#A9ACB2;border-bottom:3px solid #62929E;padding-bottom:4px;margin-bottom:8px}
.rc-zsrow{display:grid;gap:6px}.rc-root .rc-zsslot{min-height:96px;display:flex;align-items:stretch;justify-content:center;background:#2E3A39;border:2px dashed #4A5A5B;padding:0!important}
.rc-root button.rc-zsslot{align-items:center}.rc-zsslot>i{font-style:normal;font:800 22px var(--f-display,system-ui,sans-serif);color:#4A5A5B}.rc-root .rc-zsslot.rc-mfaim{border-color:#ED6A5E}
.rc-zsslot.rc-zsfull{border-style:solid;border-color:#C6C5B9}.rc-zsslot.rc-vg{border-color:#7FC8D4}.rc-zsslot.rc-vb{border:2px solid #ED6A5E}
.rc-root .rc-zscard{display:flex;flex-direction:column;justify-content:center;gap:4px;width:100%;min-height:92px;background:#33403F;font-size:13px!important;line-height:1.3;text-align:center;padding:8px!important}
.rc-root .rc-zscard:disabled{opacity:1}.rc-zscard b{color:#7FC8D4;font-size:13px}.rc-vb .rc-zscard b{color:#ED6A5E}
.rc-zspool{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:14px}.rc-root .rc-zscard.rc-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.rc-zstime{font-variant-numeric:tabular-nums;font-weight:800;color:#fff}.rc-zstime.rc-bad{color:#ED6A5E}
.rc-zsord{margin:6px 0 0;padding-left:22px;line-height:1.6}.rc-zsord b{color:#7FC8D4;margin-right:6px}
@media (max-width:720px){.rc-mf{grid-template-columns:1fr}.rc-tk .rc-mc{grid-template-columns:1fr 1fr}}
/* v0.23: Mathe-Übungen (Aufgaben mit Feldern, Term-Waage, Winkel, Symmetrie) */
.rc-af{max-width:820px;margin:0 auto}.rc-afrc{position:relative}.rc-rcbtn{float:right;display:inline-flex;align-items:center;gap:6px;padding:4px 10px!important;font-size:12px!important}.rc-rcbtn[aria-pressed=true]{background:#62929E!important;color:#fff!important}
.rc-rc{position:absolute;z-index:20;width:232px;background:#24282C;border:1px solid #62929E;box-shadow:0 10px 30px rgba(0,0,0,.45);user-select:none}.rc-rchead{display:flex;align-items:center;justify-content:space-between;padding:5px 6px 5px 10px;background:#4A6D7C;cursor:move;touch-action:none}.rc-rchead b{font-size:12px;color:#fff}.rc-rchead button{padding:0 8px!important;background:none!important;border:0!important;color:#fff!important;font-size:16px!important}
.rc-rcdisp{padding:8px 10px;background:#171A1C;text-align:right;min-height:52px;display:flex;flex-direction:column;justify-content:flex-end}.rc-rcdisp small{color:#A9ACB2;font-size:11px;min-height:14px;word-break:break-all}.rc-rcdisp span{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;word-break:break-all;font-variant-numeric:tabular-nums}
.rc-rckeys{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:6px}.rc-rckeys button{padding:9px 0!important;font:700 15px var(--f-body,system-ui,sans-serif)!important;min-width:0}.rc-rckeys .rc-rcop{background:#3A4446!important}.rc-rckeys .rc-rcc{color:#ED6A5E!important}.rc-rckeys .rc-rceq{grid-column:span 2;background:#ED6A5E!important;color:#fff!important}.rc-rckeys .rc-rcput{grid-column:span 2;font-size:12px!important}.rc-afk{display:block;color:#A9ACB2;font-weight:800;font-size:12px;letter-spacing:.04em;margin-bottom:2px}.rc-afq{margin:0 0 12px;font:800 20px/1.3 var(--f-display,system-ui,sans-serif);color:#fff}
.rc-afbody{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}.rc-afbild{flex:0 1 auto;max-width:100%;overflow-x:auto}.rc-affs{flex:1 1 240px;display:flex;flex-direction:column;gap:10px;min-width:220px}
.rc-aff{background:#33403F;border-left:4px solid #4A5A5B;padding:8px 12px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.rc-aff label{font-weight:800;font-size:14px;color:#C6C5B9;min-width:70px}
.rc-root .rc-aff input{width:130px!important;font:700 18px var(--f-body,system-ui,sans-serif)!important;padding:6px 8px!important;background:#1B1C1F;border:2px solid #4A5A5B;color:#fff;outline:0}.rc-root .rc-aff input:focus{border-color:#62929E}
.rc-aff>span{color:#A9ACB2;font-weight:700}.rc-aff em{flex-basis:100%;font-style:normal;font-size:13px;font-weight:800;color:#7FC8D4}.rc-aff.rc-vg{border-left-color:#7FC8D4}.rc-aff.rc-vb{border-left-color:#ED6A5E}
.rc-affw{flex-direction:column;align-items:stretch}.rc-afw{display:flex;flex-wrap:wrap;gap:6px}.rc-root .rc-afw button{flex:1 1 auto;font-size:14px!important;padding:8px 10px!important;background:#2B3534}
.rc-root .rc-afw button.rc-on{background:#4A6D7C;border-color:#62929E;color:#fff}.rc-root .rc-afw button.rc-good{border-color:#7FC8D4;color:#7FC8D4;opacity:1}.rc-root .rc-afw button.rc-bad{border-color:#ED6A5E;color:#ED6A5E;opacity:1}.rc-root .rc-afw button:disabled{opacity:.5}
.rc-af .rc-btns{justify-content:center}.rc-afnach{margin-top:10px}.rc-afwt .rc-affs{flex-direction:row;flex-wrap:wrap}.rc-afwt .rc-aff{flex:1 1 130px}.rc-afwt .rc-affw{flex-basis:100%}.rc-afwt .rc-aff label{min-width:0}.rc-root .rc-afwt .rc-aff input{width:90px!important}
.rc-wt{border-collapse:collapse;font-variant-numeric:tabular-nums}.rc-wt th,.rc-wt td{border:1px solid #4A5A5B;padding:8px 12px;text-align:center;font-size:16px}.rc-wt th{background:#33403F;color:#C6C5B9;font-size:13px;text-align:left;max-width:150px}.rc-wt td{background:#2B3534;color:#fff;min-width:46px;font-weight:700}.rc-wt td.rc-tgap{background:#ED6A5E;color:#fff;font-weight:800}
.rc-tag{position:relative;width:220px;background:#ECEAE4;color:#1B1C1F;padding:16px 18px 18px;display:flex;flex-direction:column;gap:4px;clip-path:polygon(14% 0,100% 0,100% 100%,14% 100%,0 50%)}
.rc-tag b{font-size:16px;padding-left:16px}.rc-tag s{font-size:16px;color:#6B6E74;padding-left:16px}.rc-tag i{position:absolute;right:10px;top:10px;font-style:normal;background:#ED6A5E;color:#fff;font-weight:800;padding:3px 7px;font-size:14px}.rc-tag span{font:800 30px var(--f-display,system-ui,sans-serif);padding-left:16px;color:#1B1C1F}
.rc-fl{display:block;max-width:100%;height:auto}.rc-flg line{stroke:#3E4B4C;stroke-width:1}.rc-flf{fill:rgba(98,146,158,.35);stroke:#7FC8D4;stroke-width:2.5}.rc-flt{fill:#ECEAE4;font:700 13px var(--f-body,system-ui,sans-serif);text-anchor:middle}.rc-flt.rc-fll{text-anchor:start}.rc-flt.rc-flr{text-anchor:end}.rc-flh{stroke:#ED6A5E;stroke-width:2;stroke-dasharray:5 4}
.rc-rad{display:block}.rc-two{display:flex;gap:14px}.rc-two>div{display:flex;flex-direction:column;align-items:center}.rc-two b{color:#C6C5B9}.rc-wrow{display:flex;gap:8px;flex-wrap:wrap;max-width:200px}
.rc-karten{display:grid;grid-template-columns:repeat(5,34px);gap:4px}.rc-karten span{background:#ECEAE4;color:#1B1C1F;font-weight:800;text-align:center;padding:6px 0;font-size:14px}
.rc-sym{display:block;background:#2E3A39;border:1px solid #4A5A5B}.rc-symf{fill:#62929E;stroke:#ECEAE4;stroke-width:.06}polygon.rc-symf{stroke-width:1}.rc-symg{fill:rgba(237,106,94,.55)}.rc-symbad .rc-symg{fill:rgba(237,106,94,.75)}
.rc-symax{stroke:#E3C567;stroke-dasharray:3 2;vector-effect:non-scaling-stroke;stroke-width:2px!important}.rc-symc{fill:#E3C567}
.rc-symflip{transform-box:view-box;animation:rc-symflip 2.6s ease-in-out infinite}.rc-symrot{transform-box:view-box;animation:rc-symrot 2.6s ease-in-out infinite}
@keyframes rc-symflip{0%,15%{transform:scaleY(1)}50%,85%{transform:scaleY(-1)}100%{transform:scaleY(1)}}@keyframes rc-symrot{0%,15%{transform:rotate(0)}50%,85%{transform:rotate(180deg)}100%{transform:rotate(360deg)}}
.rc-symn{display:flex;gap:14px;flex-wrap:wrap}.rc-symn figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px}.rc-symn figcaption{font-size:12px;font-weight:800;color:#C6C5B9}
.rc-tw{max-width:820px;margin:0 auto}.rc-tweq{text-align:center;font:800 32px var(--f-display,system-ui,sans-serif);color:#fff;margin-bottom:6px;font-variant-numeric:tabular-nums}
.rc-tww{position:relative;height:150px;max-width:620px;margin:0 auto 10px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 10px}
.rc-twpan{position:relative;z-index:2;width:44%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100px;margin-bottom:46px}
.rc-twpan>i{display:block;width:100%;height:6px;background:#C6C5B9}.rc-twitems{display:flex;flex-wrap:wrap-reverse;justify-content:center;align-items:flex-end;gap:3px;padding:0 6px 3px;max-height:96px;overflow:hidden}
.rc-twbeam{position:absolute;left:8%;right:8%;bottom:46px;height:4px;background:#8A8E96;z-index:1}.rc-twpost{position:absolute;left:50%;bottom:0;width:10px;height:48px;margin-left:-5px;background:#8A8E96}.rc-twpost:after{content:"";position:absolute;left:-22px;bottom:0;width:54px;height:8px;background:#8A8E96}
.rc-twx{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;background:#4A6D7C;border:2px solid #7FC8D4;color:#fff;font-weight:800;font-size:15px}.rc-twx.rc-twbig,.rc-twn.rc-twbig{width:auto;padding:0 8px}
.rc-tw10{display:inline-flex;align-items:center;justify-content:center;width:34px;height:24px;background:#E3C567;color:#1B1C1F;font-weight:800;font-size:12px}.rc-tw10:not(:empty){width:auto;min-width:34px;padding:0 5px}
.rc-tw1{display:inline-block;width:14px;height:14px;background:#E3C567}.rc-twn{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;background:#ED6A5E;color:#fff;font-weight:800;font-size:10px}
.rc-twrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:14px;align-items:start}.rc-twhist{margin:0;padding:8px 12px 8px 30px;background:#2B3534;font-variant-numeric:tabular-nums;max-height:200px;overflow:auto}
.rc-twhist li{color:#A9ACB2;line-height:1.7}.rc-twhist li b{font-weight:700}.rc-twhist li span{margin-left:10px;color:#ED6A5E;font-weight:800}.rc-twhist li.rc-twnow b{color:#fff}
.rc-twops{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.rc-root .rc-twops>button:not(.rc-pri){width:44px;font:800 20px var(--f-body,system-ui,sans-serif)!important;padding:6px 0!important;background:#33403F}.rc-root .rc-twops>button.rc-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.rc-root #rc-twin{width:90px!important;font:700 20px var(--f-body,system-ui,sans-serif)!important;padding:6px 8px!important;background:#1B1C1F;border:2px solid #62929E;color:#fff;outline:0}.rc-twctl .rc-btns{justify-content:flex-start;margin-top:8px}.rc-twctl p{margin:0 0 8px}
.rc-twres{background:#33403F;border-left:4px solid #4A5A5B;padding:10px 14px}.rc-twres.rc-vg{border-left-color:#7FC8D4}.rc-twres.rc-vm{border-left-color:#C6C5B9}.rc-twres.rc-vb{border-left-color:#ED6A5E}.rc-twres b{font-size:18px;color:#fff}.rc-twres p{margin:6px 0 0;color:#C6C5B9}.rc-twres pre{margin:4px 0 0;font:600 14px/1.6 var(--f-body,system-ui,sans-serif);color:#ECEAE4;white-space:pre-wrap}
.rc-tw>.rc-btns{justify-content:center}
.rc-wkbox{max-width:620px;margin:0 auto;display:flex;flex-direction:column;align-items:center}.rc-wkt{margin:0 0 2px;font:800 26px var(--f-display,system-ui,sans-serif);color:#fff}
.rc-wk{display:block;max-width:100%;height:auto;touch-action:none;cursor:pointer;user-select:none}.rc-wkprot{fill:rgba(198,197,185,.08);stroke:#4A5A5B;stroke-width:1}.rc-wktick{stroke:#8A8E96;stroke-width:1.2}.rc-wknum{fill:#A9ACB2;font:700 11px var(--f-body,system-ui,sans-serif);text-anchor:middle}
.rc-wkarc{fill:rgba(237,106,94,.25);stroke:#ED6A5E;stroke-width:1.5}.rc-wkarcz{fill:none;stroke:#7FC8D4;stroke-width:2;stroke-dasharray:4 3}.rc-wkz{stroke:#7FC8D4;stroke-width:3;stroke-dasharray:8 5}
.rc-wkfix{stroke:#ECEAE4;stroke-width:4}.rc-wkarm{stroke:#ED6A5E;stroke-width:4}.rc-wkknob{fill:#ED6A5E;stroke:#fff;stroke-width:2}.rc-wkv{fill:#ECEAE4}.rc-wkread{fill:#fff;font:800 26px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.rc-gdbox{max-width:760px}.rc-gdbox .rc-wkt{font-size:21px}.rc-gdbox>.rc-dim{margin:6px 0 0;font-size:12px}.rc-wkt small{font-size:14px;color:#A9ACB2;font-weight:700;margin-left:6px}
.rc-gdsvg{display:block;width:100%;height:min(42vh,440px);background:#F4F2EC;touch-action:none;user-select:none}.rc-gdfig{fill:rgba(98,146,158,.12);stroke:#2B2E30;stroke-width:2;stroke-linejoin:miter}
.rc-gdarc{fill:rgba(237,106,94,.28);stroke:#ED6A5E;stroke-width:2}.rc-gdal{fill:#C4483C;font:800 20px var(--f-display,system-ui,sans-serif);text-anchor:middle}.rc-gdsol{fill:#1F6F82;font:800 16px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.rc-gdarc2{fill:none;stroke:#1F6F82;stroke-width:2.5}.rc-gdsolb{fill:#F4F2EC;stroke:#1F6F82;stroke-width:1.5}.rc-gdpt{fill:#2B2E30}.rc-gdlab{fill:#2B2E30;font:800 15px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.rc-gd{cursor:grab}.rc-gd.rc-gdgrab{cursor:grabbing}.rc-gdbody{fill:rgba(210,226,230,.62);stroke:#4A6D7C;stroke-width:1.5}.rc-gdhole{fill:#F4F2EC;fill-opacity:.55;stroke:#4A6D7C;stroke-width:1}
.rc-gdt{stroke:#2B3A40;stroke-width:.8}.rc-gdtb{stroke-width:1.3}.rc-gdn{fill:#1F2A2E;font:700 9px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}.rc-gdn2{fill:#4A6D7C;font:600 7.5px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}
.rc-gdmm{stroke:#2B3A40;stroke-width:.8}.rc-gdcm{fill:#2B3A40;font:600 8px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}.rc-gd0{stroke:#ED6A5E;stroke-width:1.5}.rc-gd0c{fill:none;stroke:#ED6A5E;stroke-width:1.5}
.rc-gdbar{display:flex;align-items:center;gap:6px;align-self:stretch;margin-top:8px}.rc-gdin{display:flex;align-items:center;gap:6px;white-space:nowrap;font:800 18px var(--f-display,system-ui,sans-serif)}.rc-gdin input{width:80px!important;flex:none;padding:6px 8px;font:inherit;text-align:right;background:#1F2125;border:1px solid #44474D;color:#fff}.rc-gdin input:focus{border-color:#62929E;outline:none}.rc-gdin input.rc-bad{border-color:#ED6A5E}
.rc-wkbox .rc-mcxe{align-self:stretch}.rc-wkbox .rc-btns{justify-content:center}
@media (max-width:720px){.rc-twrow{grid-template-columns:1fr}}
/* v0.24: Wohnung einrichten */
.rc-wo{position:absolute;right:16px;top:86px;bottom:96px;width:340px;z-index:7;display:flex;pointer-events:none}
.rc-wobox{pointer-events:auto;background:#1B1C1F;border:1px solid #44474D;padding:14px 16px;display:flex;flex-direction:column;gap:8px;width:100%;max-height:100%;overflow:auto}
.rc-wobox h3{margin:0}.rc-wobox>small{color:#A9ACB2;font-weight:700;margin-top:-6px}.rc-wobox h4{margin:6px 0 0;font-size:14px}
.rc-wolvl{display:flex;align-items:center;gap:8px}.rc-wolvl span{color:#A9ACB2;font-size:13px;font-weight:700}.rc-wolvl b{flex:1;text-align:center}.rc-root .rc-wolvl button,.rc-wolvl button{width:34px;padding:4px 0!important}
.rc-wogrid{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;min-height:80px;padding:6px;background:rgba(74,109,124,.12);border:1px dashed #4A6D7C;align-content:start}
.rc-wogrid p{grid-column:1/-1;margin:4px;font-size:13px}.rc-wogrid.rc-wodrop{border-color:#ED6A5E;background:rgba(237,106,94,.12);cursor:pointer}
.rc-wodroph{grid-column:1/-1;text-align:center;font-weight:800;color:#ED6A5E;font-size:13px;padding:6px 0}
button.rc-slot2.rc-wot{width:auto;height:auto;min-height:72px;flex-direction:column;gap:2px;padding:6px 2px!important;background:rgba(74,109,124,.22);border-color:#4A6D7C;color:#ECEAE4}
.rc-wot svg{width:34px;height:34px}.rc-wot span{font-size:10px;line-height:1.15;font-weight:700;text-align:center;word-break:break-word}.rc-wot b{top:2px;bottom:auto}
.rc-wohold{background:#33403F;border-left:4px solid #ED6A5E;padding:8px 10px;display:flex;flex-direction:column;gap:6px}.rc-wohold>div:first-child{display:flex;align-items:center;gap:8px}.rc-wohold svg{width:32px;height:32px}
.rc-wohold .rc-btns{margin:0;gap:4px;flex-wrap:wrap}.rc-wohold .rc-btns button{padding:5px 8px!important;font-size:12px!important}
.rc-wohelp{font-size:12px;line-height:1.45;margin:0}.rc-wohud .rc-hotbar,.rc-wohud~.rc-hotbar{display:none}
.rc-nav button.rc-navwo{color:#E8C66A}
/* v0.26: Auto-Ersteller, Tank und Tempomat */
.rc-hud .rc-tank{top:14px}.rc-tank i b{transition:width .3s linear}
.rc-cruise{position:absolute;right:28px;bottom:196px;font-weight:800;font-size:14px;color:#7FC8D4;text-shadow:0 1px 4px rgba(0,0,0,.8);background:rgba(22,23,26,.6);padding:3px 8px}.rc-cruise:empty{display:none}
.rc-cons{position:absolute;left:20px;bottom:70px;color:#ECEAE4;font-weight:700;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.8);font-variant-numeric:tabular-nums}
.rc-celist{background:rgba(22,23,26,.95);border:1px solid #2E3035;padding:10px;overflow-y:auto;width:250px}.rc-celist h4{margin:0 0 4px;font-size:13px;color:#A9ACB2}.rc-celist p{font-size:12px;line-height:1.4;margin:6px 0 0}
.rc-cecars{display:flex;flex-direction:column;gap:4px}.rc-cecars button{display:flex;align-items:center;gap:8px;text-align:left;padding:7px 9px!important}.rc-cecars button[aria-pressed="true"]{background:#4A6D7C;border-color:#62929E;color:#fff}
.rc-cecars i{width:14px;height:14px;flex:none;border:1px solid rgba(255,255,255,.4)}.rc-cecars span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.rc-cecars em{font-style:normal;font-size:11px;color:#7FC8D4;flex:none}.rc-root .rc-cecars .rc-celoc{color:#FF5A4C}.rc-celeg{font-size:11px}
.rc-celist .rc-btns{flex-direction:row;flex-wrap:wrap;gap:4px;margin-top:8px}.rc-celist .rc-btns button{flex:1 1 45%;font-size:12px!important;padding:6px 6px!important}
.rc-cepanel{width:340px}.rc-cetabs{margin-left:10px}.rc-cetabs button{min-width:84px}.rc-ceauto em{color:#7FC8D4!important}
.rc-cbpanel h4{margin:12px 0 5px;font-size:12px;color:#A9ACB2;text-transform:none}.rc-cbpanel h4:first-child{margin-top:0}.rc-cbtools{display:grid;grid-template-columns:1fr 1fr;gap:4px}.rc-cbtools button{font-size:12px!important;padding:6px 6px!important;text-align:left}
.rc-cbtools kbd{float:right;font:600 10px var(--f-body,system-ui,sans-serif);color:#8A8E96;border:1px solid #44474D;padding:0 3px;margin-left:4px}.rc-cbmat{margin-top:6px}.rc-cbp{font-size:11.5px;line-height:1.4;margin:6px 0 0}.rc-cbwide{width:100%;margin-top:6px;font-size:12px!important}
.rc-lack{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 8px}.rc-lack button{width:30px;height:30px;padding:0!important;border:2px solid #44474D}.rc-lack button[aria-pressed=true]{border-color:#F2F0EA;outline:2px solid #ED6A5E}.rc-ahdat{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;margin:8px 0}.rc-ahdat div{display:flex;justify-content:space-between;font-size:13px}.rc-ahdat span{color:#A9ACB2}
.rc-sndet{margin:6px 0 2px}.rc-sndet>summary{cursor:pointer;font-size:12px;color:#C6C5B9;padding:3px 0}.rc-sndet .rc-seg{flex-wrap:wrap}.rc-sndet .rc-seg button{font-size:11px!important;padding:4px 5px!important}.rc-snosc .rc-seg{flex-wrap:wrap}
.rc-sncv{width:100%;height:130px;display:block;margin-top:8px;border:1px solid #33363B}.rc-sngrid{display:grid;grid-template-columns:1fr 1fr;gap:4px}.rc-sngrid button{font-size:12px!important;padding:6px!important;text-align:left}.rc-sngrid .rc-cbwide{grid-column:1/-1}.rc-snosc{border-left:4px solid;padding:6px 0 6px 8px;margin:8px 0;background:rgba(255,255,255,.025)}.rc-snosc .rc-seg button{font-size:11px!important;padding:4px 5px!important}.rc-snosc>button{margin-top:4px;font-size:12px}.rc-snplay .rc-btns{display:flex;gap:4px;flex-wrap:wrap}
.rc-cbinfo{font-size:12px;color:#C6C5B9;margin:12px 0 0;line-height:1.5}.rc-dangerl{color:#ED6A5E!important}.rc-cbbox{position:absolute;border:1px dashed #FFA03A;background:rgba(255,160,58,.08);pointer-events:none!important;z-index:5}.rc-cegr{border-top:1px solid #2E3035;padding:6px 0}.rc-cegr summary{cursor:pointer;font-weight:800;font-size:13px;padding:4px 0;color:#ECEAE4;list-style:none}.rc-cegr summary::before{content:"▸ ";color:#ED6A5E}.rc-cegr[open] summary::before{content:"▾ "}
.rc-cegr .rc-row input[type=text]{width:100%;margin-top:4px}.rc-cecol input{width:100%;height:30px;margin-top:4px;padding:0;border:1px solid #44474D;background:none}
.rc-cechk{display:flex!important;align-items:center;gap:8px}.rc-cechk span{display:inline!important}.rc-cegr .rc-seg{margin-top:4px}
.rc-cestats{background:#20262A;border-left:4px solid #ED6A5E;padding:8px 10px;margin-bottom:8px}.rc-cestats h4{margin:0 0 6px!important;color:#fff!important}
.rc-cestats div{display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:2px 0;border-bottom:1px solid #2E3035}.rc-cestats div span{color:#A9ACB2}.rc-cestats div b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}
.rc-cestats p{margin:6px 0 0!important}
/* ===== Raycrr v0.18: neues Spieler-UI (Menü, Strecken, Auto-Wahl, Rennanzeige, Pause, Ergebnis, Charakter) =====
   Palette (Noah): Navy #102732 = Hauptfarbe (Flächen), Petrol #29647F = zweite Farbe (Hauptknöpfe, Auswahl, Balken),
   Eisblau #CDE4EF und Terrakotta #C38D74 nur als Akzente (Logo, Bestzeit, roter Bereich, Warnung). Der Editor bleibt wie er ist. */
.rc-root{--rc-navy:#102732;--rc-teal:#29647F;--rc-teal2:#337895;--rc-ice:#CDE4EF;--rc-terra:#C38D74;--rc-panel:rgba(16,39,50,.80);--rc-panel2:rgba(16,39,50,.92);--rc-line:rgba(205,228,239,.14);--rc-line2:rgba(205,228,239,.32);--rc-text:#EEF5F8;--rc-dim:rgba(205,228,239,.64);--rc-rad:10px}
.rc-root :is(.rc-menu,.rc-pause,.rc-dlg,.rc-char) button{border-radius:8px!important;background:rgba(205,228,239,.06);border:1px solid var(--rc-line);color:var(--rc-text);font-weight:600;transition:background .15s,border-color .15s,transform .15s}
.rc-root :is(.rc-menu,.rc-pause,.rc-dlg,.rc-char) button:hover:not(:disabled){border-color:var(--rc-line2);background:rgba(205,228,239,.11)}
.rc-root :is(.rc-menu,.rc-pause,.rc-dlg,.rc-char) button[aria-pressed=true]{background:var(--rc-teal);border-color:var(--rc-teal);color:#fff}
.rc-root :is(.rc-menu,.rc-pause,.rc-dlg,.rc-char) .rc-pri{background:var(--rc-teal);border-color:var(--rc-teal);color:#fff}
.rc-root :is(.rc-menu,.rc-pause,.rc-dlg,.rc-char) .rc-pri:hover:not(:disabled){background:var(--rc-teal2);border-color:var(--rc-teal2)}
.rc-root :is(.rc-menu,.rc-pause,.rc-char) input[type=range]{accent-color:var(--rc-teal)}
.rc-root :is(.rc-menu,.rc-char,.rc-dlg) :is(input[type=text],input[type=password],select){border-radius:8px!important;background:rgba(16,39,50,.9);border:1px solid var(--rc-line);color:var(--rc-text)}
/* Hauptmenü */
.rc-menu{align-items:safe center;overflow-y:auto;background:linear-gradient(90deg,rgba(16,39,50,.82),rgba(16,39,50,.42) 34%,rgba(16,39,50,0) 58%)}
.rc-menu .rc-mbox h1{letter-spacing:.04em;color:#fff}.rc-menu .rc-mbox h1 span{color:var(--rc-terra)}
.rc-menu .rc-msub{color:var(--rc-dim)}
.rc-menu .rc-macc{border-radius:var(--rc-rad)!important;background:var(--rc-panel);border:1px solid var(--rc-line);backdrop-filter:blur(8px)}.rc-menu .rc-macc span{color:var(--rc-dim)}
.rc-root .rc-menu .rc-mb{border-radius:var(--rc-rad)!important;background:var(--rc-panel);backdrop-filter:blur(8px);padding:14px 18px!important}
.rc-root .rc-menu .rc-mb:hover:not(:disabled){transform:translateX(3px)}
.rc-root .rc-menu .rc-mb.rc-pri{background:var(--rc-teal)}
.rc-root .rc-menu .rc-mb:disabled{opacity:.5}.rc-menu .rc-mb small{color:var(--rc-dim);opacity:1}
.rc-menu .rc-set{border-radius:var(--rc-rad)!important;background:var(--rc-panel2);border:1px solid var(--rc-line);padding:10px 14px;backdrop-filter:blur(8px)}
.rc-menu .rc-set label{color:var(--rc-dim)}.rc-menu .rc-set label b{color:var(--rc-text)}
.rc-root .rc-menu .rc-seg{border:1px solid var(--rc-line);border-radius:8px!important;overflow:hidden;gap:0}
.rc-root .rc-menu .rc-seg button{border-radius:0!important;border:0;background:transparent;padding:7px 8px}.rc-root .rc-menu .rc-seg button+button{border-left:1px solid var(--rc-line)}
.rc-menu .rc-shint2,.rc-menu .rc-dim{color:var(--rc-dim)}
.rc-menu .rc-mlink{color:var(--rc-dim)}.rc-menu .rc-mlink:hover{color:var(--rc-ice)}
.rc-menu .rc-mfoot{color:rgba(205,228,239,.45)}.rc-menu:has(.rc-set[open]) .rc-mfoot{display:none}
.rc-root .rc-menu .rc-reset{border-radius:8px!important;color:rgba(205,228,239,.55)!important}.rc-root .rc-menu .rc-reset:hover{border-color:var(--rc-terra)!important;color:var(--rc-terra)!important}
.rc-menu .rc-devbox{border-radius:var(--rc-rad)!important;background:var(--rc-panel2);border-color:var(--rc-line)}
/* Rennstrecken */
.rc-menu .rc-trwrap{border-radius:14px!important;background:var(--rc-panel2);border:1px solid var(--rc-line);backdrop-filter:blur(10px);padding:20px 22px}
.rc-menu .rc-trhead h2{color:#fff}
.rc-menu .rc-trk{border-top:1px solid var(--rc-line)}.rc-menu .rc-trk small{color:var(--rc-dim)}.rc-menu .rc-trk span{color:var(--rc-dim)}
.rc-menu .rc-trlaps{color:var(--rc-ice)}.rc-root .rc-menu .rc-trlaps select{border-radius:6px!important;background:rgba(205,228,239,.08);border:1px solid var(--rc-line);color:#fff;padding:3px 6px}
.rc-menu .rc-trk span i{color:var(--rc-ice)}
/* Auto-Wahl */
.rc-menu .rc-pkhead,.rc-menu .rc-pkl,.rc-menu .rc-pkr{border-radius:14px!important;background:var(--rc-panel2);border:1px solid var(--rc-line);backdrop-filter:blur(10px)}
.rc-menu .rc-pkhead small{color:var(--rc-dim)}.rc-menu .rc-pkl h4{color:var(--rc-dim)}
.rc-menu .rc-pkr h4{color:var(--rc-dim)}.rc-menu .rc-pkstats>div{color:var(--rc-dim)}
.rc-menu .rc-pkbar{background:rgba(205,228,239,.12);border-radius:3px!important;overflow:hidden}.rc-menu .rc-pkbar b{background:var(--rc-teal2)}
.rc-root .rc-menu .rc-pkcars button[aria-pressed=true]{background:var(--rc-teal);border-color:var(--rc-teal)}
.rc-menu .rc-pkcars i{border-radius:4px!important}
.rc-root .rc-menu .rc-lack button{border-radius:8px!important;border:2px solid var(--rc-line);width:30px;height:30px}.rc-root .rc-menu .rc-lack button[aria-pressed=true]{border-color:#fff;outline:2px solid var(--rc-teal);outline-offset:1px}
.rc-root .rc-menu .rc-pkgo{border-radius:12px!important;box-shadow:0 8px 26px rgba(16,39,50,.45)}
.rc-menu .rc-pkdrag{color:rgba(205,228,239,.7);text-shadow:0 1px 4px rgba(0,0,0,.6)}
.rc-root .rc-menu .rc-pkloc{color:#F0705F!important}
/* Dialog, Meldungen, Laden */
.rc-dlg{background:rgba(16,39,50,.62);backdrop-filter:blur(4px)}
.rc-dlg>div{border-radius:14px!important;background:var(--rc-panel2);border:1px solid var(--rc-line)}.rc-dlg p{color:var(--rc-dim)}
.rc-root .rc-dlg .rc-danger{background:var(--rc-terra);border-color:var(--rc-terra);color:#fff}
.rc-toast{border-radius:var(--rc-rad)!important;background:var(--rc-panel2);border:1px solid var(--rc-line);border-left:3px solid var(--rc-teal);color:var(--rc-text);backdrop-filter:blur(8px)}
.rc-loadmap{background:var(--rc-navy);color:var(--rc-ice)}.rc-loadmap b{font-weight:600;letter-spacing:.02em}
.rc-loadmap.rc-loadsoft{background:rgba(16,39,50,.72);backdrop-filter:blur(6px)}
/* Charakter */
.rc-char{background:linear-gradient(90deg,rgba(16,39,50,.85),rgba(16,39,50,.5) 40%,rgba(16,39,50,0) 62%)}.rc-char .rc-cbox2 p{color:var(--rc-dim)}
/* Pause und Ergebnis */
.rc-pause{background:rgba(16,39,50,.55);backdrop-filter:blur(6px);gap:10px}
.rc-pause h2{color:#fff;letter-spacing:.02em}
.rc-root .rc-pause button{width:280px;border-radius:10px!important;background:var(--rc-panel2);padding:12px!important}
.rc-root .rc-pause button.rc-pri,.rc-root .rc-pause button[data-d=go]{background:var(--rc-teal);border-color:var(--rc-teal)}
.rc-pause .rc-pfov{width:280px;background:var(--rc-panel2);border:1px solid var(--rc-line);border-radius:10px!important;padding:10px 12px}.rc-pause .rc-pfov label{color:var(--rc-dim)}.rc-pause .rc-pfov b{color:#fff}
.rc-result p{color:var(--rc-dim)}.rc-result .rc-resbig b{color:#fff}.rc-result .rc-resgood{color:var(--rc-ice)!important}.rc-result .rc-resbad{color:var(--rc-terra)}
.rc-result .rc-reslaps{color:var(--rc-dim)}
/* Rennanzeige */
.rc-hud .rc-tacho{position:absolute;right:22px;bottom:62px;width:260px;height:260px}
.rc-hud .rc-tsvg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.rc-tbg{fill:rgba(16,39,50,.78);stroke:var(--rc-line);stroke-width:1.5}
.rc-tarc{fill:none;stroke:rgba(205,228,239,.22);stroke-width:3}.rc-tred{fill:none;stroke:var(--rc-terra);stroke-width:7;stroke-linecap:butt}
.rc-tbig{stroke:var(--rc-ice);stroke-width:2.6}.rc-tsml{stroke:rgba(205,228,239,.45);stroke-width:1.4}.rc-thot{stroke:var(--rc-terra)}
.rc-tnum{fill:var(--rc-ice);font:700 15px var(--f-body,system-ui,sans-serif);text-anchor:middle}.rc-tnum.rc-thot{fill:var(--rc-terra)}
.rc-tunit{fill:rgba(205,228,239,.5);font:600 9.5px var(--f-body,system-ui,sans-serif);text-anchor:middle;letter-spacing:.04em}
.rc-tneedle{fill:var(--rc-terra);filter:drop-shadow(0 0 3px rgba(195,141,116,.55))}.rc-tcap{fill:var(--rc-navy);stroke:var(--rc-terra);stroke-width:3}
.rc-hud .rc-tspd{position:absolute;left:0;right:0;top:142px;text-align:center;line-height:1}
.rc-hud .rc-tspd b{display:block;font:800 56px/1 var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.rc-hud .rc-tspd span{display:block;margin-top:2px;color:var(--rc-dim);font-weight:700;font-size:12px;letter-spacing:.08em}
.rc-hud .rc-tgear{position:absolute;left:50%;top:220px;transform:translateX(-50%);min-width:34px;padding:3px 8px;text-align:center;border-radius:8px!important;background:var(--rc-teal);color:#fff;font:800 20px/1.1 var(--f-display,system-ui,sans-serif);transition:background .1s}
.rc-hud .rc-tgear.rc-shift{background:var(--rc-terra)}
.rc-hud .rc-tank{z-index:auto;border-radius:var(--rc-rad)!important;background:var(--rc-panel);border:1px solid var(--rc-line);border-left:1px solid var(--rc-line);backdrop-filter:blur(6px);grid-template-columns:auto 150px auto}
.rc-hud .rc-tank span{color:var(--rc-dim);font-weight:700;letter-spacing:.06em}.rc-hud .rc-tank em{color:var(--rc-text)}
.rc-hud .rc-tank i{height:8px;border-radius:4px!important;background:rgba(205,228,239,.12);border:0}.rc-hud .rc-tank i b{background:var(--rc-teal2);border-radius:4px!important}
.rc-hud .rc-tank.rc-low{border-color:var(--rc-terra)}.rc-hud .rc-tank.rc-low i b{background:var(--rc-terra)}.rc-hud .rc-tank.rc-low em{color:var(--rc-terra)}
.rc-hud .rc-timer{border-radius:var(--rc-rad)!important;background:var(--rc-panel);border:1px solid var(--rc-line);backdrop-filter:blur(6px);padding:9px 14px;color:var(--rc-dim);text-shadow:none;font-size:14px}.rc-hud .rc-timer b{color:#fff;font-size:17px}.rc-hud .rc-timer small{color:var(--rc-ice)}
.rc-hud .rc-cpd{border-radius:999px!important;background:var(--rc-panel);border:1px solid var(--rc-line);color:var(--rc-text);padding:5px 14px;backdrop-filter:blur(6px)}
.rc-hud .rc-delta{color:#fff}.rc-hud .rc-delta.rc-good{color:var(--rc-ice)}.rc-hud .rc-delta.rc-bad{color:var(--rc-terra)}
.rc-hud .rc-cruise{right:22px;bottom:334px;border-radius:8px!important;background:var(--rc-panel);border:1px solid var(--rc-line);color:var(--rc-ice);text-shadow:none;padding:5px 10px}
.rc-hud .rc-cons{color:var(--rc-dim);text-shadow:0 1px 3px rgba(0,0,0,.6)}
.rc-hud .rc-info{color:rgba(205,228,239,.55);font-size:12px;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.rc-hud .rc-help{color:rgba(205,228,239,.6);padding-right:300px}
.rc-hud .rc-aim.rc-aimtxt{border-radius:8px!important;background:var(--rc-panel)}
.rc-wind{border-radius:var(--rc-rad)!important;background:rgba(16,39,50,.6)!important}
/* Raycrr v0.19: Replay-Editor (im Stil des Spieler-UI) */
.rc-rp{position:absolute;inset:0;pointer-events:none!important}.rc-rp>*{pointer-events:auto}
.rc-rp.rc-rphide>*{display:none!important}
.rc-root .rc-rp button{border-radius:8px!important;background:rgba(205,228,239,.06);border:1px solid var(--rc-line);color:var(--rc-text);font-weight:600;padding:7px 11px}
.rc-root .rc-rp button:hover{border-color:var(--rc-line2);background:rgba(205,228,239,.11)}
.rc-root .rc-rp button[aria-pressed=true],.rc-root .rc-rp .rc-pri{background:var(--rc-teal);border-color:var(--rc-teal);color:#fff}
.rc-rp input[type=range]{accent-color:var(--rc-teal);width:100%;margin:2px 0 0}
.rc-rptop{position:absolute;left:16px;top:14px;right:372px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--rc-panel2);border:1px solid var(--rc-line);border-radius:12px!important;padding:8px 10px 8px 14px;backdrop-filter:blur(8px)}
.rc-rptop b{font-size:16px;color:#fff}.rc-rptop span{color:var(--rc-dim);font-weight:600;font-size:13px}.rc-rptop .rc-sp{flex:1}
.rc-rppanel{position:absolute;right:16px;top:14px;bottom:96px;width:344px;display:flex;flex-direction:column;background:var(--rc-panel2);border:1px solid var(--rc-line);border-radius:14px!important;backdrop-filter:blur(10px);overflow:hidden}
.rc-rptabs{display:flex;gap:6px;padding:10px 12px 0}.rc-rptabs button{flex:1;font-size:14px!important}
.rc-rpbody{flex:1;overflow-y:auto;padding:4px 14px 12px;scrollbar-width:thin}
.rc-rpbody h4{margin:16px 0 4px;color:var(--rc-ice);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.rc-rprow{display:block;margin:8px 0 0}.rc-rprow span{display:flex;justify-content:space-between;font-size:12px;font-weight:600;color:var(--rc-dim)}.rc-rprow em{color:#fff;font-variant-numeric:tabular-nums}
.rc-rpdim{color:var(--rc-dim);font-size:12px;line-height:1.45;margin:8px 0 0}
.rc-rpchk{display:flex;align-items:flex-start;gap:8px;margin:10px 0 0;font-size:12px;font-weight:600;color:var(--rc-text);cursor:pointer;line-height:1.35}.rc-rpchk input{accent-color:var(--rc-teal);margin-top:1px}
.rc-rpfoot{border-top:1px solid var(--rc-line);padding:4px 12px 12px}.rc-rpbtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.rc-rpbtns button{flex:1 1 auto}
.rc-rpseg{display:flex;gap:4px}.rc-rpseg2 button{flex:1}
.rc-rphsl{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-top:6px}.rc-root .rc-rphsl button{padding:4px!important;height:30px}.rc-rphsl i{display:block;width:100%;height:100%;border-radius:4px!important;background:var(--c)}
.rc-root .rc-rphsl button[aria-pressed=true]{background:rgba(205,228,239,.2);border-color:#fff}
.rc-rpcols{display:flex;gap:8px;margin-top:8px}.rc-rpcols label{flex:1;display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:var(--rc-dim)}.rc-rpcols input{width:100%;height:30px;border:1px solid var(--rc-line);border-radius:6px!important;background:none;padding:0}
.rc-rpbar{position:absolute;left:16px;right:16px;bottom:30px;display:flex;align-items:center;gap:10px;background:var(--rc-panel2);border:1px solid var(--rc-line);border-radius:12px!important;padding:8px 12px;backdrop-filter:blur(8px)}
.rc-rpbar #rc-rpscrub{margin:0}.rc-rpbar #rc-rptime{color:#fff;font-weight:700;font-variant-numeric:tabular-nums;min-width:112px;font-size:13px}
.rc-root .rc-rpbar .rc-rpplay{width:42px;font-size:15px!important;background:var(--rc-teal);border-color:var(--rc-teal);color:#fff}
.rc-rphint{position:absolute;left:16px;bottom:6px;margin:0;color:rgba(205,228,239,.6);font-size:11px;pointer-events:none!important}
@media (max-width:1100px){.rc-rppanel{width:300px}.rc-rptop{right:328px}.rc-rpbar{flex-wrap:wrap}}
/* Raycrr v0.20: Replay I/O-Bereich und MP4-Export */
.rc-rpscrubw{position:relative;flex:1;min-width:120px;display:flex;align-items:center}.rc-rpscrubw #rc-rpscrub{flex:1;position:relative;z-index:1}
#rc-rpsel{position:absolute;top:50%;height:14px;margin-top:-7px;background:rgba(195,141,116,.35);border-left:2px solid var(--rc-terra);border-right:2px solid var(--rc-terra);border-radius:3px!important;pointer-events:none}#rc-rpsel[hidden]{display:none}
.rc-rpio{color:var(--rc-dim);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.rc-rpdlg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(16,39,50,.55);backdrop-filter:blur(4px);z-index:20}
.rc-rpdlg>div{width:min(440px,92vw);background:var(--rc-panel2);border:1px solid var(--rc-line);border-radius:14px!important;padding:18px 20px}.rc-rpdlg h3{margin:0 0 6px;color:#fff}.rc-rpdlg h4{margin:12px 0 6px;color:var(--rc-ice);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.rc-rpdlg .rc-rpseg button{flex:1}.rc-rpprog{display:flex;align-items:center;gap:10px;margin-top:12px}.rc-rpprog[hidden]{display:none}.rc-rpprog i{flex:1;height:8px;border-radius:4px!important;background:rgba(205,228,239,.12);overflow:hidden}.rc-rpprog b{display:block;height:100%;width:0;background:var(--rc-teal2)}.rc-rpprog span{color:#fff;font-weight:700;min-width:44px;text-align:right}
.rc-rpbar{flex-wrap:wrap;row-gap:8px}.rc-rpscrubw{flex:1 1 calc(100% - 178px)}.rc-root .rc-rpbar button{white-space:nowrap}.rc-rppanel{bottom:142px}
/* Raycrr v0.21: Üben, Countdown, Grafik-Voreinstellung */
.rc-trbtns{display:flex;gap:6px;flex:none}.rc-root .rc-menu .rc-trbtns button{padding:9px 14px!important}
.rc-hud .rc-uebung{position:absolute;left:50%;top:14px;transform:translateX(-50%);border-radius:999px!important;background:var(--rc-panel);border:1px solid var(--rc-line);color:var(--rc-ice);font-weight:700;font-size:13px;padding:5px 14px;backdrop-filter:blur(6px)}
.rc-hud .rc-uecd{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:800 96px/1 var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 4px 24px rgba(16,39,50,.8);opacity:0;transition:opacity .12s}.rc-hud .rc-uecd.rc-on{opacity:1}
.rc-gpdlg>div{width:min(560px,94vw)}.rc-gpopts{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.rc-root .rc-gpdlg .rc-gpopts button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px 14px!important}.rc-gpopts b{font-size:16px}.rc-gpopts small{font-weight:500;opacity:.8}
`;

let A = null;
export function mount(host, lang, stamp) {
  if (A) unmount();
  PR.lang = lang === "en" ? "en" : "de"; PR.stamp = stamp || "";
  if (!document.getElementById("rc-css")) { const s = document.createElement("style"); s.id = "rc-css"; s.textContent = CSS; document.head.appendChild(s); }
  host.innerHTML = "";
  const root = el("div", "rc-root"); host.appendChild(root);
  const engine = new Engine(root), ui = el("div", "rc-ui"); root.appendChild(ui);
  // seit v0.21: alle Einstellungen einmal zurück auf Standard (Version SET_V); die Grafik-Voreinstellung (preset) wird danach im Hauptmenü gefragt
  const SET_V = 21; let gesp = store.get(KEYS.settings, {}); if (!gesp || gesp.v !== SET_V) { gesp = { v: SET_V }; store.set(KEYS.settings, gesp); }
  const settings = Object.assign({ shadows: "low", scale: 1, drive: "rwd", grass: 100, steerSmooth: 10, steerDamp: 30, manual: false, fov: 53.5, look: 100, shadowDist: "near", dof: true, fov191: true }, gesp);
  if (!settings.fov191) { if (settings.fov === 55) settings.fov = 53.5; settings.fov191 = true; store.set(KEYS.settings, settings); }   // v0.19.1: neue Standard-Kamera (Noah) mit 53,5° – wer nie etwas verstellt hatte, bekommt sie   // steerSmooth: Lenkglättung in % (seit Raycrr v0.13)
  if (settings.shadows === true) settings.shadows = "low"; else if (settings.shadows !== false && !["low", "mid", "high"].includes(settings.shadows)) settings.shadows = "low";   // seit v0.17.2: Stufen statt An/Aus (An = Niedrig)
  engine.quality({ shadows: settings.shadows, scale: settings.scale, shadowDist: settings.shadowDist || "near" });
  const world = new World(engine);
  // gespeicherte Szene, wenn sie zur aktuellen Standardkarte gehört; sonst Standardkarte laden (seit v0.20 aus raycrr/maps/hub.txt)
  // seit v0.18: Mit Charakter startet das Spiel im Hauptmenü mit Noahs Menü-Szene – die eigene Map wird erst geladen, wenn man sie braucht (Editor, Charakter …)
  const cur = savedIsCurrent(), lazy = !!(cur && charakter()), ok = cur && (lazy || world.fromJSON(cur));
  const app = A = { engine: engine, world: world, ui: ui, root: root, input: new Input(), settings: settings, lang: PR.lang, mode: null, modeName: "", raf: 0, last: performance.now() };
  world.veg.setDist(settings.grass);   // Gras-Sichtweite (seit v0.19)
  app.go = (name, opts) => {
    if (app.mode) app.mode.dispose();
    // Rennstrecke geladen (seit Raycrr v0.12): wer die Fahrt verlässt, bekommt wieder die eigene Map (Hub/Editor)
    // seit v0.18 auch Szenen (Hauptmenü, Auto-Wahl): das Menü behält seine Szene, alles andere bekommt die eigene Map
    if (app.trackOn && name !== "menu" && name !== "replay" && !(name === "drive" && opts && opts.track && opts.track.id !== "editor")) { app.trackOn = null; app.szeneAn = null; if (!loadSaved(world)) world.standard(); }
    app.modeName = name; ui.setAttribute("data-mode", name);
    app.mode = name === "editor" ? new Editor(app) : name === "drive" ? new Drive(app, opts) : name === "play" ? new Play(app, opts) : name === "house" ? new HouseEditor(app) : name === "char" ? new CharEditor(app, opts) : name === "cars" ? new CarEditor(app) : name === "replay" ? new ReplayEditor(app, opts) : new Menu(app, opts);
  };
  // Szenen (seit v0.18): Noahs Maps fürs Hauptmenü und die Auto-Wahl (raycrr/szenen/), einmal geladen und im Speicher gehalten.
  // Platzhalter und Kamera darin sind im Spiel unsichtbar; das Menü nimmt Blick, Brennweite, Blende und Fokus aus der Szenen-Kamera.
  const SZENEN = { menu: "hauptmenue.txt", autowahl: "autowahl.txt" }, SZ_TXT = {};
  app.szene = (name) => {
    if (app.szeneAn === name) return Promise.resolve(true);
    const f = SZENEN[name]; if (!f) return Promise.resolve(false);
    const wait = el("div", "rc-loadmap rc-loadsoft", "<b>" + (PR.lang === "en" ? "Loading…" : "Wird geladen …") + "</b>"); ui.appendChild(wait);
    const get = SZ_TXT[name] ? Promise.resolve(SZ_TXT[name]) : fetch("raycrr/szenen/" + f + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((x) => (SZ_TXT[name] = x));
    return get.then((x) => new Promise((res) => setTimeout(() => res(x), 20))).then((x) => {
      if (A !== app) return false; const good = loadText(world, x);
      if (good) { app.szeneAn = name; app.trackOn = { id: "szene:" + name }; world.objs.zeigeHelfer(false, true); }
      return good;
    }).catch(() => false).then((good) => { wait.remove(); return good; });
  };
  if (lazy) app.trackOn = { id: "leer" };   // eigene Map noch nicht geladen
  // Rennstrecke laden und losfahren (Eintrag aus STRECKEN oder { id: "editor" } = eigene Map)
  app.raceTrack = (tr, extra) => {   /* extra (seit v0.17): { carDef, laps } aus der Auto-Wahl */
    const o = Object.assign({ race: true, track: tr, fromTracks: true }, extra || {});
    if (tr.id === "editor") { app.go("drive", o); return Promise.resolve(true); }
    if (app.mode) { app.mode.dispose(); app.mode = null; }
    const wait = el("div", "rc-loadmap", "<b>" + (PR.lang === "en" ? "Loading track…" : "Strecke wird geladen …") + "</b>"); ui.appendChild(wait);
    return new Promise((res) => setTimeout(res, 30)).then(() => {
      if (tr.gen === "standard") { world.standard(); return true; }
      if (tr.map) return fetchTrack(world, tr.map, stamp);
      return fetch("raycrr/strecken/" + tr.file + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((x) => loadText(world, x));
    }).catch(() => false).then((ok) => {
      wait.remove(); if (A !== app) return false;
      if (ok && tr.auto) world.race = autoRace(world, tr.auto);
      app.trackOn = tr; app.szeneAn = null;
      if (!ok) { app.toast(PR.lang === "en" ? "Could not load the track." : "Strecke konnte nicht geladen werden."); app.go("menu", { tracks: true }); return false; }
      app.go("drive", o); return true;
    });
  };
  app.toast = (msg, ms) => { const tEl = el("div", "rc-toast", ""); tEl.textContent = msg; ui.appendChild(tEl); setTimeout(() => tEl.remove(), ms || 2600); };
  // Speichern fehlgeschlagen (seit v0.13.1): deutlich warnen statt still zu verlieren
  const onFull = () => { const u = storeUsage(3); app.toast((PR.lang === "de" ? "Speichern fehlgeschlagen: Browser-Speicher voll (" + kb(u.sum) + "). Größte Einträge: " : "Saving failed: browser storage full (" + kb(u.sum) + "). Largest entries: ") + u.top.map((q) => q[0] + " " + kb(q[1])).join(", "), 7000); };
  window.addEventListener("rc-storefull", onFull); app.onFull = onFull;
  app.onKey = (e) => { if (app.mode && app.mode.key && app.mode.key(e)) e.preventDefault(); else if (app.modeName === "drive" && /^(Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code)) e.preventDefault(); };
  app.onResize = () => engine.resize();
  window.addEventListener("keydown", app.onKey); window.addEventListener("resize", app.onResize);
  const loop = (now) => {
    app.raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - app.last) / 1000); app.last = now;
    world.update(dt); if (app.mode) app.mode.update(dt); app.wind.update(); engine.render();
  };
  app.wind = new WindIcon(app);
  const start = () => { world.veg.setDist(settings.grass); app.go(charakter() ? "menu" : "char", { first: true }); };   // erster Start: Charakter-Editor
  if (ok) { start(); app.ready = Promise.resolve(); }
  else {
    const wait = el("div", "rc-loadmap", "<b>" + (PR.lang === "en" ? "Loading map…" : "Karte wird geladen …") + "</b>"); ui.appendChild(wait);
    app.ready = loadStandard(world, stamp).then((good) => { if (A !== app) return; if (!good) world.standard(); autosave(world, true); wait.remove(); start(); });
  }
  app.raf = requestAnimationFrame(loop);
  window.RCDBG = app;
}
export function unmount() {
  if (!A) return;
  cancelAnimationFrame(A.raf); if (A.onFull) window.removeEventListener("rc-storefull", A.onFull); window.removeEventListener("keydown", A.onKey); window.removeEventListener("resize", A.onResize);
  if (A.modeName === "editor") autosave(A.world, true);
  if (A.mode) A.mode.dispose(); A.wind.dispose(); A.input.dispose(); A.engine.dispose(); A.root.remove(); A = null; window.RCDBG = null;
}
