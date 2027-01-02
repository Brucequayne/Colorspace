// ===== main.js · Hülle des Euro Flight Simulators: Start, Zustände (Menü, Testflug, Flugzeug-Ersteller, Map-Editor), Schleife, Gestaltung (seit v0.1) =====
// Grundgerüst aus Raycrr v0.21.2 (Engine, Welt, Map-Editor, Auto-Ersteller → Flugzeug-Ersteller). Hub, Spielfigur, Rennen und Autos sind nicht dabei.
import { laden, ladenAbbrechen, LADE_CSS } from "ef/ladebild.js"; import { flugzeugBild } from "ef/flugbild.js"; import { gewaehlterStart } from "ef/startwahl.js"; import { aktuellesFlugzeug } from "ef/flugzeug.js";   /* v0.46 */
import { thema } from "ef/thema.js";   /* Farben und Formen (v0.37) */
import { PR, KEYS, store, el, storeUsage, kb, t } from "ef/core.js";
import { Engine } from "ef/engine.js"; import { StyleSystem } from "ef/style.js"; import { grafikAnwenden } from "ef/grafik.js"; import { GrafikModus, GF_CSS } from "ef/grafikui.js"; import { GQ } from "ef/grafikwerte.js";
import { World } from "ef/world.js";
import { Input } from "ef/input.js";
import { Leistung } from "ef/leistung.js";   /* Leistungsanzeige (v0.40) */
import { Menu } from "ef/menu.js";
import { Editor } from "ef/editor.js";
import { PlaneEditor } from "ef/planeeditor.js";
import { Flight } from "ef/flight.js";
import { SP_CSS } from "ef/spielstand.js";
import { MAUS_CSS } from "ef/maus.js"; import { HANDY_CSS } from "ef/handy.js"; import { INNEN_CSS } from "ef/innenraum.js"; import { SV_CSS } from "ef/service.js"; import { PL_CSS } from "ef/pistenlinie.js"; import { GR_CSS } from "ef/gross.js"; import { LIV_CSS } from "ef/liveryui.js"; import { CK_CSS } from "ef/cockpiteditor.js";
import { ZU_CSS } from "ef/zuschauen.js"; import { WolkenModus, WK_CSS } from "ef/wolkenui.js";   /* Wolken-Editor (v0.70) */
import { MP, MP_CSS } from "ef/multiplayer.js";   /* Zusammen spielen (v0.52) */
import { Gruendung } from "ef/gruenden.js";   /* Neue Karriere (v0.43) */
import { LAP_CSS } from "ef/laptop.js"; import { PF_CSS } from "ef/prefabs.js"; import { TASTEN_CSS } from "ef/tasten.js";
import { autosave, savedIsCurrent, loadStandard, istGespeichert, nachlesen, status } from "ef/sceneio.js";

const CSS = `const CSS = \`
/* Raycrr v0.17.1: Kamera-Vorschau im Map-Editor */
.ef-ed>.ef-camlab{position:absolute;left:50%;top:58px;transform:translateX(-50%);background:rgba(22,23,26,.85);color:#F2F0EA;font-weight:700;font-size:13px;padding:6px 12px;pointer-events:none;white-space:nowrap}
.ef-ed>.ef-camframe{position:absolute;border:1px solid rgba(255,211,74,.75);box-shadow:0 0 0 9999px rgba(0,0,0,.28);pointer-events:none}
.ef-camviewing .ef-tools,.ef-camviewing .ef-status{opacity:.25}
/* Raycrr v0.17: Runden-Wahl, Auto-Wahl mit Vorschau und Fahrzeugwerten, lokale Autos rot */
.ef-trwrap[hidden]{display:none!important}
.ef-trlaps{display:inline-flex;align-items:center;gap:6px;margin-right:12px;color:#ED6A5E}.ef-trlaps select{padding:2px 4px;background:#26292E;color:#fff;border:1px solid #44474D;font:inherit;font-weight:700}
.ef-menu.ef-picking{background:none}.ef-menu.ef-picking>.ef-reset,.ef-menu.ef-picking>.ef-devbox,.ef-menu.ef-picking>.ef-mfoot{display:none}
.ef-pick{position:absolute;inset:0;pointer-events:none}.ef-pick>*{pointer-events:auto}
.ef-pkhead{position:absolute;left:4vw;top:22px;display:flex;align-items:center;gap:16px;background:rgba(22,23,26,.9);padding:10px 16px 10px 12px}.ef-pkhead h2{margin:0;font-size:28px;color:#fff}.ef-pkhead small{color:#C6C5B9;font-weight:700;font-size:14px}
.ef-pkl{position:absolute;left:4vw;top:112px;width:250px;max-height:calc(100vh - 200px);overflow-y:auto;background:rgba(22,23,26,.9);border-left:4px solid #ED6A5E;padding:12px}
.ef-pkl h4{margin:12px 0 6px;color:#ED6A5E;font-size:13px}
.ef-pkcars{display:flex;flex-direction:column;gap:4px}.ef-pkcars button{display:flex;align-items:center;gap:8px;text-align:left;padding:9px 10px!important;font-size:15px!important}.ef-pkcars button[aria-pressed="true"]{background:#4A6D7C;border-color:#62929E;color:#fff}
.ef-pkcars i{width:14px;height:14px;flex:none;border:1px solid rgba(255,255,255,.4)}
.ef-root .ef-pkloc,.ef-root .ef-pkcars button.ef-pkloc{color:#FF5A4C!important}
.ef-pkr{position:absolute;right:4vw;top:22px;width:340px;max-height:calc(100vh - 120px);overflow-y:auto;background:rgba(22,23,26,.9);border-right:4px solid #ED6A5E;padding:14px 16px}
.ef-pkr h3{margin:0 0 6px;font-size:22px;color:#fff}.ef-pkr h4{margin:6px 0 2px;color:#C6C5B9;font-size:13px}
.ef-pkbest{margin:10px 0 2px;font-size:13px;color:#C6C5B9}.ef-pkbest b{color:#fff;font-size:15px}.ef-menu .ef-pkbest{color:var(--ef-dim)}
.ef-pkstats{display:flex;flex-direction:column;gap:5px;margin-top:6px}.ef-pkstats>div{display:grid;grid-template-columns:1fr auto;gap:2px 10px;font-size:13px;color:#C6C5B9}.ef-pkstats b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}
.ef-pkbar{grid-column:1/3;display:block;height:4px;background:#34383C}.ef-pkbar b{display:block;height:100%;background:#62929E}
.ef-pkgo{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);font-size:20px!important;padding:14px 42px!important}
.ef-pkdrag{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);margin:0;color:#A9ACB2;font-size:12px;pointer-events:none!important}
@media (max-width:900px){.ef-pkl{width:190px}.ef-pkr{width:260px;top:96px}}
/* Raycrr v0.12: Rennstrecken, Rennanzeige, Maussteuerung */
.ef-mbox[hidden]{display:none!important}
.ef-srange{width:100%;accent-color:#ED6A5E;margin:2px 0 0}
.ef-trwrap{position:absolute;left:7vw;top:50%;transform:translateY(-50%);width:min(560px,86vw);max-height:86vh;overflow-y:auto;background:rgba(22,23,26,.92);border-left:4px solid #ED6A5E;padding:18px 20px}
.ef-trhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.ef-trhead h2{margin:0;font-size:28px}
.ef-trcar{display:flex;align-items:center;gap:10px;margin:0 0 12px;color:#C6C5B9;font-weight:700}.ef-trcar select{flex:1;padding:6px 8px;background:#26292E;color:#fff;border:1px solid #44474D;font:inherit}
.ef-trk{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #34383C}.ef-trk>div{flex:1;display:flex;flex-direction:column;gap:3px}.ef-trk b{font-size:17px;color:#fff}.ef-trk small{color:#A9ACB2}
.ef-trk span{color:#C6C5B9;font-weight:700;font-size:13px;font-variant-numeric:tabular-nums}.ef-trk span i{font-style:normal;color:#ED6A5E;margin-right:10px}.ef-trk button{min-width:96px}
.ef-rtimer{top:64px!important}.ef-rtimer small{color:#A9ACB2;font-weight:600}
.ef-result p{margin:2px 0;color:#C6C5B9;font-weight:700;font-variant-numeric:tabular-nums}.ef-resbig{font-size:22px}.ef-resbig b{color:#fff;font-size:30px}.ef-resgood{color:#7FC8D4!important}.ef-resbad{color:#ED6A5E}
.ef-reslaps{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;max-width:520px;margin:6px 0;color:#C6C5B9;font-weight:700;font-variant-numeric:tabular-nums}
.ef-aim{position:absolute;left:50%;top:46%;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid rgba(242,240,234,.75);pointer-events:none}.ef-aim.ef-aimtxt{width:auto;height:auto;margin:0;transform:translateX(-50%);border:0;background:rgba(22,23,26,.7);color:#fff;font-weight:700;padding:6px 12px;white-space:nowrap}
/* Raycrr v0.11: Rückgängig-Pfeile im Auto-Ersteller */
.ef-ceundo{display:inline-flex;gap:4px;margin-right:6px}.ef-ceundo[hidden]{display:none}.ef-ceundo button{min-width:38px;font-size:20px!important;line-height:1;padding:4px 10px!important}.ef-ceundo button:disabled{opacity:.35;cursor:default}
.ef-root{position:fixed;inset:0;z-index:30;background:#111214;color:#ECEAE4;font:500 14px var(--f-body,system-ui,sans-serif);overflow:hidden;user-select:none}
.ef-root *{box-sizing:border-box;border-radius:0!important;font-style:normal}
.ef-cv{position:absolute;inset:0;width:100%;height:100%;display:block;outline:0}
.ef-ui{position:absolute;inset:0;pointer-events:none}.ef-ui>*{pointer-events:auto}
.ef-root button{font:600 13px var(--f-body,system-ui,sans-serif);color:#ECEAE4;background:#2A2C30;border:1px solid #44474D;padding:7px 11px;cursor:pointer}
.ef-root button:hover{border-color:#8A8E96}.ef-root button[aria-pressed=true]{background:#ECEAE4;color:#141518;border-color:#ECEAE4}
.ef-root button:disabled{opacity:.45;cursor:default}.ef-root .ef-pri{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.ef-root input[type=range]{width:100%;accent-color:#ED6A5E;margin:4px 0 0}
.ef-root input[type=text],.ef-root input[type=password],.ef-root select{width:100%;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:6px 8px;font:500 13px var(--f-body,system-ui,sans-serif)}
.ef-toast{position:absolute;left:50%;top:64px;transform:translateX(-50%);max-width:min(640px,86%);background:#1B1C1F;border:1px solid #ED6A5E;padding:10px 16px;font-weight:600;pointer-events:none;z-index:20}
/* Menü */
.ef-menu{position:absolute;inset:0;display:flex;align-items:center;padding:0 7vw;background:linear-gradient(90deg,rgba(14,15,17,.88),rgba(14,15,17,.35) 45%,rgba(14,15,17,0) 70%)}
.ef-mbox{display:flex;flex-direction:column;gap:8px;width:min(340px,86vw)}
.ef-mbox h1{font:800 54px/0.95 var(--f-display,system-ui,sans-serif);letter-spacing:.02em;margin:0 0 18px;color:#fff}.ef-mbox h1 span{display:block;color:#ED6A5E}
.ef-mb{font-size:17px!important;padding:13px 16px!important;text-align:left}.ef-mb small{opacity:.7;font-weight:500;margin-left:6px}
.ef-code{display:flex;flex-direction:column;gap:6px;padding:10px;background:#1B1C1F;border:1px solid #44474D}.ef-code[hidden]{display:none}.ef-code div{display:flex;gap:6px}.ef-code span{color:#E8503A;font-weight:600}
.ef-set{background:#1B1C1F;border:1px solid #44474D;padding:8px 10px}.ef-set summary{cursor:pointer;font-weight:700}.ef-set label{display:block;margin:10px 0 4px;color:#A9ACB2;font-weight:600}
.ef-seg{display:flex;flex-wrap:wrap}.ef-seg button{flex:1 1 auto}.ef-seg button+button{border-left:0}
.ef-mlink{color:#A9ACB2;text-decoration:none;margin-top:6px;font-weight:600}.ef-mlink:hover{color:#fff}
.ef-mfoot{position:absolute;left:7vw;bottom:18px;max-width:min(560px,60vw);display:flex;flex-direction:column;color:#8A8E96;font-size:12px;gap:4px;pointer-events:none}
/* Developer Tool */
.ef-ed{position:absolute;inset:0;pointer-events:none}.ef-ed>*{pointer-events:auto}
.ef-top{position:absolute;left:0;right:0;top:0;height:46px;display:flex;align-items:center;gap:8px;padding:0 10px;background:#16171A;border-bottom:1px solid #2E3035}
.ef-top b{font-size:15px}.ef-name{color:#A9ACB2}.ef-sp{flex:1}
.ef-tools{position:absolute;left:10px;top:58px;display:flex;flex-direction:column;gap:4px;width:150px}
.ef-tools button{text-align:left;padding:9px 10px;background:rgba(27,28,31,.92)}.ef-tools i{display:inline-block;width:18px;color:#8A8E96}
.ef-tools button[aria-pressed=true] i{color:#141518}
.ef-panel{position:absolute;right:10px;top:58px;bottom:66px;width:310px;overflow-y:auto;background:rgba(22,23,26,.95);border:1px solid #2E3035;padding:12px;scrollbar-width:thin}
.ef-panel h3{margin:0 0 10px;font-size:15px}.ef-panel h4{margin:14px 0 6px;font-size:13px;color:#A9ACB2}.ef-panel p{color:#A9ACB2;font-size:12px;line-height:1.45;margin:10px 0 0}.ef-panel .ef-dim{color:#8A8E96}
.ef-numf{display:flex;align-items:center;gap:6px;margin:6px 0 0;font-size:11px;color:#A9ACB2}.ef-numf span{flex:1;white-space:nowrap}.ef-numf input{width:90px!important;flex:none;padding:4px 6px;background:#1F2125;border:1px solid #44474D;color:#fff;font:inherit;font-size:12px;text-align:right}.ef-numf input:focus{border-color:#62929E;outline:none}.ef-numf input.ef-bad{border-color:#ED6A5E}.ef-numf i{font-style:normal;width:14px}.ef-btns.ef-hrfine{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}.ef-btns.ef-hr4{grid-template-columns:repeat(4,1fr)}.ef-hrfine button{padding:5px 0!important;font-size:11px!important;min-width:0}
.ef-row{display:block;margin:10px 0 0}.ef-row span{display:flex;justify-content:space-between;font-weight:600;font-size:12px}.ef-row em{color:#A9ACB2}
.ef-chk{display:flex;align-items:center;gap:7px;margin:10px 0 0;font-weight:600;font-size:12px;cursor:pointer}.ef-chk input{accent-color:#ED6A5E}
.ef-btns{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}.ef-btns.ef-col{flex-direction:column}
.ef-box{border:1px solid #34363B;padding:10px;margin-top:10px;background:#1B1C1F}
.ef-layers,.ef-groups{display:grid;grid-template-columns:1fr 1fr;gap:4px}.ef-layers button,.ef-groups button{text-align:left;display:flex;align-items:center;gap:6px;font-size:12px!important}
.ef-layers i{width:14px;height:14px;flex:none;border:1px solid rgba(0,0,0,.3)}
.ef-item{display:grid;grid-template-columns:1fr 26px;gap:2px 6px;margin-top:8px;align-items:center}.ef-item span{grid-column:1/3;display:flex;justify-content:space-between;font-size:12px;font-weight:600}.ef-item em{color:#A9ACB2}.ef-item button{padding:2px 0}
.ef-box select{margin-top:10px}
.ef-status{position:absolute;left:0;right:0;bottom:0;height:30px;display:flex;justify-content:flex-start;padding-right:260px!important;align-items:center;gap:16px;padding:0 12px;background:#16171A;border-top:1px solid #2E3035;color:#8A8E96;font-size:12px}
/* Testfahrt */
.ef-hud{position:absolute;inset:0;pointer-events:none!important}
.ef-spd{position:absolute;right:28px;bottom:54px;text-align:right}.ef-spd b{font:800 64px/1 var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.6)}.ef-spd span{display:block;color:#ddd;font-weight:700}
.ef-gear{position:absolute;right:28px;bottom:150px;font:800 34px/1 var(--f-display,system-ui,sans-serif);color:#E8A04A;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.ef-rpm{position:absolute;right:28px;bottom:40px;width:220px;height:8px;background:rgba(0,0,0,.5)}.ef-rpm i{display:block;height:100%;width:0;background:#E8A04A}
.ef-cpd{position:absolute;left:50%;top:14px;transform:translateX(-50%);color:#C6C5B9;font-weight:700;font-size:13px;background:rgba(22,23,26,.45);padding:3px 9px;min-width:54px;text-align:center}.ef-cpd:empty{display:none}
.ef-delta{position:absolute;left:50%;top:44px;transform:translateX(-50%);font:800 22px/1 var(--f-display,system-ui,sans-serif);color:#eee;text-shadow:0 2px 6px rgba(0,0,0,.6);transition:opacity .2s;white-space:pre}.ef-delta.ef-good{color:#7FC8D4}.ef-delta.ef-bad{color:#ED6A5E}
.ef-timer{position:absolute;left:20px;top:16px;color:#eee;font-weight:700;font-size:15px;line-height:1.5;text-shadow:0 1px 4px rgba(0,0,0,.8);font-variant-numeric:tabular-nums}
.ef-info{position:absolute;left:20px;bottom:44px;color:#eee;font-weight:600;text-shadow:0 1px 4px rgba(0,0,0,.8)}
.ef-help{position:absolute;left:20px;right:20px;bottom:14px;color:#ccc;font-size:12px;text-shadow:0 1px 4px rgba(0,0,0,.8)}
.ef-legend{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:10px;font-size:11px;color:#A9ACB2}.ef-lg{display:flex;align-items:center;gap:5px}.ef-lg i{width:12px;height:12px;display:inline-block}
.ef-wind{position:absolute;top:14px;right:14px;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;color:#C6C5B9;font-size:11px;font-weight:700;background:rgba(22,23,26,.55);padding:6px 8px 5px}
.ef-wind.ef-wed{top:58px;right:332px}
.ef-pause{position:absolute;inset:0;background:rgba(10,11,13,.6);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
.ef-pause h2{margin:0 0 10px;font-size:28px}.ef-pfov{width:260px;margin-top:10px;display:flex;flex-direction:column;gap:4px}.ef-pfov label{display:flex;justify-content:space-between;font-size:13px}.ef-pfov input{width:100%}.ef-pause button{width:260px;font-size:15px!important;padding:11px!important}
/* Leaarn: Menü */
.ef-mbox h1 span{color:#ED6A5E}.ef-msub{margin:-8px 0 14px;color:#C6C5B9;font-weight:600}
.ef-macc{display:flex;justify-content:space-between;align-items:baseline;background:rgba(27,28,31,.85);border:1px solid #44474D;padding:9px 12px;margin-bottom:6px}.ef-macc span{color:#A9ACB2;font-weight:600}.ef-macc b{font:800 20px var(--f-display,system-ui,sans-serif);color:#fff}
/* Spielen */
.ef-money{position:absolute;right:16px;top:14px;display:flex;flex-direction:column;align-items:flex-end;background:rgba(22,23,26,.72);border-left:4px solid #ED6A5E;padding:6px 12px 7px;pointer-events:none}
.ef-money b{font:800 24px/1.1 var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums}
.ef-gain{position:absolute;right:16px;top:60px;font:800 22px var(--f-display,system-ui,sans-serif);color:#7FC8D4;opacity:0;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.ef-gain.ef-show{animation:ef-gain 2.4s ease-out}
@keyframes ef-gain{0%{opacity:0;transform:translateY(10px)}12%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.ef-prompt:empty{display:none}.ef-prompt{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);background:rgba(22,23,26,.82);border:1px solid #ED6A5E;padding:9px 16px;font-weight:700;font-size:15px;pointer-events:none;white-space:pre}
.ef-where{position:absolute;left:16px;top:14px;color:#C6C5B9;font-weight:700;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none}
.ef-hud .ef-help{position:absolute;left:16px;right:16px;bottom:12px;color:#ddd;font-size:12px;text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none}
.ef-hud{position:absolute;inset:0;pointer-events:none!important}.ef-dimhud .ef-help,.ef-dimhud .ef-prompt{display:none}
/* Laptop */
.ef-lap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(12,13,15,.45);z-index:10}
.ef-lapf{width:min(900px,94vw);display:flex;flex-direction:column;align-items:center}
.ef-scr{width:100%;height:min(560px,76vh);background:#2B3536;border:14px solid #222428;border-bottom-width:18px;box-shadow:0 20px 60px rgba(0,0,0,.55);display:flex;flex-direction:column;overflow:hidden}
.ef-lbase{width:108%;height:14px;background:linear-gradient(#5A5F63,#3A3D42);clip-path:polygon(0 0,100% 0,96% 100%,4% 100%)}
.ef-lhint{margin-top:8px;color:#A9ACB2;font-size:12px}
.ef-bar{display:flex;align-items:center;gap:10px;padding:6px 10px;background:#475657;border-bottom:1px solid #3A4647}.ef-bar b{font:800 15px var(--f-display,system-ui,sans-serif);letter-spacing:.08em;color:#fff}
.ef-bar .ef-acc{font-weight:800;color:#fff;font-variant-numeric:tabular-nums}.ef-bar button{padding:2px 10px;font-size:16px!important;background:transparent;border-color:#62929E}.ef-sp{flex:1}
.ef-lbody{flex:1;overflow-y:auto;padding:16px 18px;scrollbar-width:thin}
.ef-lbody h2{margin:0 0 12px;font:700 20px var(--f-display,system-ui,sans-serif);color:#fff}.ef-lbody h4{margin:16px 0 6px;color:#C6C5B9}
.ef-lbody:has(>.ef-subj){display:flex;flex-direction:column}
.ef-subj{flex:1;min-height:0;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:minmax(86px,1fr);gap:10px}
.ef-subj button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:10px 8px;background:#33403F;border-color:#4A5A5B}
.ef-subj i,.ef-lhead i{display:flex;align-items:center;justify-content:center;width:40px;height:40px;font:800 15px var(--f-display,system-ui,sans-serif);color:#1B1C1F}
.ef-subj button i{width:52px;height:52px;font-size:20px}
@media (max-width:760px){.ef-subj{grid-template-columns:repeat(2,1fr)}}
.ef-subj b{font-size:16px}.ef-subj small{color:#A9ACB2;font-weight:600}.ef-subj .ef-off{opacity:.5}.ef-subj button:not(.ef-off):hover{border-color:#ED6A5E}
.ef-lhead{display:flex;align-items:center;gap:10px;margin-bottom:12px}.ef-lhead h2{margin:0}.ef-lhead i{width:34px;height:34px}.ef-dim{color:#A9ACB2;font-size:12px}
.ef-topics{display:flex;flex-direction:column;gap:6px}
.ef-topic{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;background:#33403F;border:1px solid #4A5A5B;padding:9px 12px}
.ef-topic.ef-off{opacity:.5}.ef-topic b{display:block}.ef-topic small{display:block;color:#A9ACB2;font-size:12px;margin-top:2px}.ef-topic em{color:#A9ACB2;font-weight:600}
.ef-kl{background:#62929E;color:#10191B;font-weight:800;font-size:12px;padding:3px 7px;white-space:nowrap}
.ef-dots{display:flex;gap:5px;margin:4px 0 18px}.ef-dots i{flex:1;height:8px;background:#3E4B4C}.ef-dots i.ef-now{background:#C6C5B9}.ef-dots i.ef-ok{background:#62929E}.ef-dots i.ef-no{background:#ED6A5E}
.ef-q{font:800 54px/1.1 var(--f-display,system-ui,sans-serif);color:#fff;text-align:center;margin:8px 0 18px;font-variant-numeric:tabular-nums}
.ef-in{display:flex;gap:8px;justify-content:center}.ef-in input{outline:0;width:200px!important;font:800 30px var(--f-display,system-ui,sans-serif)!important;text-align:center;padding:8px!important;background:#1B1C1F!important;border:2px solid #62929E!important}
.ef-in input.ef-good{border-color:#7FC8D4!important;color:#7FC8D4!important}.ef-in input.ef-bad{border-color:#ED6A5E!important;color:#ED6A5E!important}.ef-in button{font-size:18px!important;padding:0 22px!important}
.ef-pad{display:grid;grid-template-columns:repeat(3,64px);gap:6px;justify-content:center;margin-top:14px}.ef-pad button{font-size:20px!important;padding:9px 0!important;background:#33403F}
.ef-fb{min-height:28px;margin-top:14px;text-align:center;font-weight:800;font-size:18px}.ef-fb.ef-good,.ef-good{color:#7FC8D4}.ef-fb.ef-bad{color:#ED6A5E}
.ef-mc{display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:640px;margin:0 auto}.ef-mc button{text-align:left;font-size:16px!important;padding:12px!important;background:#33403F}.ef-mc kbd{display:inline-block;width:22px;color:#A9ACB2;font:700 13px var(--f-body,system-ui)}
.ef-mc button.ef-good{border-color:#7FC8D4;color:#7FC8D4}.ef-mc button.ef-bad{border-color:#ED6A5E;color:#ED6A5E}
.ef-done{text-align:center}.ef-big{font:800 86px/1 var(--f-display,system-ui,sans-serif);color:#fff}.ef-big small{font-size:34px;color:#A9ACB2}
.ef-earn{display:inline-block;margin:6px 0 4px;background:#ED6A5E;color:#1B1C1F;padding:8px 18px;font-weight:700;font-size:16px}.ef-earn b{font-size:22px}
.ef-mist{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.ef-mist span{background:#33403F;padding:5px 9px}.ef-mist em{color:#ED6A5E;margin-left:6px}
.ef-done .ef-btns{justify-content:center;margin-top:16px}
/* Haus-Editor */
.ef-hparts{position:absolute;left:10px;top:58px;bottom:40px;width:236px;display:flex;flex-direction:column;gap:6px}
.ef-cats{display:grid!important;grid-template-columns:1fr 1fr}.ef-cats button{text-align:left}.ef-cats i{display:inline-block;width:16px;color:#8A8E96}.ef-cats button[aria-pressed=true] i{color:#141518}
.ef-plist{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:3px;background:rgba(22,23,26,.9);border:1px solid #2E3035;padding:6px;scrollbar-width:thin}
.ef-plist button{display:flex;align-items:center;gap:8px;text-align:left;font-size:12px!important;padding:6px 8px!important}.ef-plist i{width:14px;height:14px;flex:none;border:1px solid rgba(0,0,0,.35)}
.ef-hl{display:flex;flex-direction:column;gap:3px}.ef-hl button{text-align:left}
/* Farb-Spiel (Kunst) */
.ef-cg,.ef-copts,.ef-ccmp{display:flex;justify-content:center;align-items:flex-start;gap:14px}
.ef-cbox{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:104px}.ef-cbox small{color:#C6C5B9;font-weight:700;font-size:12px;min-height:15px}
.ef-sw{position:relative;overflow:hidden;width:104px;height:104px;border:3px solid rgba(236,234,228,.16);display:flex;align-items:center;justify-content:center;font:800 44px var(--f-display,system-ui,sans-serif);color:#C6C5B9;transition:background-color .5s,border-color .2s}
.ef-slot{border:3px dashed #62929E;background:#25302F}.ef-drop.ef-hot{border-color:#ED6A5E;border-style:solid}
.ef-op{font:800 38px/104px var(--f-display,system-ui,sans-serif);color:#fff}
.ef-fx{position:absolute;inset:-40%;opacity:0;pointer-events:none}
.ef-stir{animation:ef-stir .9s ease-in-out forwards}
@keyframes ef-stir{0%{opacity:0;transform:rotate(0)}15%{opacity:.95}75%{opacity:.95;transform:rotate(520deg)}100%{opacity:0;transform:rotate(620deg)}}
.ef-copts{margin-top:20px;gap:26px}.ef-copts .ef-sw{width:84px;height:84px;cursor:grab;touch-action:none}
.ef-copts kbd{position:absolute;left:4px;top:3px;font:700 12px var(--f-body,system-ui);color:rgba(20,21,24,.65);text-shadow:0 0 3px rgba(255,255,255,.6)}
.ef-drag:hover{border-color:#ED6A5E}.ef-lift{opacity:.35}.ef-used{opacity:.3}.ef-dim2{opacity:.55}.ef-copts .ef-right{opacity:1;border-color:#7FC8D4;outline:3px solid #7FC8D4}
.ef-ghost{position:fixed;z-index:9999;pointer-events:none;border:3px solid #ECEAE4;box-shadow:0 10px 26px rgba(0,0,0,.5)}
.ef-ccmp{margin-top:14px;align-items:flex-start}.ef-ccmp .ef-sw{width:64px;height:64px}.ef-ccmp .ef-op{line-height:64px;font-size:30px}.ef-ccmp.ef-good .ef-op{color:#7FC8D4}.ef-ccmp.ef-bad .ef-op{color:#ED6A5E}.ef-ccmp .ef-cbox{min-width:84px}
.ef-chint{text-align:center;margin-top:14px}
.ef-msw{display:inline-block;width:18px;height:18px;vertical-align:-4px;border:1px solid rgba(236,234,228,.3)}.ef-mcol em{margin:0 4px 0 8px}
/* Zwischenkonto, Einsammeln (v0.12) */
.ef-money{z-index:11}.ef-money.ef-bump{animation:ef-bump .25s ease-out}
@keyframes ef-bump{0%{transform:scale(1)}40%{transform:scale(1.12);border-left-color:#7FC8D4}100%{transform:scale(1)}}
.ef-bill{position:fixed;left:0;top:0;width:58px;height:30px;z-index:9999;pointer-events:none;background:linear-gradient(135deg,#7FB0BA,#62929E 60%,#4A6D7C);border:2px solid #C6C5B9;box-shadow:0 3px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
.ef-bill span{display:flex;align-items:center;justify-content:center;width:20px;height:20px;border:1px solid rgba(236,234,228,.75);font:800 11px var(--f-body,system-ui);color:#ECEAE4}
.ef-pend{color:#C6C5B9;font-size:13px;font-weight:600}.ef-pend b{color:#fff;font-size:15px;font-variant-numeric:tabular-nums}.ef-pend.ef-bump{animation:ef-bump .5s ease-out}
.ef-bar .ef-col{font-size:12px!important;padding:4px 10px!important}.ef-bar .ef-col:disabled{opacity:.4}
.ef-earn small{font-size:12px;font-weight:600}
.ef-colbig:not(:disabled){background:#62929E!important;border-color:#62929E!important;color:#10191B!important}
/* Color Guesser */
.ef-gshow{position:relative;height:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border:3px solid rgba(236,234,228,.16)}
.ef-gshow b{background:rgba(20,21,24,.7);padding:5px 12px;font-size:15px}.ef-gshow span{font:800 64px var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.45)}
.ef-gbar{position:absolute;left:0;bottom:0;height:8px;width:100%;background:#ECEAE4;transform-origin:left;animation:ef-gbar linear forwards}
@keyframes ef-gbar{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.ef-gmix{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:stretch}
.ef-gprev{min-height:300px;border:3px solid rgba(236,234,228,.16);display:flex;align-items:flex-start;justify-content:flex-start;padding:10px}.ef-gprev b{background:rgba(20,21,24,.7);padding:4px 10px;font-size:13px}
.ef-gsl{display:flex;flex-direction:column;gap:14px;justify-content:center}
.ef-grow span{display:flex;justify-content:space-between;font-weight:700;font-size:13px;margin-bottom:6px}.ef-grow em{color:#C6C5B9;font-variant-numeric:tabular-nums}
.ef-root input.ef-gr{-webkit-appearance:none;appearance:none;width:100%;height:30px;margin:0;border:2px solid rgba(236,234,228,.2);outline:0;cursor:pointer}
.ef-gr:focus{border-color:#ECEAE4!important}
.ef-gr::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:34px;background:#fff;border:2px solid #141518;box-shadow:0 0 0 1px #fff}
.ef-gr::-moz-range-thumb{width:10px;height:32px;background:#fff;border:2px solid #141518;border-radius:0}
.ef-gsub{font-size:16px!important;padding:11px!important;margin-top:4px}
.ef-gres{display:grid;grid-template-columns:1fr 1fr;height:220px;border:3px solid rgba(236,234,228,.16)}
.ef-gres div{display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:10px}.ef-gres small,.ef-gres span{background:rgba(20,21,24,.7);padding:3px 8px;font-weight:700;font-size:12px}
.ef-grate{display:flex;align-items:baseline;justify-content:center;gap:10px;margin-top:12px}.ef-grate b{font:800 60px var(--f-display,system-ui,sans-serif);color:#fff}.ef-grate b.ef-good{color:#7FC8D4}.ef-grate b.ef-bad{color:#ED6A5E}.ef-grate small{color:#A9ACB2;font-weight:700}
.ef-gnb{justify-content:center}
.ef-gsum{display:flex;justify-content:center;gap:8px;margin:10px 0}.ef-grow2{display:flex;flex-direction:column;align-items:center;gap:3px;background:#33403F;padding:6px 8px}
.ef-grow2 span{color:#A9ACB2;font-size:11px;font-weight:700}.ef-grow2 i{display:block;width:44px;height:22px}.ef-grow2 b{font-variant-numeric:tabular-nums}.ef-grow2 b.ef-bad{color:#ED6A5E}
/* v0.13: Bulldozer, Charakter-Editor, Zurücksetzen */
.ef-bull{width:100%;text-align:left;margin-bottom:2px}.ef-bull i{display:inline-block;width:16px;color:#8A8E96}.ef-bull[aria-pressed=true]{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}.ef-bull[aria-pressed=true] i{color:#141518}
.ef-bullon .ef-plist{opacity:.45}
.ef-char{position:absolute;inset:0;display:flex;align-items:center;padding:0 6vw;background:linear-gradient(90deg,rgba(14,15,17,.9),rgba(14,15,17,.55) 40%,rgba(14,15,17,0) 62%)}
.ef-cbox2{width:min(400px,90vw);display:flex;flex-direction:column;gap:10px}.ef-cbox2 h2{margin:0;font:800 34px var(--f-display,system-ui,sans-serif);color:#fff}.ef-cbox2 p{margin:0;color:#C6C5B9;font-weight:600;line-height:1.4}
.ef-cfield{display:grid;grid-template-columns:1fr 90px;gap:8px}.ef-cfield label{display:flex;flex-direction:column;gap:4px;color:#A9ACB2;font-weight:700;font-size:12px}
.ef-cfield input{width:100%;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:8px;font:600 15px var(--f-body,system-ui,sans-serif)}
.ef-crow span{display:block;color:#A9ACB2;font-weight:700;font-size:12px;margin-bottom:4px}.ef-csw{display:flex;flex-wrap:wrap;gap:5px}
.ef-csw button{width:28px;height:28px;padding:0!important;border:2px solid rgba(236,234,228,.18)!important}.ef-csw button[aria-pressed=true]{border-color:#fff!important;outline:2px solid #ED6A5E;outline-offset:1px}
.ef-cown{position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:2px dashed #8A8E96;color:#C6C5B9;font-weight:800;cursor:pointer}.ef-cown input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
.ef-cmsg{color:#ED6A5E!important;min-height:18px}.ef-chint2{position:absolute;right:20px;bottom:14px;color:#A9ACB2;font-size:12px;pointer-events:none}
.ef-mb small{opacity:.8;font-weight:600;margin-left:6px}
.ef-devkit{top:44px!important}.ef-devbox{position:absolute;top:76px;right:16px;display:flex;flex-direction:column;gap:6px;padding:10px;background:rgba(27,28,31,.92);border:1px solid #44474D;min-width:200px}.ef-devbox[hidden]{display:none}.ef-fullmsg{max-width:260px;font-size:12px;line-height:1.4;color:#ED6A5E}.ef-devbox label{font-size:12px;color:#A9ACB2}.ef-devbox div{display:flex;gap:6px}.ef-devbox input{width:120px}.ef-devbox span{color:#ED6A5E;font-size:12px;font-weight:600}.ef-devbox>button{text-align:left}
.ef-reset{position:absolute;top:14px;right:16px;background:transparent!important;border:1px solid transparent!important;color:#8A8E96!important;font-size:12px!important;padding:5px 9px!important}.ef-reset:hover{border-color:#ED6A5E!important;color:#ED6A5E!important}
.ef-dlg{position:absolute;inset:0;background:rgba(10,11,13,.7);display:flex;align-items:center;justify-content:center;z-index:30}
.ef-dlg>div{width:min(460px,90vw);background:#1B1C1F;border:1px solid #ED6A5E;padding:20px}.ef-dlg h3{margin:0 0 8px;font-size:18px}.ef-dlg p{color:#A9ACB2;margin:0 0 12px;font-size:13px;line-height:1.45}
.ef-danger{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}
.ef-money span{display:block;color:#C6C5B9;font-weight:700;font-size:11px}
/* v0.14: Laptop-Menü, Vollbild, Statistiken */
.ef-lmain{flex:1;display:flex;min-height:0}
.ef-nav{width:150px;flex:none;display:flex;flex-direction:column;gap:4px;padding:12px 8px;background:#26302F;border-right:1px solid #3A4647}
.ef-nav button{text-align:left;background:transparent;border-color:transparent;padding:9px 10px!important}.ef-nav button[aria-pressed=true]{background:#475657;color:#fff;border-color:#475657}.ef-nav button:hover{border-color:#62929E}
.ef-lmain .ef-lbody{flex:1;min-width:0}
.ef-bar .ef-fullb{font-size:12px!important;padding:4px 10px!important;background:transparent;border-color:#62929E}
.ef-full .ef-lapf{width:100vw;height:100%}.ef-full .ef-scr{height:100%;border-width:0;box-shadow:none}.ef-full .ef-lbase,.ef-full .ef-lhint{display:none}.ef-full{background:#2B3536;z-index:12!important}
.ef-stats{position:relative}.ef-stats h4{margin:14px 0 6px;color:#C6C5B9;font-size:13px}.ef-stats h4 small{color:#A9ACB2;font-weight:600}
.ef-kpis{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:8px}.ef-kpi{background:#33403F;padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.ef-kpi small{color:#A9ACB2;font-weight:700;font-size:11px}.ef-kpi b{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}.ef-kpi span{color:#C6C5B9;font-size:12px;font-weight:600}
.ef-kpi i{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;font:800 11px var(--f-display,system-ui,sans-serif);color:#1B1C1F}
.ef-kpitop{border-left:4px solid #ED6A5E}
.ef-per{display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0 2px}.ef-per b{min-width:220px;text-align:center}.ef-per button{padding:2px 12px!important;font-size:16px!important}
.ef-charts{display:grid;grid-template-columns:1fr;gap:10px}.ef-chart{background:#2F3A39;padding:2px 10px 8px}
.ef-svg{width:100%;height:auto;display:block}.ef-grid{stroke:#4A5A5B;stroke-width:1}.ef-ax{fill:#A9ACB2;font:600 10px var(--f-body,system-ui,sans-serif)}.ef-val{fill:#ECEAE4;font:700 10px var(--f-body,system-ui,sans-serif)}
.ef-svg g:hover rect[fill="transparent"]{fill:rgba(236,234,228,.06)}
.ef-hbars{display:flex;flex-direction:column;gap:5px;padding:4px 0}.ef-hb{display:grid;grid-template-columns:170px 1fr 40px;gap:10px;align-items:center;font-size:13px}
.ef-hb span{display:flex;align-items:center;gap:7px;color:#ECEAE4;font-weight:600}.ef-hb span i{width:10px;height:10px;display:inline-block}.ef-hb div{height:14px;background:#3E4B4C}.ef-hb em{display:block;height:100%;background:#62929E}.ef-hb b{text-align:right;font-variant-numeric:tabular-nums}
.ef-fin{margin-top:10px}.ef-fin h5{margin:12px 0 4px;font-size:12px;color:#A9ACB2}.ef-kpis3{grid-template-columns:1fr 1fr 1fr;margin-top:4px}.ef-kpi b.ef-pos,.ef-buch b.ef-pos{color:#9CCB8A}.ef-kpi b.ef-neg,.ef-buch b.ef-neg{color:#ED6A5E}.ef-fin .ef-hb{grid-template-columns:150px 1fr 90px}
.ef-buch{display:flex;flex-direction:column}.ef-buch div{display:grid;grid-template-columns:120px 10px 1fr auto;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid #3E4B4C;font-size:13px}.ef-buch small{color:#A9ACB2;font-variant-numeric:tabular-nums}.ef-buch i{width:10px;height:10px}.ef-buch em{font-style:normal;color:#A9ACB2;margin-left:4px}.ef-buch b{font-variant-numeric:tabular-nums}
.ef-tip{position:absolute;display:none;pointer-events:none;background:#1B1C1F;border:1px solid #62929E;padding:4px 8px;font-size:12px;font-weight:700;white-space:nowrap;z-index:5}
/* Inventar, Schnellauswahl, Ghettoblaster */
.ef-hotbar{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);display:flex;gap:4px;z-index:9}
.ef-hotbar::after{content:attr(data-name);position:absolute;left:0;right:0;top:-20px;text-align:center;color:#ECEAE4;font-size:12px;font-weight:700;text-shadow:0 1px 3px rgba(0,0,0,.8);pointer-events:none}
.ef-ui:has(.ef-lap) .ef-hotbar,.ef-ui:has(.ef-pause) .ef-hotbar{display:none}
.ef-slot2{position:relative;width:52px;height:52px;background:rgba(22,23,26,.72);border:2px solid #44474D;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none}
.ef-slot2 svg{width:36px;height:36px;pointer-events:none}.ef-slot2 kbd{position:absolute;left:3px;top:1px;font:700 10px var(--f-body,system-ui);color:#8A8E96}.ef-slot2 b{position:absolute;right:3px;bottom:1px;font-size:11px;color:#fff}
.ef-slot2.ef-on{border-color:#ED6A5E;background:rgba(40,30,29,.85)}.ef-slot2.ef-hot{border-color:#C6C5B9;background:rgba(98,146,158,.35)}.ef-slot2.ef-from{opacity:.35}
.ef-inv{position:absolute;inset:0;background:rgba(10,11,13,.5);display:flex;align-items:center;justify-content:center;z-index:8}
.ef-ibox{background:#1B1C1F;border:1px solid #44474D;padding:14px 16px;margin-bottom:90px}.ef-ibox h3{margin:0 0 10px}.ef-igrid{display:grid;grid-template-columns:repeat(9,52px);gap:4px}.ef-ibox p{margin:10px 0 0}
.ef-ighost{position:fixed;width:44px;height:44px;z-index:9999;pointer-events:none}.ef-ighost svg{width:44px;height:44px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.5))}
.ef-music{position:absolute;left:50%;top:50%;transform:translate(-50%,-55%);z-index:8}.ef-mbox2{width:min(420px,90vw);background:#1B1C1F;border:1px solid #ED6A5E;padding:16px}.ef-mbox2 h3{margin:0 0 6px}.ef-now{color:#C6C5B9;font-weight:700;margin:0 0 10px}
.ef-cds{display:flex;flex-direction:column;gap:6px}.ef-cd{display:grid;grid-template-columns:36px 1fr auto;gap:10px;align-items:center;background:#26302F;padding:6px}.ef-cd svg{width:36px;height:36px}.ef-cd small{display:block;color:#A9ACB2}
.ef-pal{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin:6px 0 8px}.ef-pal button{aspect-ratio:1;min-width:0;padding:0;border:1px solid rgba(0,0,0,.35)}.ef-pal button[aria-pressed=true]{outline:2px solid #ED6A5E;outline-offset:1px}.ef-pstil{flex-wrap:wrap}.ef-paintp p{font-size:12px}
.ef-plotb[aria-pressed=true]{background:#62929E!important;border-color:#62929E!important;color:#141518!important}.ef-cats .ef-plotb{grid-column:1/3}
.ef-plotp{padding:10px!important;gap:8px!important}.ef-plotp p{margin:0;color:#C6C5B9;font-size:12px;line-height:1.45}
/* v0.15: Stufen statt Jahrgänge, Vokabeltest Englisch */
.ef-kl{min-width:112px;text-align:center}.ef-kl1{background:#62929E}.ef-kl2{background:#C6C5B9}.ef-kl3{background:#ED6A5E}.ef-kl0{background:#4A6D7C;color:#ECEAE4}
.ef-vset{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(250px,1fr);gap:18px;align-items:start}.ef-vset h4:first-child{margin-top:0}
.ef-vkat{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:5px}
.ef-vkat button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:7px 10px!important}.ef-vkat button small{color:#A9ACB2;font-size:11px;font-weight:600}
.ef-vkat button[aria-pressed=true]{background:#ED6A5E!important;border-color:#ED6A5E!important;color:#141518!important}.ef-vkat button[aria-pressed=true] small{color:#3A2523}
.ef-vside{background:#33403F;border:1px solid #4A5A5B;padding:12px 14px}
.ef-vlab{display:flex;justify-content:space-between;font-weight:700;font-size:12px;color:#8A8E96;margin-top:2px}.ef-vlab .ef-vsel{color:#fff}
#ef-vlinfo{margin:8px 0 0;line-height:1.5}#ef-vlinfo em{font-style:normal;font-weight:700}
.ef-vgo{font-size:16px!important;padding:8px 20px!important}
.ef-vlist{display:flex;flex-direction:column;gap:6px;max-width:880px;margin:4px auto 0}
.ef-vrow{display:grid;grid-template-columns:24px minmax(130px,1fr) minmax(180px,1.4fr) 46px 64px;gap:6px 10px;align-items:center;background:#33403F;border:1px solid #4A5A5B;border-left:4px solid #4A5A5B;padding:8px 10px;transition:border-color .2s}
.ef-vnr{color:#8A8E96;font-weight:800}
.ef-vq b{display:block;font:800 20px var(--f-display,system-ui,sans-serif);color:#fff;overflow-wrap:anywhere}.ef-vq small{color:#A9ACB2;font-size:11px;font-weight:700;letter-spacing:.04em}
.ef-root .ef-vrow input{width:100%;font:700 18px var(--f-body,system-ui,sans-serif);padding:8px 10px;background:#1B1C1F;border:2px solid #62929E;outline:0}.ef-root .ef-vrow input:focus{border-color:#ED6A5E}
.ef-vok{align-self:stretch;font-size:18px!important;font-weight:800}
.ef-vpt{text-align:right}.ef-vp{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;white-space:nowrap}.ef-vp i{font-style:normal;color:#ED6A5E;font-size:15px}
.ef-vsol{grid-column:2/-1;display:none;font-size:13px;color:#C6C5B9}.ef-vdone .ef-vsol{display:block}.ef-vsol b{color:#fff}
.ef-vtypo{font-style:normal;color:#ED6A5E;font-weight:700;margin-left:6px}
.ef-vrow.ef-vg{border-left-color:#7FC8D4}.ef-vrow.ef-vh{border-left-color:#C6C5B9}.ef-vrow.ef-vb{border-left-color:#ED6A5E}
.ef-root .ef-vg input{border-color:#7FC8D4;color:#7FC8D4}.ef-root .ef-vh input{border-color:#C6C5B9;color:#C6C5B9}.ef-root .ef-vb input{border-color:#ED6A5E;color:#ED6A5E}
.ef-vg .ef-vp{color:#7FC8D4}.ef-vb .ef-vp{color:#ED6A5E}
.ef-vhint{text-align:center;margin-top:10px}.ef-vendb{justify-content:center}
#ef-vsum{color:#fff;display:inline-block}.ef-done .ef-dim b,#ef-vtiers b{color:#fff}
.ef-vresl{display:flex;flex-direction:column;gap:4px;max-width:780px;margin:14px auto 0;text-align:left}
.ef-vres{display:grid;grid-template-columns:1fr 1fr 1.5fr 60px;gap:10px;align-items:center;background:#33403F;border-left:4px solid #4A5A5B;padding:6px 10px;font-size:13px;color:#C6C5B9}
.ef-vres>b{color:#fff;font-size:15px}.ef-vres em{font-style:normal;color:#8A8E96}.ef-vres .ef-vp{font-size:17px;text-align:right}
.ef-vres.ef-vg{border-left-color:#7FC8D4}.ef-vres.ef-vh{border-left-color:#C6C5B9}.ef-vres.ef-vb{border-left-color:#ED6A5E}
@media (max-width:820px){.ef-vset{grid-template-columns:1fr}.ef-vrow{grid-template-columns:22px 1fr 46px 54px}.ef-vrow input{grid-column:2/3;grid-row:2}.ef-vrow .ef-vq{grid-column:2/-1}.ef-vrow .ef-vok{grid-row:2;grid-column:3}.ef-vrow .ef-vpt{grid-row:2;grid-column:4}.ef-vres{grid-template-columns:1fr 1fr 56px}.ef-vres>span:nth-of-type(2){grid-column:1/3}}
/* v0.21: Outfit am Kleiderschrank */.ef-outfit{left:auto;right:4vw;transform:translate(0,-50%)}.ef-outfit .ef-mbox2{width:min(470px,92vw);max-height:82vh;overflow-y:auto}.ef-orow{display:grid;grid-template-columns:104px 1fr;gap:8px;align-items:center;margin:7px 0}.ef-orow>span{font-size:13px;color:#C6C5B9;font-weight:700}.ef-osw{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.ef-osw button{width:42px;height:42px;padding:4px;background:#26302F;border:1px solid #3A4746}.ef-osw button svg{width:32px;height:32px;display:block}.ef-osw button[aria-pressed=true]{outline:2px solid #ED6A5E;outline-offset:-1px;background:#33403F}.ef-osw .ef-ono{width:auto;padding:0 10px;font-size:12px}
/* v0.16: Möbel-Lager (Kleiderschrank, Regal, Kühlschrank) */
.ef-sbox{display:grid;grid-template-columns:auto auto;gap:6px 22px;align-items:start}.ef-sbox h3 small{font-weight:600;font-size:12px;margin-left:6px}
.ef-shint{margin:-4px 0 8px!important}.ef-sfoot{grid-column:1/-1}
.ef-sgrid{display:grid;grid-template-columns:repeat(8,46px);gap:4px}.ef-store .ef-igrid{grid-template-columns:repeat(9,46px)}.ef-store .ef-ibox .ef-slot2{width:46px;height:46px}.ef-store .ef-ibox .ef-slot2 svg{width:32px;height:32px}
.ef-sgrid .ef-slot2{background:rgba(74,109,124,.22);border-color:#4A6D7C}
.ef-slot2.ef-nope{animation:ef-nope .45s ease-out}@keyframes ef-nope{0%,60%{border-color:#ED6A5E;background:rgba(237,106,94,.35)}100%{}}
@media (max-width:1000px){.ef-sbox{grid-template-columns:auto}}
.ef-ui:has(.ef-inv) .ef-prompt,.ef-ui:has(.ef-music) .ef-prompt{display:none}
/* v0.17: Fokus-Leiste, Fokus im Laptop, Einkaufen */
.ef-focus{position:absolute;left:16px;top:14px;display:grid;grid-template-columns:auto 170px auto;align-items:center;gap:9px;background:rgba(22,23,26,.72);border-left:4px solid #62929E;padding:7px 12px;pointer-events:none;z-index:11}
.ef-focus span{font-weight:800;font-size:13px;color:#ECEAE4;letter-spacing:.04em}
.ef-focus i{display:block;height:10px;background:#2A2C30;border:1px solid #44474D;overflow:hidden}.ef-focus i b{display:block;height:100%;width:0;background:#62929E;transition:width .4s linear}
.ef-focus em{font-style:normal;font-weight:800;font-size:12px;color:#C6C5B9;min-width:42px;font-variant-numeric:tabular-nums}
.ef-focus.ef-up i b{background:#7FC8D4}.ef-focus.ef-full{border-left-color:#ED6A5E}.ef-focus.ef-full i b{background:#ED6A5E;animation:ef-fglow 1.6s ease-in-out infinite}.ef-focus.ef-full em{color:#ED6A5E}
@keyframes ef-fglow{50%{filter:brightness(1.35)}}
.ef-where{top:52px!important}
.ef-lfok{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#C6C5B9;margin-right:6px}.ef-lfok i{display:block;width:70px;height:8px;background:#2A2C30;border:1px solid #62929E;overflow:hidden}.ef-lfok i b{display:block;height:100%;width:0;background:#62929E}
.ef-lfok em{font-style:normal;color:#fff;font-variant-numeric:tabular-nums;min-width:44px}.ef-lfok.ef-up i b{background:#7FC8D4}.ef-lfok.ef-full i b{background:#ED6A5E}.ef-lfok.ef-full em{color:#ED6A5E}
.ef-fboost{display:inline-block;margin:4px 0 0;padding:3px 10px;background:rgba(237,106,94,.16);border:1px solid #ED6A5E;color:#ED6A5E;font-weight:800}
.ef-shop .ef-cds{max-height:min(56vh,520px);overflow-y:auto;padding-right:4px}.ef-shop .ef-cd button{white-space:nowrap}.ef-shop .ef-cd small{max-width:220px}
/* v0.19.1: Periodensystem (Chemie) */
.ef-phint{margin:-4px 0 8px}
.ef-pse{position:relative}
.ef-ptab{display:grid;grid-template-columns:repeat(18,minmax(26px,1fr));grid-template-rows:repeat(7,minmax(34px,auto)) 8px repeat(2,minmax(34px,auto));gap:2px}
.ef-root .ef-pe{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1px 0!important;min-width:0;background:var(--c)!important;border:1px solid rgba(0,0,0,.25)!important;color:#fff!important;cursor:pointer;transition:transform .12s,opacity .2s;line-height:1}
.ef-pe small{font-size:9px;font-weight:700;opacity:.8}.ef-pe b{font-size:14px;font-weight:800}
.ef-root .ef-pe:hover{transform:scale(1.35);z-index:3;outline:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.5)}.ef-root .ef-pe.ef-on{outline:3px solid #ED6A5E;z-index:2}
.ef-pe.ef-pdim{opacity:.38}.ef-pe.ef-pdim:hover{opacity:1}
.ef-pph{display:flex;align-items:center;justify-content:center;background:var(--c);opacity:.55;font-size:9px;font-weight:800;color:#fff}
.ef-plab{display:flex;align-items:center;justify-content:flex-end;padding-right:6px;font-size:11px;font-weight:700;color:#A9ACB2}
.ef-pinfo{display:none;position:absolute;z-index:5;width:310px;background:#2E3A39;border:1px solid #62929E;box-shadow:0 10px 28px rgba(0,0,0,.55);padding:12px}.ef-pinfo.ef-pvis{display:block}.ef-pinfo.ef-popen{animation:ef-popen .2s ease-out}
.ef-root .ef-px{position:absolute;right:6px;top:6px;padding:0 8px!important;font-size:18px!important;line-height:26px}
@keyframes ef-popen{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.ef-pcard{display:flex;gap:12px;align-items:center;margin-bottom:8px;padding-right:22px}.ef-pcard h3{margin:0;font-size:20px}.ef-pcard p{margin:2px 0 0}
.ef-ptile{display:flex;flex-direction:column;align-items:center;justify-content:center;width:74px;height:74px;flex:none;background:var(--c);color:#fff;border:1px solid rgba(0,0,0,.3)}
.ef-ptile small{font-size:12px;font-weight:700;align-self:flex-start;margin-left:6px;opacity:.85}.ef-ptile b{font-size:30px;font-weight:800;line-height:1}.ef-ptile i{font-style:normal;font-size:11px;opacity:.85}
.ef-prad{font-style:normal;color:#ED6A5E;font-weight:700}
.ef-prows>div{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px solid #44514F;font-size:13px}.ef-prows span{color:#A9ACB2}.ef-prows b{text-align:right}.ef-prows b small{display:block;font-weight:500}
.ef-pbohr{display:flex;gap:10px;align-items:center;margin-top:8px}.ef-pbohr p{margin:0;font-size:13px;line-height:1.45;color:#C6C5B9}.ef-pbohr svg{flex:none}
.ef-plg{margin:8px 0}
.ef-pctl{display:grid;grid-template-columns:minmax(220px,1fr) minmax(0,1.4fr);gap:18px;align-items:start;margin-top:6px}
.ef-pq{max-width:560px;margin:0 auto;text-align:center}.ef-pq .ef-btns{justify-content:center}.ef-pq h3{margin:14px 0 12px;font-size:20px}
.ef-ptile.ef-pbig{width:130px;height:130px;margin:6px auto 0}.ef-ptile.ef-pbig b{font-size:60px}
.ef-pin{display:flex;gap:8px;justify-content:center}.ef-root .ef-pin input{flex:1;max-width:340px;font:700 20px var(--f-body,system-ui,sans-serif);padding:9px 12px;background:#1B1C1F;border:2px solid #62929E;outline:0}.ef-root .ef-pin input:focus{border-color:#ED6A5E}
.ef-pfb{margin:14px auto 4px;padding:10px 12px;border-left:4px solid #4A5A5B;background:#33403F;display:flex;flex-direction:column;gap:4px;text-align:left}
.ef-pfb.ef-vg{border-left-color:#7FC8D4}.ef-pfb.ef-vg>b{color:#7FC8D4}.ef-pfb.ef-vh{border-left-color:#C6C5B9}.ef-pfb.ef-vb{border-left-color:#ED6A5E}.ef-pfb.ef-vb>b{color:#ED6A5E}
.ef-dots i.ef-half{background:#C6C5B9}
.ef-pmini{display:inline-flex;align-items:center;justify-content:center;width:34px;height:28px;background:var(--c);color:#fff;font-weight:800}
@media (max-width:980px){.ef-pctl{grid-template-columns:1fr}}
/* v0.19.2: Schalenmodelle bauen (Chemie) */
.ef-sset{display:grid;grid-template-columns:220px minmax(0,1fr);gap:18px;align-items:start}.ef-slist{margin:4px 0 12px;padding-left:18px;line-height:1.7}
.ef-sbuild{position:relative;display:flex;gap:12px;align-items:flex-start}.ef-sbig{flex-direction:column;align-items:stretch}.ef-sbig .ef-swork{width:100%}/* v0.21: großes Periodensystem im Steckbrief */.ef-bigpse h4{margin:14px 0 6px}.ef-bscroll{overflow-x:auto;padding-bottom:4px}.ef-bpt{display:grid;grid-template-columns:20px repeat(18,minmax(50px,1fr));grid-template-rows:auto repeat(7,60px) 10px repeat(2,60px);gap:2px;min-width:960px}.ef-bpe{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:2px 2px 3px;background:var(--c);color:#fff;border:1px solid rgba(0,0,0,.25);line-height:1.1;overflow:hidden;user-select:none}.ef-bpe small{position:absolute;left:3px;top:2px;font-size:11px;font-weight:700}.ef-bpe b{font-size:19px;font-weight:800}.ef-bpe span{font-size:8.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.95}.ef-bpe i{font-style:normal;font-size:9.5px;opacity:.9}.ef-bph2{justify-content:center;font-size:11px;font-weight:700}.ef-bgh{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:11px;color:#A9ACB2;padding-bottom:2px}.ef-bgh b{color:#E8E6DF;font-size:12px}.ef-bph{display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#E8E6DF}.ef-blab{display:flex;align-items:center;justify-content:flex-end;padding-right:6px;font-size:11px;color:#A9ACB2}.ef-swork{flex:1;min-width:0}.ef-swork h3{margin:2px 0 8px}
.ef-sarea{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:start}
.ef-ssvg{background:#2A3534;border:1px solid #44514F;display:flex;justify-content:center;padding:6px}
.ef-shit{stroke:transparent;cursor:pointer;pointer-events:stroke}.ef-shit:hover{stroke:rgba(237,106,94,.18)}
.ef-sctl h4{margin:4px 0 4px}.ef-srow{display:grid;grid-template-columns:1fr 30px 38px 30px;align-items:center;gap:4px;margin-bottom:4px;font-size:13px}
.ef-srow b{text-align:center;font-size:16px}.ef-root .ef-srow button{padding:2px 0!important;font-size:16px!important;font-weight:800}.ef-shelp{font-size:12px;margin:8px 0 4px}
.ef-spse{flex:none;width:44px;align-self:stretch}.ef-spse.ef-sopen{position:absolute;right:0;top:0;z-index:6;width:min(390px,70%);max-height:100%;overflow:auto;background:#2E3A39;border:1px solid #62929E;box-shadow:-10px 0 26px rgba(0,0,0,.5);padding:8px;animation:ef-sdraw .2s ease-out}
@keyframes ef-sdraw{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
.ef-root .ef-stab{writing-mode:vertical-rl;height:100%;min-height:200px;width:40px;padding:10px 0!important;font-weight:800}
.ef-shead{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px}.ef-root .ef-shead button{padding:2px 9px!important}
.ef-smini{grid-template-columns:repeat(18,minmax(0,1fr));grid-template-rows:repeat(7,24px) 4px repeat(2,24px);gap:1px}
.ef-smini .ef-pe small{display:none}.ef-smini .ef-pe b{font-size:10px}.ef-root .ef-smini .ef-pe:hover{transform:scale(1.6)}
.ef-sfact{font-size:13px;margin-top:8px;line-height:1.45}
.ef-sfb{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:14px;margin-top:10px;background:#33403F;padding:10px;border:1px solid #44514F}
.ef-sfl>div{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;padding:3px 0;font-size:13px}.ef-sfl b{white-space:nowrap}.ef-sfl i{font-style:normal;font-weight:800}
.ef-sfl .ef-vg i{color:#7FC8D4}.ef-sfl .ef-vb i,.ef-sfl .ef-vb small{color:#ED6A5E}.ef-sgot{margin:6px 0 0;font-weight:800}.ef-scmp{text-align:center}.ef-scmp small{color:#A9ACB2;font-weight:700}
.ef-sdone{display:grid;grid-template-columns:40px 1fr auto 50px;gap:10px;align-items:center;background:#33403F;border-left:4px solid #4A5A5B;padding:6px 10px}
.ef-sdone.ef-vg{border-left-color:#7FC8D4}.ef-sdone.ef-vh{border-left-color:#C6C5B9}.ef-sdone.ef-vb{border-left-color:#ED6A5E}.ef-sdone b{color:#fff}
.ef-sicons{display:flex;gap:4px}.ef-sicons i{font-style:normal;font-weight:800;width:20px;text-align:center}.ef-sicons .ef-ok{color:#7FC8D4}.ef-sicons .ef-no{color:#ED6A5E}.ef-sdone .ef-vp{text-align:right}
@media (max-width:700px){.ef-sfb{grid-template-columns:1fr}}
.ef-srow.ef-slock b{color:#A9ACB2}.ef-srow.ef-slock button{opacity:.35}
.ef-subj button{position:relative}.ef-subj button .ef-bban em{display:none}.ef-subj button .ef-bban{position:absolute;top:0;right:0;margin:0!important;padding:2px 7px!important;align-self:auto;display:flex;justify-content:space-between;gap:6px;margin-top:7px;padding:3px 6px;background:#ED6A5E;color:#1B1C1F;font-size:11px;font-weight:800}
.ef-subj button .ef-bban{flex-wrap:wrap}.ef-bban b,.ef-bban em{white-space:nowrap}.ef-bban b{font-size:11px!important}.ef-bban em{font-style:normal;font-variant-numeric:tabular-nums}
.ef-bbar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;margin:0 0 10px;padding:7px 10px;background:#ED6A5E;color:#1B1C1F;font-size:13px}
.ef-bbar em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}
.ef-ebon{color:#ED6A5E!important}
.ef-tset{max-width:640px}
.ef-tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.ef-tf{display:flex;flex-direction:column;gap:3px;background:#33403F;border:1px solid #44514F;padding:7px 8px}
.ef-tf label{font-size:12px;font-weight:700;color:#C6C5B9}
.ef-tf input{width:100%;box-sizing:border-box;font-size:17px;font-weight:800;padding:4px 6px}
.ef-tf.ef-vg{border-color:#62929E}.ef-tf.ef-vb{border-color:#ED6A5E}
.ef-tfr{min-height:14px;font-size:12px;font-weight:800}.ef-tf.ef-vg .ef-tfr{color:#7FC8D4}.ef-tf.ef-vb .ef-tfr{color:#ED6A5E}
.ef-thg{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.ef-thg button{padding:3px 0!important;font-size:12px!important;font-weight:800}
.ef-thg button.ef-vsel{background:#62929E;border-color:#62929E;color:#1B1C1F}
.ef-tdone{max-width:460px;margin:10px auto;text-align:left}
.ef-kmaps{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-bottom:10px}
.ef-kmaps button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:8px 10px}
.ef-kmaps button small{color:#A9ACB2;font-weight:600}
.ef-kmaps button.ef-vsel{border-color:#ED6A5E;background:#3A4746}
.ef-khint{margin:2px 0 6px}
.ef-kq{display:flex;flex-direction:column;height:100%;min-height:340px}
.ef-kq .ef-lhead h2{margin-bottom:0}
.ef-kwrap{position:relative;flex:1;min-height:240px;background:#26302F;border:1px solid #44514F;user-select:none}
.ef-ksvg{position:absolute;inset:0;display:block;width:100%;height:100%}
.ef-ksvg path{fill:#3E4C4B;stroke:#62929E;stroke-width:.7px;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.ef-ksvg path:not([data-ld]){fill:#323C3C}
.ef-ksvg path.ef-kt{fill:#ED6A5E;cursor:pointer;animation:ef-kpulse 1.1s ease-in-out infinite}
.ef-ksvg path.ef-kcur{fill:#C6C5B9}
.ef-klupe{position:absolute;width:230px;height:230px;border-radius:50%;overflow:hidden;border:3px solid #ECEAE4;box-shadow:0 8px 26px rgba(0,0,0,.55);background:#26302F;pointer-events:none;z-index:4}
.ef-klsvg{display:block;width:100%;height:100%}.ef-klsvg path{fill:#3E4C4B;stroke:#62929E;stroke-width:.8px;vector-effect:non-scaling-stroke;stroke-linejoin:round}.ef-klsvg path:not([data-ld]){fill:#323C3C}.ef-klsvg path.ef-kt{fill:#ED6A5E}.ef-klsvg path.ef-kcur{fill:#C6C5B9}
.ef-klsvg path.ef-kok{fill:#62929E}.ef-klsvg path.ef-khalf{fill:#8E8C6E}.ef-klsvg path.ef-kno{fill:#7E3F38}.ef-klsvg .ef-khit{fill:transparent;stroke:none}.ef-klsvg circle.ef-kr{fill:none;stroke:#ED6A5E;stroke-width:1.5px;vector-effect:non-scaling-stroke}
.ef-klupe>i{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;background:linear-gradient(#ECEAE4,#ECEAE4) center/2px 100% no-repeat,linear-gradient(#ECEAE4,#ECEAE4) center/100% 2px no-repeat;opacity:.85}
.ef-klupe>b{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font-size:11px;font-weight:800;color:#fff;background:rgba(27,28,31,.75);padding:1px 6px}
.ef-klon{cursor:crosshair}.ef-klegend{position:absolute;left:8px;bottom:8px;display:flex;align-items:center;gap:7px;padding:5px 9px;background:rgba(27,28,31,.82);border:1px solid #4A6D7C;color:#ECEAE4;font-size:12px;font-weight:700;pointer-events:none;z-index:3}.ef-klegend svg{color:#7FC8D4;flex:none}
.ef-ksvg path.ef-kok{fill:#62929E}.ef-ksvg path.ef-khalf{fill:#8E8C6E}.ef-ksvg path.ef-kno{fill:#7E3F38}
@keyframes ef-kpulse{0%,100%{fill:#ED6A5E}50%{fill:#6B3732}}
.ef-kr{fill:none;stroke:#ED6A5E;stroke-width:2px;vector-effect:non-scaling-stroke;transform-box:fill-box;transform-origin:center}
.ef-krp{animation:ef-kring 1.1s ease-in-out infinite}
@keyframes ef-kring{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.6);opacity:.45}}
.ef-khit{fill:transparent;cursor:pointer}
.ef-kpop{position:absolute;z-index:5;width:250px;background:#2E3A39;border:1px solid #ED6A5E;box-shadow:0 8px 24px rgba(0,0,0,.5)}
.ef-kdrag{display:flex;align-items:center;gap:6px;padding:5px 6px 5px 8px;background:#475657;font-size:12px;font-weight:800;cursor:move;touch-action:none}
.ef-kdrag span{color:#A9ACB2}.ef-kdrag button{margin-left:auto;padding:0 6px!important;font-size:14px!important}
.ef-kin{display:flex;gap:4px;padding:8px}
.ef-kin input{flex:1;min-width:0;font-size:15px;font-weight:700;padding:5px 7px}
.ef-kin input.ef-half{border-color:#C6C5B9;color:#C6C5B9}
#ef-kfb{padding:0 8px}#ef-kfb p{margin:0 0 6px;font-weight:700;font-size:13px}#ef-kfb .ef-btns{margin:0 0 8px}
.ef-khalft{color:#C6C5B9}
.ef-kdone{max-width:520px}
.ef-lbody{position:relative}
.ef-pinfo.ef-win{z-index:8}
.ef-wbar{display:flex;align-items:center;gap:6px;margin:-12px -12px 10px;padding:4px 5px 4px 9px;background:#475657;font-size:12px;font-weight:800;color:#ECEAE4;cursor:move;touch-action:none;user-select:none}
.ef-wbar>span{color:#A9ACB2}.ef-wbar button{padding:1px 8px!important;font-size:12px!important}.ef-wbar button:last-child{margin-left:auto;font-size:15px!important}
.ef-wbar button+button{margin-left:auto}
#ef-sfloat{width:300px}
#ef-sfloat .ef-pcard{padding-right:0}
.ef-hunger{position:absolute;left:16px;top:52px;display:grid;grid-template-columns:auto 170px auto;align-items:center;gap:9px;background:rgba(22,23,26,.72);border-left:4px solid #E8C66A;padding:7px 12px;pointer-events:none;z-index:11}
.ef-hunger span{font-weight:800;font-size:13px;color:#ECEAE4;letter-spacing:.04em;min-width:42px}
.ef-hunger i{display:block;height:10px;background:#2A2C30;border:1px solid #44474D;overflow:hidden}.ef-hunger i b{display:block;height:100%;width:0;background:#E8C66A;transition:width .4s linear}
.ef-hunger em{font-style:normal;font-weight:800;font-size:12px;color:#C6C5B9;min-width:42px;font-variant-numeric:tabular-nums}
.ef-hunger.ef-low{border-left-color:#ED6A5E}.ef-hunger.ef-low i b{background:#ED6A5E;animation:ef-fglow 1.2s ease-in-out infinite}.ef-hunger.ef-low em{color:#ED6A5E}
.ef-hud .ef-where{top:90px!important}
.ef-dimhud .ef-hunger{opacity:.9}
.ef-faint{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1.2s ease;z-index:30;display:flex;align-items:center;justify-content:center;pointer-events:none}
.ef-faint.ef-on{opacity:1;pointer-events:auto}.ef-faint p{color:#C6C5B9;font-size:18px;font-weight:700}
.ef-makler button[disabled]{opacity:.45;cursor:default}
.ef-loadmap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#111214;color:#C6C5B9;font-size:15px;z-index:40}
/* v0.22: Minispiele (Kopfrechen-Kette, Fehler-Detektiv, Mi familia, Tierklassen, Phänomene, Zeitstrahl) */
.ef-root .ef-gset em,.ef-root .ef-fe em,.ef-root .ef-mf em,.ef-root .ef-zs em,.ef-root .ef-kk em{font-style:normal}
.ef-kk{display:flex;justify-content:center;margin-top:6px}
.ef-kkcard{min-width:320px;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#33403F;border:3px solid #4A5A5B;padding:18px 26px}
.ef-kkcard small{color:#A9ACB2;font-weight:800;font-size:13px;letter-spacing:.04em}.ef-kkcard>b{font:800 76px var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums;line-height:1}
.ef-kkcard[data-k]>b{animation:ef-kkin .18s ease-out}.ef-kkstart{border-color:#62929E}.ef-kkstart>b{color:#7FC8D4}.ef-kkask{border-color:#ED6A5E;min-height:0}
@keyframes ef-kkin{from{transform:scale(.82);opacity:.2}to{transform:scale(1);opacity:1}}
.ef-kkway{display:flex;flex-wrap:wrap;gap:4px 8px;justify-content:center;margin:6px auto 0;max-width:640px;font-variant-numeric:tabular-nums}.ef-kkway span{background:#33403F;padding:4px 8px}.ef-kkway b{color:#fff}
.ef-mcx{max-width:680px;margin:0 auto}.ef-mcxq{background:#33403F;border-left:4px solid #62929E;padding:14px 16px;margin-bottom:12px}.ef-mcxq small{display:block;color:#A9ACB2;font-weight:800;font-size:12px;letter-spacing:.04em;margin-bottom:4px}
.ef-mcxq p{margin:0;font:800 22px/1.3 var(--f-display,system-ui,sans-serif);color:#fff}.ef-mcxsub{margin-top:8px;color:#C6C5B9;font-size:14px;font-weight:600}
.ef-tk .ef-mc{grid-template-columns:repeat(5,1fr)}.ef-tk .ef-mc button{text-align:center}.ef-tk .ef-mc kbd{display:block;width:auto;margin-bottom:2px}.ef-tk .ef-mcxq p{font-size:30px}
.ef-ph .ef-mc{grid-template-columns:1fr}.ef-fo .ef-mc{grid-template-columns:1fr}.ef-fo .ef-mc button{font:700 18px/1.35 "Cambria Math","STIX Two Math","Times New Roman",serif;letter-spacing:.01em}
.ef-mcxe{margin-top:12px;background:#33403F;border-left:4px solid #4A5A5B;padding:10px 14px;line-height:1.45}.ef-mcxe.ef-vg{border-left-color:#7FC8D4}.ef-mcxe.ef-vg b{color:#7FC8D4}.ef-mcxe.ef-vb{border-left-color:#ED6A5E}.ef-mcxe.ef-vb b{color:#ED6A5E}
.ef-mcx .ef-btns{justify-content:center}.ef-root .ef-mcx .ef-mc button:disabled{opacity:.5}.ef-root .ef-mcx .ef-mc button.ef-good:disabled,.ef-root .ef-mcx .ef-mc button.ef-bad:disabled{opacity:1}
.ef-fe{display:flex;flex-direction:column;gap:8px;max-width:820px;margin:4px auto 0}
.ef-fesatz{display:grid;grid-template-columns:26px 1fr;gap:2px 8px;align-items:baseline;background:#33403F;border:1px solid #4A5A5B;border-left:4px solid #4A5A5B;padding:9px 12px}
.ef-fesatz>i{font-style:normal;color:#8A8E96;font-weight:800}.ef-fesatz p{margin:0;font-size:19px;line-height:1.9;color:#ECEAE4}.ef-fesatz small{grid-column:2;font-size:12px;font-weight:700;color:#A9ACB2}
.ef-fesatz.ef-vg{border-left-color:#7FC8D4}.ef-fesatz.ef-vm{border-left-color:#C6C5B9}.ef-fesatz.ef-vb{border-left-color:#ED6A5E}
.ef-root .ef-few{font:inherit!important;color:inherit;background:transparent;border:0;border-bottom:2px solid transparent;padding:0 1px!important;line-height:1.3}
.ef-root .ef-few:hover:not(:disabled){border-bottom-color:#62929E;background:rgba(98,146,158,.18)}.ef-root .ef-few:disabled{opacity:1}
.ef-root .ef-few.ef-fef{color:#fff}.ef-few s{color:#ED6A5E}.ef-few.ef-fef b{color:#7FC8D4}.ef-root .ef-few.ef-fex{border-bottom-color:#ED6A5E}.ef-few em{color:#ED6A5E;font-weight:700}
.ef-root .ef-fein{font:700 18px var(--f-body,system-ui,sans-serif)!important;padding:1px 6px!important;background:#1B1C1F;border:2px solid #ED6A5E;color:#fff;outline:0;width:auto!important}
.ef-feon{display:inline-flex;align-items:center;gap:2px}.ef-root .ef-fexx{padding:0 6px!important;font-size:14px!important;line-height:1.6;background:#ED6A5E!important;color:#fff!important;border:0!important}
.ef-femulti p{font-size:18px;line-height:2}.ef-feart{text-decoration:none;font-size:11px;font-weight:800;color:#1B1C1F;background:#C6C5B9;padding:0 4px;margin-left:2px;vertical-align:2px}
.ef-ztwrap{overflow-x:auto}.ef-zt{width:100%;border-collapse:collapse;font-size:14px}.ef-zt th,.ef-zt td{border:1px solid #3E4B4C;padding:6px 7px;text-align:left;vertical-align:middle}
.ef-zt thead th{background:#4A6D7C;color:#fff;font-size:13px;font-weight:800}.ef-zt thead th small{display:block;font-size:10.5px;font-weight:600;color:#D6E4E8;margin-top:2px}.ef-zt tbody th{white-space:nowrap;font-weight:600;color:#C6C5B9;background:#2A3133}.ef-zt tbody th b{color:#fff}
.ef-zt input{width:100%;min-width:110px;padding:5px 6px;background:#1F2125;border:1px solid #44474D;color:#fff;font:inherit}.ef-zt input:focus{border-color:#62929E;outline:none}
.ef-ztgiv{background:#3C4A3F;color:#E3EED8;font-weight:800}.ef-ztok{background:rgba(127,163,107,.22);color:#CFE6C2}.ef-ztno{background:rgba(237,106,94,.16)}.ef-ztno s{color:#D99089}.ef-ztno b{color:#fff}.ef-ztres{margin:8px 0 0}
.ef-fe~.ef-btns,.ef-mf~.ef-btns,.ef-zs~.ef-btns{justify-content:center}
.ef-mf{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.ef-mftree{position:relative;height:340px;background:#2E3A39;border:1px solid #4A5A5B}
.ef-mflin{position:absolute;inset:0;width:100%;height:100%}.ef-mflin line{stroke:#62929E;stroke-width:2px;vector-effect:non-scaling-stroke}
.ef-root .ef-mfp{position:absolute;transform:translate(-50%,-50%);width:20%;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;background:#33403F;border:2px dashed #8A8E96;padding:4px!important}
.ef-mfp small{color:#A9ACB2;font-size:11px;font-weight:800}.ef-mfp b{font-size:15px;color:#fff}.ef-mfp em{font-size:12px;color:#7FC8D4;font-weight:800}
.ef-root .ef-mfp.ef-mffix{border-style:solid;border-color:#4A6D7C;background:#3B4A4A;opacity:1}.ef-root .ef-mfp.ef-mfset{border-style:solid;border-color:#C6C5B9}.ef-root .ef-mfp.ef-mfaim:not(.ef-mffix){border-color:#ED6A5E}
.ef-root .ef-mfp.ef-vg{border:2px solid #7FC8D4;opacity:1}.ef-root .ef-mfp.ef-vb{border:2px solid #ED6A5E;opacity:1}.ef-mfp.ef-vb b{color:#ED6A5E;text-decoration:line-through}
.ef-mfside h4{margin:0 0 6px;font-size:13px;color:#A9ACB2}.ef-mfside ol{margin:0 0 10px;padding-left:20px;line-height:1.5;font-size:15px}.ef-mfside li{margin-bottom:2px}
.ef-mfpool{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.ef-root .ef-mfn{font-size:15px!important;padding:7px 12px!important;background:#33403F}.ef-root .ef-mfn.ef-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}.ef-root .ef-mfn.ef-mfused{opacity:.35}
.ef-mfgl{display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;font-size:11px;line-height:1.35;color:#A9ACB2}.ef-mfgl h4{grid-column:1/-1}.ef-mfgl b{color:#ECEAE4}
.ef-zs{max-width:900px;margin:0 auto}.ef-zsaxis{display:flex;justify-content:space-between;font-size:12px;font-weight:800;color:#A9ACB2;border-bottom:3px solid #62929E;padding-bottom:4px;margin-bottom:8px}
.ef-zsrow{display:grid;gap:6px}.ef-root .ef-zsslot{min-height:96px;display:flex;align-items:stretch;justify-content:center;background:#2E3A39;border:2px dashed #4A5A5B;padding:0!important}
.ef-root button.ef-zsslot{align-items:center}.ef-zsslot>i{font-style:normal;font:800 22px var(--f-display,system-ui,sans-serif);color:#4A5A5B}.ef-root .ef-zsslot.ef-mfaim{border-color:#ED6A5E}
.ef-zsslot.ef-zsfull{border-style:solid;border-color:#C6C5B9}.ef-zsslot.ef-vg{border-color:#7FC8D4}.ef-zsslot.ef-vb{border:2px solid #ED6A5E}
.ef-root .ef-zscard{display:flex;flex-direction:column;justify-content:center;gap:4px;width:100%;min-height:92px;background:#33403F;font-size:13px!important;line-height:1.3;text-align:center;padding:8px!important}
.ef-root .ef-zscard:disabled{opacity:1}.ef-zscard b{color:#7FC8D4;font-size:13px}.ef-vb .ef-zscard b{color:#ED6A5E}
.ef-zspool{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:14px}.ef-root .ef-zscard.ef-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.ef-zstime{font-variant-numeric:tabular-nums;font-weight:800;color:#fff}.ef-zstime.ef-bad{color:#ED6A5E}
.ef-zsord{margin:6px 0 0;padding-left:22px;line-height:1.6}.ef-zsord b{color:#7FC8D4;margin-right:6px}
@media (max-width:720px){.ef-mf{grid-template-columns:1fr}.ef-tk .ef-mc{grid-template-columns:1fr 1fr}}
/* v0.23: Mathe-Übungen (Aufgaben mit Feldern, Term-Waage, Winkel, Symmetrie) */
.ef-af{max-width:820px;margin:0 auto}.ef-afrc{position:relative}.ef-rcbtn{float:right;display:inline-flex;align-items:center;gap:6px;padding:4px 10px!important;font-size:12px!important}.ef-rcbtn[aria-pressed=true]{background:#62929E!important;color:#fff!important}
.ef-rc{position:absolute;z-index:20;width:232px;background:#24282C;border:1px solid #62929E;box-shadow:0 10px 30px rgba(0,0,0,.45);user-select:none}.ef-rchead{display:flex;align-items:center;justify-content:space-between;padding:5px 6px 5px 10px;background:#4A6D7C;cursor:move;touch-action:none}.ef-rchead b{font-size:12px;color:#fff}.ef-rchead button{padding:0 8px!important;background:none!important;border:0!important;color:#fff!important;font-size:16px!important}
.ef-rcdisp{padding:8px 10px;background:#171A1C;text-align:right;min-height:52px;display:flex;flex-direction:column;justify-content:flex-end}.ef-rcdisp small{color:#A9ACB2;font-size:11px;min-height:14px;word-break:break-all}.ef-rcdisp span{font:800 22px var(--f-display,system-ui,sans-serif);color:#fff;word-break:break-all;font-variant-numeric:tabular-nums}
.ef-rckeys{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:6px}.ef-rckeys button{padding:9px 0!important;font:700 15px var(--f-body,system-ui,sans-serif)!important;min-width:0}.ef-rckeys .ef-rcop{background:#3A4446!important}.ef-rckeys .ef-rcc{color:#ED6A5E!important}.ef-rckeys .ef-rceq{grid-column:span 2;background:#ED6A5E!important;color:#fff!important}.ef-rckeys .ef-rcput{grid-column:span 2;font-size:12px!important}.ef-afk{display:block;color:#A9ACB2;font-weight:800;font-size:12px;letter-spacing:.04em;margin-bottom:2px}.ef-afq{margin:0 0 12px;font:800 20px/1.3 var(--f-display,system-ui,sans-serif);color:#fff}
.ef-afbody{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}.ef-afbild{flex:0 1 auto;max-width:100%;overflow-x:auto}.ef-affs{flex:1 1 240px;display:flex;flex-direction:column;gap:10px;min-width:220px}
.ef-aff{background:#33403F;border-left:4px solid #4A5A5B;padding:8px 12px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.ef-aff label{font-weight:800;font-size:14px;color:#C6C5B9;min-width:70px}
.ef-root .ef-aff input{width:130px!important;font:700 18px var(--f-body,system-ui,sans-serif)!important;padding:6px 8px!important;background:#1B1C1F;border:2px solid #4A5A5B;color:#fff;outline:0}.ef-root .ef-aff input:focus{border-color:#62929E}
.ef-aff>span{color:#A9ACB2;font-weight:700}.ef-aff em{flex-basis:100%;font-style:normal;font-size:13px;font-weight:800;color:#7FC8D4}.ef-aff.ef-vg{border-left-color:#7FC8D4}.ef-aff.ef-vb{border-left-color:#ED6A5E}
.ef-affw{flex-direction:column;align-items:stretch}.ef-afw{display:flex;flex-wrap:wrap;gap:6px}.ef-root .ef-afw button{flex:1 1 auto;font-size:14px!important;padding:8px 10px!important;background:#2B3534}
.ef-root .ef-afw button.ef-on{background:#4A6D7C;border-color:#62929E;color:#fff}.ef-root .ef-afw button.ef-good{border-color:#7FC8D4;color:#7FC8D4;opacity:1}.ef-root .ef-afw button.ef-bad{border-color:#ED6A5E;color:#ED6A5E;opacity:1}.ef-root .ef-afw button:disabled{opacity:.5}
.ef-af .ef-btns{justify-content:center}.ef-afnach{margin-top:10px}.ef-afwt .ef-affs{flex-direction:row;flex-wrap:wrap}.ef-afwt .ef-aff{flex:1 1 130px}.ef-afwt .ef-affw{flex-basis:100%}.ef-afwt .ef-aff label{min-width:0}.ef-root .ef-afwt .ef-aff input{width:90px!important}
.ef-wt{border-collapse:collapse;font-variant-numeric:tabular-nums}.ef-wt th,.ef-wt td{border:1px solid #4A5A5B;padding:8px 12px;text-align:center;font-size:16px}.ef-wt th{background:#33403F;color:#C6C5B9;font-size:13px;text-align:left;max-width:150px}.ef-wt td{background:#2B3534;color:#fff;min-width:46px;font-weight:700}.ef-wt td.ef-tgap{background:#ED6A5E;color:#fff;font-weight:800}
.ef-tag{position:relative;width:220px;background:#ECEAE4;color:#1B1C1F;padding:16px 18px 18px;display:flex;flex-direction:column;gap:4px;clip-path:polygon(14% 0,100% 0,100% 100%,14% 100%,0 50%)}
.ef-tag b{font-size:16px;padding-left:16px}.ef-tag s{font-size:16px;color:#6B6E74;padding-left:16px}.ef-tag i{position:absolute;right:10px;top:10px;font-style:normal;background:#ED6A5E;color:#fff;font-weight:800;padding:3px 7px;font-size:14px}.ef-tag span{font:800 30px var(--f-display,system-ui,sans-serif);padding-left:16px;color:#1B1C1F}
.ef-fl{display:block;max-width:100%;height:auto}.ef-flg line{stroke:#3E4B4C;stroke-width:1}.ef-flf{fill:rgba(98,146,158,.35);stroke:#7FC8D4;stroke-width:2.5}.ef-flt{fill:#ECEAE4;font:700 13px var(--f-body,system-ui,sans-serif);text-anchor:middle}.ef-flt.ef-fll{text-anchor:start}.ef-flt.ef-flr{text-anchor:end}.ef-flh{stroke:#ED6A5E;stroke-width:2;stroke-dasharray:5 4}
.ef-rad{display:block}.ef-two{display:flex;gap:14px}.ef-two>div{display:flex;flex-direction:column;align-items:center}.ef-two b{color:#C6C5B9}.ef-wrow{display:flex;gap:8px;flex-wrap:wrap;max-width:200px}
.ef-karten{display:grid;grid-template-columns:repeat(5,34px);gap:4px}.ef-karten span{background:#ECEAE4;color:#1B1C1F;font-weight:800;text-align:center;padding:6px 0;font-size:14px}
.ef-sym{display:block;background:#2E3A39;border:1px solid #4A5A5B}.ef-symf{fill:#62929E;stroke:#ECEAE4;stroke-width:.06}polygon.ef-symf{stroke-width:1}.ef-symg{fill:rgba(237,106,94,.55)}.ef-symbad .ef-symg{fill:rgba(237,106,94,.75)}
.ef-symax{stroke:#E3C567;stroke-dasharray:3 2;vector-effect:non-scaling-stroke;stroke-width:2px!important}.ef-symc{fill:#E3C567}
.ef-symflip{transform-box:view-box;animation:ef-symflip 2.6s ease-in-out infinite}.ef-symrot{transform-box:view-box;animation:ef-symrot 2.6s ease-in-out infinite}
@keyframes ef-symflip{0%,15%{transform:scaleY(1)}50%,85%{transform:scaleY(-1)}100%{transform:scaleY(1)}}@keyframes ef-symrot{0%,15%{transform:rotate(0)}50%,85%{transform:rotate(180deg)}100%{transform:rotate(360deg)}}
.ef-symn{display:flex;gap:14px;flex-wrap:wrap}.ef-symn figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px}.ef-symn figcaption{font-size:12px;font-weight:800;color:#C6C5B9}
.ef-tw{max-width:820px;margin:0 auto}.ef-tweq{text-align:center;font:800 32px var(--f-display,system-ui,sans-serif);color:#fff;margin-bottom:6px;font-variant-numeric:tabular-nums}
.ef-tww{position:relative;height:150px;max-width:620px;margin:0 auto 10px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 10px}
.ef-twpan{position:relative;z-index:2;width:44%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100px;margin-bottom:46px}
.ef-twpan>i{display:block;width:100%;height:6px;background:#C6C5B9}.ef-twitems{display:flex;flex-wrap:wrap-reverse;justify-content:center;align-items:flex-end;gap:3px;padding:0 6px 3px;max-height:96px;overflow:hidden}
.ef-twbeam{position:absolute;left:8%;right:8%;bottom:46px;height:4px;background:#8A8E96;z-index:1}.ef-twpost{position:absolute;left:50%;bottom:0;width:10px;height:48px;margin-left:-5px;background:#8A8E96}.ef-twpost:after{content:"";position:absolute;left:-22px;bottom:0;width:54px;height:8px;background:#8A8E96}
.ef-twx{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;background:#4A6D7C;border:2px solid #7FC8D4;color:#fff;font-weight:800;font-size:15px}.ef-twx.ef-twbig,.ef-twn.ef-twbig{width:auto;padding:0 8px}
.ef-tw10{display:inline-flex;align-items:center;justify-content:center;width:34px;height:24px;background:#E3C567;color:#1B1C1F;font-weight:800;font-size:12px}.ef-tw10:not(:empty){width:auto;min-width:34px;padding:0 5px}
.ef-tw1{display:inline-block;width:14px;height:14px;background:#E3C567}.ef-twn{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;background:#ED6A5E;color:#fff;font-weight:800;font-size:10px}
.ef-twrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:14px;align-items:start}.ef-twhist{margin:0;padding:8px 12px 8px 30px;background:#2B3534;font-variant-numeric:tabular-nums;max-height:200px;overflow:auto}
.ef-twhist li{color:#A9ACB2;line-height:1.7}.ef-twhist li b{font-weight:700}.ef-twhist li span{margin-left:10px;color:#ED6A5E;font-weight:800}.ef-twhist li.ef-twnow b{color:#fff}
.ef-twops{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.ef-root .ef-twops>button:not(.ef-pri){width:44px;font:800 20px var(--f-body,system-ui,sans-serif)!important;padding:6px 0!important;background:#33403F}.ef-root .ef-twops>button.ef-on{background:#ED6A5E;border-color:#ED6A5E;color:#fff}
.ef-root #ef-twin{width:90px!important;font:700 20px var(--f-body,system-ui,sans-serif)!important;padding:6px 8px!important;background:#1B1C1F;border:2px solid #62929E;color:#fff;outline:0}.ef-twctl .ef-btns{justify-content:flex-start;margin-top:8px}.ef-twctl p{margin:0 0 8px}
.ef-twres{background:#33403F;border-left:4px solid #4A5A5B;padding:10px 14px}.ef-twres.ef-vg{border-left-color:#7FC8D4}.ef-twres.ef-vm{border-left-color:#C6C5B9}.ef-twres.ef-vb{border-left-color:#ED6A5E}.ef-twres b{font-size:18px;color:#fff}.ef-twres p{margin:6px 0 0;color:#C6C5B9}.ef-twres pre{margin:4px 0 0;font:600 14px/1.6 var(--f-body,system-ui,sans-serif);color:#ECEAE4;white-space:pre-wrap}
.ef-tw>.ef-btns{justify-content:center}
.ef-wkbox{max-width:620px;margin:0 auto;display:flex;flex-direction:column;align-items:center}.ef-wkt{margin:0 0 2px;font:800 26px var(--f-display,system-ui,sans-serif);color:#fff}
.ef-wk{display:block;max-width:100%;height:auto;touch-action:none;cursor:pointer;user-select:none}.ef-wkprot{fill:rgba(198,197,185,.08);stroke:#4A5A5B;stroke-width:1}.ef-wktick{stroke:#8A8E96;stroke-width:1.2}.ef-wknum{fill:#A9ACB2;font:700 11px var(--f-body,system-ui,sans-serif);text-anchor:middle}
.ef-wkarc{fill:rgba(237,106,94,.25);stroke:#ED6A5E;stroke-width:1.5}.ef-wkarcz{fill:none;stroke:#7FC8D4;stroke-width:2;stroke-dasharray:4 3}.ef-wkz{stroke:#7FC8D4;stroke-width:3;stroke-dasharray:8 5}
.ef-wkfix{stroke:#ECEAE4;stroke-width:4}.ef-wkarm{stroke:#ED6A5E;stroke-width:4}.ef-wkknob{fill:#ED6A5E;stroke:#fff;stroke-width:2}.ef-wkv{fill:#ECEAE4}.ef-wkread{fill:#fff;font:800 26px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.ef-gdbox{max-width:760px}.ef-gdbox .ef-wkt{font-size:21px}.ef-gdbox>.ef-dim{margin:6px 0 0;font-size:12px}.ef-wkt small{font-size:14px;color:#A9ACB2;font-weight:700;margin-left:6px}
.ef-gdsvg{display:block;width:100%;height:min(42vh,440px);background:#F4F2EC;touch-action:none;user-select:none}.ef-gdfig{fill:rgba(98,146,158,.12);stroke:#2B2E30;stroke-width:2;stroke-linejoin:miter}
.ef-gdarc{fill:rgba(237,106,94,.28);stroke:#ED6A5E;stroke-width:2}.ef-gdal{fill:#C4483C;font:800 20px var(--f-display,system-ui,sans-serif);text-anchor:middle}.ef-gdsol{fill:#1F6F82;font:800 16px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.ef-gdarc2{fill:none;stroke:#1F6F82;stroke-width:2.5}.ef-gdsolb{fill:#F4F2EC;stroke:#1F6F82;stroke-width:1.5}.ef-gdpt{fill:#2B2E30}.ef-gdlab{fill:#2B2E30;font:800 15px var(--f-display,system-ui,sans-serif);text-anchor:middle}
.ef-gd{cursor:grab}.ef-gd.ef-gdgrab{cursor:grabbing}.ef-gdbody{fill:rgba(210,226,230,.62);stroke:#4A6D7C;stroke-width:1.5}.ef-gdhole{fill:#F4F2EC;fill-opacity:.55;stroke:#4A6D7C;stroke-width:1}
.ef-gdt{stroke:#2B3A40;stroke-width:.8}.ef-gdtb{stroke-width:1.3}.ef-gdn{fill:#1F2A2E;font:700 9px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}.ef-gdn2{fill:#4A6D7C;font:600 7.5px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}
.ef-gdmm{stroke:#2B3A40;stroke-width:.8}.ef-gdcm{fill:#2B3A40;font:600 8px var(--f-body,system-ui,sans-serif);text-anchor:middle;pointer-events:none}.ef-gd0{stroke:#ED6A5E;stroke-width:1.5}.ef-gd0c{fill:none;stroke:#ED6A5E;stroke-width:1.5}
.ef-gdbar{display:flex;align-items:center;gap:6px;align-self:stretch;margin-top:8px}.ef-gdin{display:flex;align-items:center;gap:6px;white-space:nowrap;font:800 18px var(--f-display,system-ui,sans-serif)}.ef-gdin input{width:80px!important;flex:none;padding:6px 8px;font:inherit;text-align:right;background:#1F2125;border:1px solid #44474D;color:#fff}.ef-gdin input:focus{border-color:#62929E;outline:none}.ef-gdin input.ef-bad{border-color:#ED6A5E}
.ef-wkbox .ef-mcxe{align-self:stretch}.ef-wkbox .ef-btns{justify-content:center}
@media (max-width:720px){.ef-twrow{grid-template-columns:1fr}}
/* v0.24: Wohnung einrichten */
.ef-wo{position:absolute;right:16px;top:86px;bottom:96px;width:340px;z-index:7;display:flex;pointer-events:none}
.ef-wobox{pointer-events:auto;background:#1B1C1F;border:1px solid #44474D;padding:14px 16px;display:flex;flex-direction:column;gap:8px;width:100%;max-height:100%;overflow:auto}
.ef-wobox h3{margin:0}.ef-wobox>small{color:#A9ACB2;font-weight:700;margin-top:-6px}.ef-wobox h4{margin:6px 0 0;font-size:14px}
.ef-wolvl{display:flex;align-items:center;gap:8px}.ef-wolvl span{color:#A9ACB2;font-size:13px;font-weight:700}.ef-wolvl b{flex:1;text-align:center}.ef-root .ef-wolvl button,.ef-wolvl button{width:34px;padding:4px 0!important}
.ef-wogrid{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;min-height:80px;padding:6px;background:rgba(74,109,124,.12);border:1px dashed #4A6D7C;align-content:start}
.ef-wogrid p{grid-column:1/-1;margin:4px;font-size:13px}.ef-wogrid.ef-wodrop{border-color:#ED6A5E;background:rgba(237,106,94,.12);cursor:pointer}
.ef-wodroph{grid-column:1/-1;text-align:center;font-weight:800;color:#ED6A5E;font-size:13px;padding:6px 0}
button.ef-slot2.ef-wot{width:auto;height:auto;min-height:72px;flex-direction:column;gap:2px;padding:6px 2px!important;background:rgba(74,109,124,.22);border-color:#4A6D7C;color:#ECEAE4}
.ef-wot svg{width:34px;height:34px}.ef-wot span{font-size:10px;line-height:1.15;font-weight:700;text-align:center;word-break:break-word}.ef-wot b{top:2px;bottom:auto}
.ef-wohold{background:#33403F;border-left:4px solid #ED6A5E;padding:8px 10px;display:flex;flex-direction:column;gap:6px}.ef-wohold>div:first-child{display:flex;align-items:center;gap:8px}.ef-wohold svg{width:32px;height:32px}
.ef-wohold .ef-btns{margin:0;gap:4px;flex-wrap:wrap}.ef-wohold .ef-btns button{padding:5px 8px!important;font-size:12px!important}
.ef-wohelp{font-size:12px;line-height:1.45;margin:0}.ef-wohud .ef-hotbar,.ef-wohud~.ef-hotbar{display:none}
.ef-nav button.ef-navwo{color:#E8C66A}
/* v0.26: Auto-Ersteller, Tank und Tempomat */
.ef-hud .ef-tank{top:14px}.ef-tank i b{transition:width .3s linear}
.ef-cruise{position:absolute;right:28px;bottom:196px;font-weight:800;font-size:14px;color:#7FC8D4;text-shadow:0 1px 4px rgba(0,0,0,.8);background:rgba(22,23,26,.6);padding:3px 8px}.ef-cruise:empty{display:none}
.ef-cons{position:absolute;left:20px;bottom:70px;color:#ECEAE4;font-weight:700;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.8);font-variant-numeric:tabular-nums}
.ef-celist{background:rgba(22,23,26,.95);border:1px solid #2E3035;padding:10px;overflow-y:auto;width:250px}.ef-celist h4{margin:0 0 4px;font-size:13px;color:#A9ACB2}.ef-celist p{font-size:12px;line-height:1.4;margin:6px 0 0}
.ef-cecars{display:flex;flex-direction:column;gap:4px}.ef-cecars button{display:flex;align-items:center;gap:8px;text-align:left;padding:7px 9px!important}.ef-cecars button[aria-pressed="true"]{background:#4A6D7C;border-color:#62929E;color:#fff}
.ef-cecars i{width:14px;height:14px;flex:none;border:1px solid rgba(255,255,255,.4)}.ef-cecars span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.ef-cecars em{font-style:normal;font-size:11px;color:#7FC8D4;flex:none}.ef-root .ef-cecars .ef-celoc{color:#FF5A4C}.ef-celeg{font-size:11px}
.ef-celist .ef-btns{flex-direction:row;flex-wrap:wrap;gap:4px;margin-top:8px}.ef-celist .ef-btns button{flex:1 1 45%;font-size:12px!important;padding:6px 6px!important}
.ef-cepanel{width:340px}.ef-cetabs{margin-left:10px}.ef-cetabs button{min-width:84px}.ef-ceauto em{color:#7FC8D4!important}
.ef-cbpanel h4{margin:12px 0 5px;font-size:12px;color:#A9ACB2;text-transform:none}.ef-cbpanel h4:first-child{margin-top:0}.ef-cbtools{display:grid;grid-template-columns:1fr 1fr;gap:4px}.ef-cbtools button{font-size:12px!important;padding:6px 6px!important;text-align:left}
.ef-cbtools kbd{float:right;font:600 10px var(--f-body,system-ui,sans-serif);color:#8A8E96;border:1px solid #44474D;padding:0 3px;margin-left:4px}.ef-cbmat{margin-top:6px}.ef-cbp{font-size:11.5px;line-height:1.4;margin:6px 0 0}.ef-cbwide{width:100%;margin-top:6px;font-size:12px!important}
.ef-lack{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 8px}.ef-lack button{width:30px;height:30px;padding:0!important;border:2px solid #44474D}.ef-lack button[aria-pressed=true]{border-color:#F2F0EA;outline:2px solid #ED6A5E}.ef-ahdat{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;margin:8px 0}.ef-ahdat div{display:flex;justify-content:space-between;font-size:13px}.ef-ahdat span{color:#A9ACB2}
.ef-sndet{margin:6px 0 2px}.ef-sndet>summary{cursor:pointer;font-size:12px;color:#C6C5B9;padding:3px 0}.ef-sndet .ef-seg{flex-wrap:wrap}.ef-sndet .ef-seg button{font-size:11px!important;padding:4px 5px!important}.ef-snosc .ef-seg{flex-wrap:wrap}
.ef-sncv{width:100%;height:130px;display:block;margin-top:8px;border:1px solid #33363B}.ef-sngrid{display:grid;grid-template-columns:1fr 1fr;gap:4px}.ef-sngrid button{font-size:12px!important;padding:6px!important;text-align:left}.ef-sngrid .ef-cbwide{grid-column:1/-1}.ef-snosc{border-left:4px solid;padding:6px 0 6px 8px;margin:8px 0;background:rgba(255,255,255,.025)}.ef-snosc .ef-seg button{font-size:11px!important;padding:4px 5px!important}.ef-snosc>button{margin-top:4px;font-size:12px}.ef-snplay .ef-btns{display:flex;gap:4px;flex-wrap:wrap}
.ef-cbinfo{font-size:12px;color:#C6C5B9;margin:12px 0 0;line-height:1.5}.ef-dangerl{color:#ED6A5E!important}.ef-cbbox{position:absolute;border:1px dashed #FFA03A;background:rgba(255,160,58,.08);pointer-events:none!important;z-index:5}.ef-cegr{border-top:1px solid #2E3035;padding:6px 0}.ef-cegr summary{cursor:pointer;font-weight:800;font-size:13px;padding:4px 0;color:#ECEAE4;list-style:none}.ef-cegr summary::before{content:"▸ ";color:#ED6A5E}.ef-cegr[open] summary::before{content:"▾ "}
.ef-cegr .ef-row input[type=text]{width:100%;margin-top:4px}.ef-cecol input{width:100%;height:30px;margin-top:4px;padding:0;border:1px solid #44474D;background:none}
.ef-cbsec{border-top:1px solid #2E3035;padding:2px 0}.ef-cbsec>summary{cursor:pointer;font-weight:800;font-size:13px;padding:7px 0 6px;color:#ECEAE4;list-style:none;display:flex;align-items:center;gap:6px;user-select:none}.ef-cbsec>summary::-webkit-details-marker{display:none}
.ef-cbsec>summary::before{content:"▸";color:#62929E;width:10px;transition:transform .12s}.ef-cbsec[open]>summary::before{transform:rotate(90deg)}.ef-cbsec>summary small{font-weight:600;margin-left:auto}.ef-cbsec>summary:hover{color:#fff}.ef-cbsecb{padding:0 0 8px}.ef-cbsecb>h4:first-child{margin-top:2px}
.ef-ftbox{border-left:2px solid #FF4FD8;padding:2px 0 2px 10px;margin:8px 0}.ef-ftbox h4{margin:10px 0 5px;font-size:12px;color:#A9ACB2}.ef-ftwarn{color:#F0A35A}.ef-ftlab{font-size:12px;color:#A9ACB2;align-self:center;padding:0 8px 0 0}
.ef-ptgr{display:grid;grid-template-columns:104px 1fr;gap:6px;align-items:start;margin:4px 0}.ef-ptgr>span{font-size:12px;color:#A9ACB2;padding-top:6px}.ef-ptlist{display:flex;flex-wrap:wrap;gap:4px}.ef-ptlist button{font-size:12px!important;padding:5px 8px!important}.ef-ptlist .ef-ptadd{color:#7FC8D4!important;border-style:dashed!important}
.ef-glon{color:#FFA03A!important;font-weight:800!important;margin-left:auto}.ef-glon+small{margin-left:8px!important}.ef-ptlr{display:flex;justify-content:space-between;font-size:11px;color:#8E9198;margin:-2px 0 4px}
.ef-ceans{position:absolute;right:360px;top:62px;z-index:7;display:flex;flex-direction:column;align-items:flex-end;pointer-events:none}.ef-ceans[hidden]{display:none!important}.ef-ceans>*{pointer-events:auto}
.ef-ceansk{display:flex;align-items:center;gap:8px;padding:8px 12px!important;background:rgba(22,23,26,.92)!important;border:1px solid #44474D!important;color:#fff!important;font-weight:700}.ef-ceansk i{font-style:normal;color:#8E9198}.ef-ceans.ef-auf .ef-ceansk{border-color:#62929E!important}
.ef-ceansb{width:236px;margin-top:4px;padding:10px;background:rgba(22,23,26,.95);border:1px solid #2E3035}.ef-ceansb p{margin:8px 0 0;font-size:11.5px;line-height:1.35}.ef-ceansg{display:grid;grid-template-columns:1fr 1fr;gap:4px}.ef-ceansg+.ef-ceansg{margin-top:8px;padding-top:8px;border-top:1px solid #2E3035}.ef-ceansg button{font-size:12px!important;padding:7px 6px!important}.ef-ceansg kbd{font-size:10px;opacity:.6}
.ef-ptpop{position:absolute;right:360px;top:110px;width:320px;max-height:calc(100vh - 190px);display:flex;flex-direction:column;background:rgba(22,23,26,.97);border-left:4px solid #62929E;box-shadow:0 8px 30px rgba(0,0,0,.45);z-index:6;color:#C6C5B9}.ef-ptpop[hidden]{display:none!important}
.ef-ptpoph{display:flex;align-items:baseline;gap:8px;padding:9px 10px 8px 12px;border-bottom:1px solid #2E3035;cursor:move}.ef-ptpoph b{color:#fff;font-size:14px}.ef-ptpoph small{color:#8E9198}.ef-ptpoph button{margin-left:auto;padding:0 9px!important;font-size:18px;line-height:26px;background:#25272B!important;border:1px solid #44474D!important;color:#fff}
.ef-ptpopb{overflow:auto;padding:4px 12px 12px}.ef-ptpopb h4{margin:12px 0 5px;font-size:12px;color:#A9ACB2}.ef-pttyp button{font-size:11px!important;padding:5px 4px!important}.ef-ptst{border-left:2px solid #33363B;padding:2px 0 2px 8px;margin:6px 0}.ef-ptst>b{font-size:12px;color:#ECEAE4}.ef-ptfoot{margin-top:12px}.ef-ptpop h4{cursor:default}.ef-ptpop h4::after{display:none}
.ef-cechk{display:flex!important;align-items:center;gap:8px}.ef-cechk span{display:inline!important}.ef-cegr .ef-seg{margin-top:4px}
.ef-cestats{background:#20262A;border-left:4px solid #ED6A5E;padding:8px 10px;margin-bottom:8px}.ef-cestats h4{margin:0 0 6px!important;color:#fff!important}
.ef-cestats div{display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:2px 0;border-bottom:1px solid #2E3035}.ef-cestats div span{color:#A9ACB2}.ef-cestats div b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}
.ef-cestats p{margin:6px 0 0!important}
/* ===== Raycrr v0.18: neues Spieler-UI (Menü, Strecken, Auto-Wahl, Rennanzeige, Pause, Ergebnis, Charakter) =====
   Palette (Noah): Navy #102732 = Hauptfarbe (Flächen), Petrol #29647F = zweite Farbe (Hauptknöpfe, Auswahl, Balken),
   Eisblau #CDE4EF und Terrakotta #C38D74 nur als Akzente (Logo, Bestzeit, roter Bereich, Warnung). Der Editor bleibt wie er ist. */
.ef-root{--ef-navy:#102732;--ef-teal:#29647F;--ef-teal2:#337895;--ef-ice:#CDE4EF;--ef-terra:#C38D74;--ef-panel:rgba(16,39,50,.80);--ef-panel2:rgba(16,39,50,.92);--ef-line:rgba(205,228,239,.14);--ef-line2:rgba(205,228,239,.32);--ef-text:#EEF5F8;--ef-dim:rgba(205,228,239,.64);--ef-rad:10px}
.ef-root :is(.ef-menu,.ef-pause,.ef-dlg,.ef-char) button{border-radius:8px!important;background:rgba(205,228,239,.06);border:1px solid var(--ef-line);color:var(--ef-text);font-weight:600;transition:background .15s,border-color .15s,transform .15s}
.ef-root :is(.ef-menu,.ef-pause,.ef-dlg,.ef-char) button:hover:not(:disabled){border-color:var(--ef-line2);background:rgba(205,228,239,.11)}
.ef-root :is(.ef-menu,.ef-pause,.ef-dlg,.ef-char) button[aria-pressed=true]{background:var(--ef-teal);border-color:var(--ef-teal);color:#fff}
.ef-root :is(.ef-menu,.ef-pause,.ef-dlg,.ef-char) .ef-pri{background:var(--ef-teal);border-color:var(--ef-teal);color:#fff}
.ef-root :is(.ef-menu,.ef-pause,.ef-dlg,.ef-char) .ef-pri:hover:not(:disabled){background:var(--ef-teal2);border-color:var(--ef-teal2)}
.ef-root :is(.ef-menu,.ef-pause,.ef-char) input[type=range]{accent-color:var(--ef-teal)}
.ef-root :is(.ef-menu,.ef-char,.ef-dlg) :is(input[type=text],input[type=password],select){border-radius:8px!important;background:rgba(16,39,50,.9);border:1px solid var(--ef-line);color:var(--ef-text)}
/* Hauptmenü */
.ef-menu{align-items:safe center;overflow-y:auto;background:linear-gradient(90deg,rgba(16,39,50,.82),rgba(16,39,50,.42) 34%,rgba(16,39,50,0) 58%)}
.ef-menu .ef-mbox h1{letter-spacing:.04em;color:#fff}.ef-menu .ef-mbox h1 span{color:var(--ef-terra)}
.ef-menu .ef-msub{color:var(--ef-dim)}
.ef-menu .ef-macc{border-radius:var(--ef-rad)!important;background:var(--ef-panel);border:1px solid var(--ef-line);backdrop-filter:blur(8px)}.ef-menu .ef-macc span{color:var(--ef-dim)}
.ef-root .ef-menu .ef-mb{border-radius:var(--ef-rad)!important;background:var(--ef-panel);backdrop-filter:blur(8px);padding:14px 18px!important}
.ef-root .ef-menu .ef-mb:hover:not(:disabled){transform:translateX(3px)}
.ef-root .ef-menu .ef-mb.ef-pri{background:var(--ef-teal)}
.ef-root .ef-menu .ef-mb:disabled{opacity:.5}.ef-menu .ef-mb small{color:var(--ef-dim);opacity:1}
.ef-menu .ef-set{border-radius:var(--ef-rad)!important;background:var(--ef-panel2);border:1px solid var(--ef-line);padding:10px 14px;backdrop-filter:blur(8px)}
.ef-menu .ef-set label{color:var(--ef-dim)}.ef-menu .ef-set label b{color:var(--ef-text)}
.ef-root .ef-menu .ef-seg{border:1px solid var(--ef-line);border-radius:8px!important;overflow:hidden;gap:0}
.ef-root .ef-menu .ef-seg button{border-radius:0!important;border:0;background:transparent;padding:7px 8px}.ef-root .ef-menu .ef-seg button+button{border-left:1px solid var(--ef-line)}
.ef-menu .ef-shint2,.ef-menu .ef-dim{color:var(--ef-dim)}
.ef-menu .ef-mlink{color:var(--ef-dim)}.ef-menu .ef-mlink:hover{color:var(--ef-ice)}
.ef-menu .ef-mfoot{color:rgba(205,228,239,.45)}.ef-menu:has(.ef-set[open]) .ef-mfoot{display:none}
.ef-root .ef-menu .ef-reset{border-radius:8px!important;color:rgba(205,228,239,.55)!important}.ef-root .ef-menu .ef-reset:hover{border-color:var(--ef-terra)!important;color:var(--ef-terra)!important}
.ef-menu .ef-devbox{border-radius:var(--ef-rad)!important;background:var(--ef-panel2);border-color:var(--ef-line)}
/* Rennstrecken */
.ef-menu .ef-trwrap{border-radius:14px!important;background:var(--ef-panel2);border:1px solid var(--ef-line);backdrop-filter:blur(10px);padding:20px 22px}
.ef-menu .ef-trhead h2{color:#fff}
.ef-menu .ef-trk{border-top:1px solid var(--ef-line)}.ef-menu .ef-trk small{color:var(--ef-dim)}.ef-menu .ef-trk span{color:var(--ef-dim)}
.ef-menu .ef-trlaps{color:var(--ef-ice)}.ef-root .ef-menu .ef-trlaps select{border-radius:6px!important;background:rgba(205,228,239,.08);border:1px solid var(--ef-line);color:#fff;padding:3px 6px}
.ef-menu .ef-trk span i{color:var(--ef-ice)}
/* Auto-Wahl */
.ef-menu .ef-pkhead,.ef-menu .ef-pkl,.ef-menu .ef-pkr{border-radius:14px!important;background:var(--ef-panel2);border:1px solid var(--ef-line);backdrop-filter:blur(10px)}
.ef-menu .ef-pkhead small{color:var(--ef-dim)}.ef-menu .ef-pkl h4{color:var(--ef-dim)}
.ef-menu .ef-pkr h4{color:var(--ef-dim)}.ef-menu .ef-pkstats>div{color:var(--ef-dim)}
.ef-menu .ef-pkbar{background:rgba(205,228,239,.12);border-radius:3px!important;overflow:hidden}.ef-menu .ef-pkbar b{background:var(--ef-teal2)}
.ef-root .ef-menu .ef-pkcars button[aria-pressed=true]{background:var(--ef-teal);border-color:var(--ef-teal)}
.ef-menu .ef-pkcars i{border-radius:4px!important}
.ef-root .ef-menu .ef-lack button{border-radius:8px!important;border:2px solid var(--ef-line);width:30px;height:30px}.ef-root .ef-menu .ef-lack button[aria-pressed=true]{border-color:#fff;outline:2px solid var(--ef-teal);outline-offset:1px}
.ef-root .ef-menu .ef-pkgo{border-radius:12px!important;box-shadow:0 8px 26px rgba(16,39,50,.45)}
.ef-menu .ef-pkdrag{color:rgba(205,228,239,.7);text-shadow:0 1px 4px rgba(0,0,0,.6)}
.ef-root .ef-menu .ef-pkloc{color:#F0705F!important}
/* Dialog, Meldungen, Laden */
.ef-dlg{background:rgba(16,39,50,.62);backdrop-filter:blur(4px)}
.ef-dlg>div{border-radius:14px!important;background:var(--ef-panel2);border:1px solid var(--ef-line)}.ef-dlg p{color:var(--ef-dim)}
.ef-root .ef-dlg .ef-danger{background:var(--ef-terra);border-color:var(--ef-terra);color:#fff}
.ef-toast{border-radius:var(--ef-rad)!important;background:var(--ef-panel2);border:1px solid var(--ef-line);border-left:3px solid var(--ef-teal);color:var(--ef-text);backdrop-filter:blur(8px)}
.ef-loadmap{background:var(--ef-navy);color:var(--ef-ice)}.ef-loadmap b{font-weight:600;letter-spacing:.02em}
.ef-loadmap.ef-loadsoft{background:rgba(16,39,50,.72);backdrop-filter:blur(6px)}
/* Charakter */
.ef-char{background:linear-gradient(90deg,rgba(16,39,50,.85),rgba(16,39,50,.5) 40%,rgba(16,39,50,0) 62%)}.ef-char .ef-cbox2 p{color:var(--ef-dim)}
/* Pause und Ergebnis */
.ef-pause{background:rgba(16,39,50,.55);backdrop-filter:blur(6px);gap:10px}
.ef-pause h2{color:#fff;letter-spacing:.02em}
.ef-root .ef-pause button{width:280px;border-radius:10px!important;background:var(--ef-panel2);padding:12px!important}
.ef-root .ef-pause button.ef-pri,.ef-root .ef-pause button[data-d=go]{background:var(--ef-teal);border-color:var(--ef-teal)}
.ef-pause .ef-pfov{width:280px;background:var(--ef-panel2);border:1px solid var(--ef-line);border-radius:10px!important;padding:10px 12px}.ef-pause .ef-pfov label{color:var(--ef-dim)}.ef-pause .ef-pfov b{color:#fff}
.ef-result p{color:var(--ef-dim)}.ef-result .ef-resbig b{color:#fff}.ef-result .ef-resgood{color:var(--ef-ice)!important}.ef-result .ef-resbad{color:var(--ef-terra)}
.ef-result .ef-reslaps{color:var(--ef-dim)}
/* Rennanzeige */
.ef-hud .ef-tacho{position:absolute;right:22px;bottom:62px;width:260px;height:260px}
.ef-hud .ef-tsvg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ef-tbg{fill:rgba(16,39,50,.78);stroke:var(--ef-line);stroke-width:1.5}
.ef-tarc{fill:none;stroke:rgba(205,228,239,.22);stroke-width:3}.ef-tred{fill:none;stroke:var(--ef-terra);stroke-width:7;stroke-linecap:butt}
.ef-tbig{stroke:var(--ef-ice);stroke-width:2.6}.ef-tsml{stroke:rgba(205,228,239,.45);stroke-width:1.4}.ef-thot{stroke:var(--ef-terra)}
.ef-tnum{fill:var(--ef-ice);font:700 15px var(--f-body,system-ui,sans-serif);text-anchor:middle}.ef-tnum.ef-thot{fill:var(--ef-terra)}
.ef-tunit{fill:rgba(205,228,239,.5);font:600 9.5px var(--f-body,system-ui,sans-serif);text-anchor:middle;letter-spacing:.04em}
.ef-tneedle{fill:var(--ef-terra);filter:drop-shadow(0 0 3px rgba(195,141,116,.55))}.ef-tcap{fill:var(--ef-navy);stroke:var(--ef-terra);stroke-width:3}
.ef-hud .ef-tspd{position:absolute;left:0;right:0;top:142px;text-align:center;line-height:1}
.ef-hud .ef-tspd b{display:block;font:800 56px/1 var(--f-display,system-ui,sans-serif);color:#fff;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.ef-hud .ef-tspd span{display:block;margin-top:2px;color:var(--ef-dim);font-weight:700;font-size:12px;letter-spacing:.08em}
.ef-hud .ef-tgear{position:absolute;left:50%;top:220px;transform:translateX(-50%);min-width:34px;padding:3px 8px;text-align:center;border-radius:8px!important;background:var(--ef-teal);color:#fff;font:800 20px/1.1 var(--f-display,system-ui,sans-serif);transition:background .1s}
.ef-hud .ef-tgear.ef-shift{background:var(--ef-terra)}
.ef-hud .ef-tank{z-index:auto;border-radius:var(--ef-rad)!important;background:var(--ef-panel);border:1px solid var(--ef-line);border-left:1px solid var(--ef-line);backdrop-filter:blur(6px);grid-template-columns:auto 150px auto}
.ef-hud .ef-tank span{color:var(--ef-dim);font-weight:700;letter-spacing:.06em}.ef-hud .ef-tank em{color:var(--ef-text)}
.ef-hud .ef-tank i{height:8px;border-radius:4px!important;background:rgba(205,228,239,.12);border:0}.ef-hud .ef-tank i b{background:var(--ef-teal2);border-radius:4px!important}
.ef-hud .ef-tank.ef-low{border-color:var(--ef-terra)}.ef-hud .ef-tank.ef-low i b{background:var(--ef-terra)}.ef-hud .ef-tank.ef-low em{color:var(--ef-terra)}
.ef-hud .ef-timer{border-radius:var(--ef-rad)!important;background:var(--ef-panel);border:1px solid var(--ef-line);backdrop-filter:blur(6px);padding:9px 14px;color:var(--ef-dim);text-shadow:none;font-size:14px}.ef-hud .ef-timer b{color:#fff;font-size:17px}.ef-hud .ef-timer small{color:var(--ef-ice)}
.ef-hud .ef-cpd{border-radius:999px!important;background:var(--ef-panel);border:1px solid var(--ef-line);color:var(--ef-text);padding:5px 14px;backdrop-filter:blur(6px)}
.ef-hud .ef-delta{color:#fff}.ef-hud .ef-delta.ef-good{color:var(--ef-ice)}.ef-hud .ef-delta.ef-bad{color:var(--ef-terra)}
.ef-hud .ef-cruise{right:22px;bottom:334px;border-radius:8px!important;background:var(--ef-panel);border:1px solid var(--ef-line);color:var(--ef-ice);text-shadow:none;padding:5px 10px}
.ef-hud .ef-cons{color:var(--ef-dim);text-shadow:0 1px 3px rgba(0,0,0,.6)}
.ef-hud .ef-info{color:rgba(205,228,239,.55);font-size:12px;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.ef-hud .ef-help{color:rgba(205,228,239,.6);padding-right:300px}
.ef-hud .ef-aim.ef-aimtxt{border-radius:8px!important;background:var(--ef-panel)}
.ef-wind{border-radius:var(--ef-rad)!important;background:rgba(16,39,50,.6)!important}
/* Raycrr v0.19: Replay-Editor (im Stil des Spieler-UI) */
.ef-rp{position:absolute;inset:0;pointer-events:none!important}.ef-rp>*{pointer-events:auto}
.ef-rp.ef-rphide>*{display:none!important}
.ef-root .ef-rp button{border-radius:8px!important;background:rgba(205,228,239,.06);border:1px solid var(--ef-line);color:var(--ef-text);font-weight:600;padding:7px 11px}
.ef-root .ef-rp button:hover{border-color:var(--ef-line2);background:rgba(205,228,239,.11)}
.ef-root .ef-rp button[aria-pressed=true],.ef-root .ef-rp .ef-pri{background:var(--ef-teal);border-color:var(--ef-teal);color:#fff}
.ef-rp input[type=range]{accent-color:var(--ef-teal);width:100%;margin:2px 0 0}
.ef-rptop{position:absolute;left:16px;top:14px;right:372px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--ef-panel2);border:1px solid var(--ef-line);border-radius:12px!important;padding:8px 10px 8px 14px;backdrop-filter:blur(8px)}
.ef-rptop b{font-size:16px;color:#fff}.ef-rptop span{color:var(--ef-dim);font-weight:600;font-size:13px}.ef-rptop .ef-sp{flex:1}
.ef-rppanel{position:absolute;right:16px;top:14px;bottom:96px;width:344px;display:flex;flex-direction:column;background:var(--ef-panel2);border:1px solid var(--ef-line);border-radius:14px!important;backdrop-filter:blur(10px);overflow:hidden}
.ef-rptabs{display:flex;gap:6px;padding:10px 12px 0}.ef-rptabs button{flex:1;font-size:14px!important}
.ef-rpbody{flex:1;overflow-y:auto;padding:4px 14px 12px;scrollbar-width:thin}
.ef-rpbody h4{margin:16px 0 4px;color:var(--ef-ice);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.ef-rprow{display:block;margin:8px 0 0}.ef-rprow span{display:flex;justify-content:space-between;font-size:12px;font-weight:600;color:var(--ef-dim)}.ef-rprow em{color:#fff;font-variant-numeric:tabular-nums}
.ef-rpdim{color:var(--ef-dim);font-size:12px;line-height:1.45;margin:8px 0 0}
.ef-rpchk{display:flex;align-items:flex-start;gap:8px;margin:10px 0 0;font-size:12px;font-weight:600;color:var(--ef-text);cursor:pointer;line-height:1.35}.ef-rpchk input{accent-color:var(--ef-teal);margin-top:1px}
.ef-rpfoot{border-top:1px solid var(--ef-line);padding:4px 12px 12px}.ef-rpbtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.ef-rpbtns button{flex:1 1 auto}
.ef-rpseg{display:flex;gap:4px}.ef-rpseg2 button{flex:1}
.ef-rphsl{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-top:6px}.ef-root .ef-rphsl button{padding:4px!important;height:30px}.ef-rphsl i{display:block;width:100%;height:100%;border-radius:4px!important;background:var(--c)}
.ef-root .ef-rphsl button[aria-pressed=true]{background:rgba(205,228,239,.2);border-color:#fff}
.ef-rpcols{display:flex;gap:8px;margin-top:8px}.ef-rpcols label{flex:1;display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:var(--ef-dim)}.ef-rpcols input{width:100%;height:30px;border:1px solid var(--ef-line);border-radius:6px!important;background:none;padding:0}
.ef-rpbar{position:absolute;left:16px;right:16px;bottom:30px;display:flex;align-items:center;gap:10px;background:var(--ef-panel2);border:1px solid var(--ef-line);border-radius:12px!important;padding:8px 12px;backdrop-filter:blur(8px)}
.ef-rpbar #ef-rpscrub{margin:0}.ef-rpbar #ef-rptime{color:#fff;font-weight:700;font-variant-numeric:tabular-nums;min-width:112px;font-size:13px}
.ef-root .ef-rpbar .ef-rpplay{width:42px;font-size:15px!important;background:var(--ef-teal);border-color:var(--ef-teal);color:#fff}
.ef-rphint{position:absolute;left:16px;bottom:6px;margin:0;color:rgba(205,228,239,.6);font-size:11px;pointer-events:none!important}
@media (max-width:1100px){.ef-rppanel{width:300px}.ef-rptop{right:328px}.ef-rpbar{flex-wrap:wrap}}
/* Raycrr v0.20: Replay I/O-Bereich und MP4-Export */
.ef-rpscrubw{position:relative;flex:1;min-width:120px;display:flex;align-items:center}.ef-rpscrubw #ef-rpscrub{flex:1;position:relative;z-index:1}
#ef-rpsel{position:absolute;top:50%;height:14px;margin-top:-7px;background:rgba(195,141,116,.35);border-left:2px solid var(--ef-terra);border-right:2px solid var(--ef-terra);border-radius:3px!important;pointer-events:none}#ef-rpsel[hidden]{display:none}
.ef-rpio{color:var(--ef-dim);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ef-rpdlg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(16,39,50,.55);backdrop-filter:blur(4px);z-index:20}
.ef-rpdlg>div{width:min(440px,92vw);background:var(--ef-panel2);border:1px solid var(--ef-line);border-radius:14px!important;padding:18px 20px}.ef-rpdlg h3{margin:0 0 6px;color:#fff}.ef-rpdlg h4{margin:12px 0 6px;color:var(--ef-ice);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.ef-rpdlg .ef-rpseg button{flex:1}.ef-rpprog{display:flex;align-items:center;gap:10px;margin-top:12px}.ef-rpprog[hidden]{display:none}.ef-rpprog i{flex:1;height:8px;border-radius:4px!important;background:rgba(205,228,239,.12);overflow:hidden}.ef-rpprog b{display:block;height:100%;width:0;background:var(--ef-teal2)}.ef-rpprog span{color:#fff;font-weight:700;min-width:44px;text-align:right}
.ef-rpbar{flex-wrap:wrap;row-gap:8px}.ef-rpscrubw{flex:1 1 calc(100% - 178px)}.ef-root .ef-rpbar button{white-space:nowrap}.ef-rppanel{bottom:142px}
/* Raycrr v0.21: Üben, Countdown, Grafik-Voreinstellung */
.ef-trbtns{display:flex;gap:6px;flex:none}.ef-root .ef-menu .ef-trbtns button{padding:9px 14px!important}
.ef-hud .ef-uebung{position:absolute;left:50%;top:14px;transform:translateX(-50%);border-radius:999px!important;background:var(--ef-panel);border:1px solid var(--ef-line);color:var(--ef-ice);font-weight:700;font-size:13px;padding:5px 14px;backdrop-filter:blur(6px)}
.ef-hud .ef-uecd{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:800 96px/1 var(--f-display,system-ui,sans-serif);color:#fff;text-shadow:0 4px 24px rgba(16,39,50,.8);opacity:0;transition:opacity .12s}.ef-hud .ef-uecd.ef-on{opacity:1}
.ef-gpdlg>div{width:min(560px,94vw)}.ef-gpopts{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.ef-root .ef-gpdlg .ef-gpopts button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px 14px!important}.ef-gpopts b{font-size:16px}.ef-gpopts small{font-weight:500;opacity:.8}
\`;

/* Euro Flight Simulator v0.1: Testflug – Hebel, PFD, Warnungen */
.ef-flight{position:absolute;inset:0;pointer-events:none}.ef-flight>*{pointer-events:auto}
.ef-pfd{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);border:1px solid #2E3035}
.ef-levers{position:absolute;right:14px;bottom:102px;display:flex;gap:8px;background:rgba(22,23,26,.82);border:1px solid #2E3035;padding:10px 12px}
.ef-lev{display:flex;flex-direction:column;align-items:center;gap:6px;width:74px;user-select:none;touch-action:none;cursor:ns-resize}
.ef-lev b{font-size:12px;color:#C6C5B9}.ef-lev em{white-space:pre-line;font-size:11px;color:#fff;font-weight:700;min-height:28px;text-align:center;line-height:1.25}
.ef-lslot{position:relative;width:12px;height:150px;background:#0E0F11;border:1px solid #44474D;margin:14px 0 10px}
.ef-lslot i{position:absolute;left:30px;transform:translateY(50%);font-size:10px;color:#8A8E96;font-weight:700;white-space:nowrap;font-style:normal}
.ef-lhandle{position:absolute;left:-15px;width:40px;height:18px;background:#C6C5B9;border:1px solid #fff;box-shadow:0 2px 0 #000}
.ef-lev[data-lev=thr] .ef-lhandle{background:#ED6A5E;border-color:#F6A49B}.ef-lev[data-lev=sb] .ef-lhandle{background:#62929E;border-color:#9CC3CC}.ef-lev.ef-arm .ef-lhandle{background:#7FC08A;border-color:#BCE6C3}.ef-lev.ef-arm em{color:#A9E3B3}
.ef-gwheel{border-radius:50%!important;width:26px;height:26px;left:-8px;background:#E8E6DF}
.ef-lgear{cursor:pointer}.ef-glights{display:flex;gap:4px}.ef-glights span{width:14px;height:14px;background:#2A2C30;border:1px solid #44474D}
.ef-glights .ef-gok{background:#5FCB6E;border-color:#9BE7A5}.ef-glights .ef-gmov{background:#ED6A5E;border-color:#F6A49B}
.ef-fwarn{position:absolute;left:50%;top:18px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;max-width:70vw;gap:8px 10px;pointer-events:none}
.ef-fwarn b{background:rgba(22,23,26,.85);border:1px solid #C6C5B9;padding:6px 14px;font-size:15px;letter-spacing:.06em}.ef-fwarn .ef-wred{border-color:#ED6A5E;color:#ED6A5E;animation:efblink .6s steps(2) infinite}
@keyframes efblink{50%{opacity:.35}}
.ef-cestats div.ef-gw,div.ef-gw{display:block;border:0;padding:0;margin:4px 0 8px}
.ef-cestats div.ef-gwbar,div.ef-gwbar{display:flex;position:relative;height:22px;background:#15181A;border:1px solid #33363B;padding:0;gap:0;margin-top:18px;justify-content:flex-start}
.ef-gwbar i{display:block;height:100%;border-right:1px solid #15181A;font-style:normal}
.ef-gwmtow{position:absolute;top:-16px;bottom:-4px;width:0;border-left:2px solid #E0453A;font-style:normal}
.ef-cestats .ef-gwmtow span,.ef-gwmtow span{position:absolute;top:-1px;left:-2px;transform:translateX(-50%);font-size:10px;color:#F07A70;white-space:nowrap;font-weight:700}
.ef-cestats div.ef-gwleg,div.ef-gwleg{display:flex;flex-wrap:wrap;gap:4px 12px;border:0;padding:6px 0 0;font-size:11px;justify-content:flex-start}
.ef-cestats .ef-gwleg span,.ef-gwleg span{color:#C6C5B9;display:inline-flex;align-items:center;gap:5px}.ef-gwleg b{width:10px;height:10px;display:inline-block}
.ef-gwsum{font-size:12px;color:#C6C5B9;margin:6px 0 0}.ef-gwwarn{color:#ED6A5E;font-weight:700}
.ef-gwbtn{position:absolute;left:14px;bottom:14px;padding:9px 14px!important;background:rgba(22,23,26,.88)!important;border:1px solid #44474D!important;color:#fff;font-weight:700}
.ef-gwpan,.ef-zspan,.ef-appan{position:absolute;left:14px;bottom:146px;width:min(380px,calc(100vw - 28px));background:rgba(22,23,26,.92);border-left:4px solid #ED6A5E;padding:10px 12px;color:#C6C5B9;font-size:12px}
.ef-gwpan{left:min(322px,max(14px,calc(100vw - 408px)))}.ef-zspan{max-height:calc(100vh - 310px);overflow-y:auto;scrollbar-width:thin}.ef-zspan{left:min(714px,max(14px,calc(100vw - 394px)));border-left-color:#62929E}
.ef-gwpan[hidden],.ef-zspan[hidden]{display:none!important}.ef-gwpan h4,.ef-zspan h4{margin:0 0 4px;color:#fff}.ef-gwpan .ef-row{margin:6px 0}
.ef-drag h4,.ef-drag .ef-atch{cursor:move;user-select:none;touch-action:none}.ef-drag h4::after{content:"⠿";float:right;color:#8A8E96;font-weight:400}.ef-dragging{outline:1px solid #62929E}
.ef-zsbtn{bottom:58px}.ef-apbtn{bottom:102px}.ef-apbtn.ef-apon{border-color:#5FCB6E!important;color:#9BE7A5}
.ef-appan{left:14px;border-left:4px solid #5FCB6E;width:min(300px,calc(100vw - 28px));background:rgba(22,23,26,.92);padding:10px 12px;color:#C6C5B9;font-size:12px}
.ef-appan[hidden]{display:none!important}.ef-appan h4{margin:0 0 4px;color:#fff}.ef-appan .ef-row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0}.ef-appan input[type=number]{width:84px;background:#0E0F11;border:1px solid #44474D;color:#fff;padding:4px 6px;font:inherit}
.ef-appan .ef-apz{display:grid;grid-template-columns:auto 1fr auto;gap:9px;align-items:center;margin:6px 0}.ef-root .ef-appan .ef-apx{min-width:48px;padding:5px 8px!important;font-weight:700}.ef-root .ef-appan .ef-apx[aria-pressed=true]{background:#2F6B3A!important;border-color:#5FCB6E!important;color:#fff!important}
.ef-aptog{width:100%;margin-top:6px;padding:7px!important;background:#2A2C30!important;border:1px solid #44474D!important;color:#fff;font-weight:700}.ef-aptog.ef-on{background:#2F6B3A!important;border-color:#5FCB6E!important}.ef-apst{margin:6px 0 0;font-weight:700;color:#9BE7A5}
.ef-vol{position:absolute;right:14px;bottom:54px;display:flex;flex-direction:row-reverse;align-items:center;gap:8px;z-index:3}
.ef-vol>button{width:36px;height:36px;padding:0!important;background:rgba(22,23,26,.88)!important;border:1px solid #44474D!important;color:#fff;font-size:17px;line-height:1}
.ef-volsl{display:flex;align-items:center;gap:8px;background:rgba(22,23,26,.88);border:1px solid #44474D;padding:7px 10px}.ef-volsl[hidden]{display:none!important}.ef-volsl input{width:130px}.ef-volsl em{font-style:normal;color:#fff;font-weight:700;min-width:42px;text-align:right;font-size:12px}
/* Replay-Editor (v0.26) */
.ef-rpmode>*{display:none!important}
.ef-rx{position:absolute;left:0;right:0;bottom:0;background:rgba(16,17,19,.93);border-top:1px solid #2E3035;padding:8px min(290px,30vw) 6px 12px;display:flex;flex-direction:column;gap:6px;z-index:4}
.ef-rxrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ef-rxrow button{padding:6px 10px!important}.ef-rxplay{min-width:46px;background:#ED6A5E!important;border-color:#ED6A5E!important;color:#fff}
.ef-rxtl{flex:1;min-width:160px}.ef-rxtime{font:700 13px var(--f-body,system-ui);color:#fff;min-width:96px;text-align:right;font-variant-numeric:tabular-nums}
.ef-rxsel{display:flex;align-items:center;gap:6px;font-size:12px;color:#A9ACB2}.ef-rxsel select{width:auto!important;padding:4px 6px!important}
.ef-rxseg{display:flex;gap:3px}.ef-rxseg kbd{font:700 10px var(--f-body,system-ui);color:#8A8E96;margin-right:2px}.ef-rxseg button[aria-pressed=true] kbd{color:#555}
.ef-rxsl{display:flex;align-items:center;gap:6px;font-size:12px;color:#A9ACB2}.ef-rxsl input{width:110px!important;margin:0!important}.ef-rxsl em{font-style:normal;color:#fff;min-width:34px}
.ef-rxchk{display:flex;align-items:center;gap:6px;font-size:12px;color:#ECEAE4;cursor:pointer}.ef-rxchk input{accent-color:#ED6A5E}.ef-rxzoom{font-size:12px;color:#A9ACB2}
.ef-rxgap{flex:1}.ef-rxstyle{background:#4A6D7C!important;border-color:#62929E!important;color:#fff}.ef-rx [hidden]{display:none!important}
.ef-rxhint{margin:0;font-size:11px;color:#8A8E96}
/* Style Editor (v0.26) */
.ef-se{position:absolute;right:0;top:0;bottom:96px;width:min(400px,100vw);display:flex;flex-direction:column;background:rgba(18,19,22,.95);border-left:1px solid #2E3035;z-index:5}
.ef-sehead{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #2E3035}.ef-sehead b{white-space:nowrap;color:#fff}.ef-sehead input{flex:1;min-width:0;background:#1B1C1F;color:#ECEAE4;border:1px solid #44474D;padding:5px 7px;font:500 12px var(--f-body,system-ui)}
.ef-selayers{display:flex;align-items:center;gap:4px;padding:8px 12px 0;font-size:12px;color:#A9ACB2}.ef-selayers span{margin-right:4px}.ef-selayers button{padding:4px 10px!important}.ef-selayers .ef-seoff{opacity:.55}
.ef-setabs{display:flex;flex-wrap:wrap;gap:3px;padding:8px 12px;border-bottom:1px solid #2E3035}.ef-setabs button{padding:5px 8px!important;font-size:12px!important}
.ef-sebody{flex:1;overflow-y:auto;padding:4px 12px 14px;scrollbar-width:thin}.ef-sebody h4{margin:16px 0 2px;font-size:13px;color:#ECEAE4}.ef-sebody p{font-size:12px;line-height:1.45;margin:10px 0 0}.ef-sebody .ef-dim{color:#8A8E96}
.ef-sebody .ef-row{margin:8px 0 0}.ef-sebody .ef-row span{font-weight:500}.ef-secol{display:flex!important;align-items:center;justify-content:space-between}.ef-secol input{width:46px;height:24px;padding:0;border:1px solid #44474D;background:none}
.ef-sebody select{width:100%;margin-top:4px}.ef-senote{color:#F0B9A9;background:rgba(237,106,94,.1);border-left:3px solid #ED6A5E;padding:6px 8px}
.ef-sewrap button{font-size:12px!important;padding:5px 8px!important}
.ef-sehsl{display:grid;grid-template-columns:62px 1fr 1fr 1fr;gap:2px 6px;align-items:center;font-size:11px;margin-top:6px}.ef-sehsl b{font-weight:600;color:#A9ACB2;font-size:10px}.ef-sehsl input{margin:0!important}
.ef-seart{border:1px solid #2E3035;padding:6px 8px 8px;margin-top:6px;background:rgba(255,255,255,.02)}.ef-seart.ef-seon{border-color:#62929E;background:rgba(98,146,158,.1)}.ef-seart h4{margin:2px 0}
.ef-searthead{display:flex;gap:3px}.ef-searthead button{padding:3px 7px!important}.ef-seopen{flex:1;text-align:left;background:none!important;border:0!important;padding-left:0!important;font-weight:700!important}
.ef-seartp{border-top:1px dashed #33363B;margin-top:8px;padding-top:2px}
.ef-sepal{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.ef-sepal input{width:30px;height:26px;padding:0;border:1px solid #44474D;background:none}
.ef-sepre{display:flex;align-items:center;gap:6px;margin-top:6px}.ef-sepre span{flex:1;font-size:12px}.ef-sepre button{padding:4px 8px!important}
.ef-sefoot{border-top:1px solid #2E3035;padding:8px 12px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px}.ef-sefoot .ef-chk{margin:0}.ef-sefoot input[type=range]{width:90px;margin:0}.ef-sefoot .ef-btns{margin-top:4px;width:100%}.ef-sefoot .ef-btns button{padding:5px 8px!important;font-size:12px!important}
.ef-zsrow{display:grid;grid-template-columns:92px 1fr 56px;align-items:center;gap:8px;margin:5px 0}.ef-zsrow span{color:#C6C5B9}.ef-zsrow b{text-align:right}
.ef-ulh{display:grid;grid-template-columns:104px 1fr 1fr;gap:8px;margin:12px 0 4px;padding-top:9px;border-top:1px solid #33363B;font-size:12px;color:#ECEAE4}.ef-ulh em{font-style:normal;font-weight:400;color:#8E9198}.ef-ulh{align-items:end}
.ef-ulrow{display:grid;grid-template-columns:104px 1fr 1fr;gap:8px;align-items:center;margin:3px 0;font-size:12px}.ef-ulrow>span:first-child{color:#C6C5B9}.ef-ulc{display:grid;grid-template-columns:1fr 40px;gap:5px;align-items:center;min-width:0}.ef-ulc b{text-align:right;font-size:11.5px}.ef-ulc .ef-zsbar{height:7px;display:block}.ef-ulc .ef-zsr{grid-column:1/3;font-size:10px;line-height:1.1}.ef-ul2{grid-column:2/4}
.ef-zsbar{height:10px;background:#15181A;border:1px solid #33363B}.ef-zsbar i{display:block;height:100%}
.ef-zsx{grid-column:2/4;font-style:normal;font-size:11px;color:#8A8E96;margin-top:-3px}.ef-zsr{text-decoration:none;color:#ED6A5E;font-weight:700}
.ef-xzu{margin-left:auto;flex:none;width:24px;height:24px;padding:0!important;display:grid;place-items:center;border-radius:8px!important;background:rgba(166,180,198,.14)!important;border:0!important;color:#fff;font:700 17px/1 system-ui,sans-serif;cursor:pointer}.ef-xzu:hover{background:#E5806F!important;color:#231610}.ef-drag>h4{display:flex;align-items:center;gap:8px}.ef-drag>h4::after{order:1;float:none;margin-left:2px}.ef-drag>h4 button{order:2}.ef-xzu{order:3!important}.ef-mmpan h4 button[data-mm]~.ef-xzu{margin-left:0}.ef-mmpan h4 button[data-mm]{margin-left:auto}.ef-mmpan h4 .ef-xzu{margin-left:0}
.ef-zspan>h4,.ef-wipan>h4{position:sticky;top:-14px;z-index:2;margin:-14px -16px 8px!important;padding:12px 16px 8px;background:rgba(22,30,43,.97)}
.ef-zsab{border-radius:12px;padding:10px 12px;margin:0 0 12px;background:rgba(141,195,162,.07);border:1px solid rgba(141,195,162,.28)}.ef-zsab>header{margin:0 0 8px;padding:0}.ef-zsab>header b{font-size:15px;color:#A9D8BB}.ef-zsab>header p{margin:2px 0 0;color:#B9C4D0;line-height:1.35}.ef-zsab.ef-zssch{background:rgba(229,128,111,.08);border-color:rgba(229,128,111,.42)}.ef-zssch>header b{color:#F2A08F}
.ef-zsu{margin:12px 0 4px;padding-top:9px;border-top:1px solid rgba(166,180,198,.2);font-size:12px;color:#ECEAE4}.ef-zssch .ef-ulh{margin-top:0;padding-top:0;border-top:0}.ef-zsok{margin:4px 0;color:#8DC3A2;font-weight:700}.ef-zsalle{margin-top:7px;padding:4px 9px!important;font-size:12px!important}.ef-zsfoot details{margin-top:8px}.ef-zsfoot summary{cursor:pointer;color:#B9C4D0}.ef-zsein .ef-row{display:block;margin:6px 0}.ef-zsein select{width:100%;margin-top:4px}
.ef-gwbtn>kbd{display:none}.ef-mmf{display:none}.ef-papi{display:flex;align-items:center;gap:5px;margin-top:7px;font-weight:700}.ef-papi i{width:11px;height:11px;border-radius:50%;background:#FFF6E4;box-shadow:0 0 7px rgba(255,246,228,.8)}.ef-papi i.ef-rot{background:#FF3B2A;box-shadow:0 0 7px rgba(255,59,42,.8)}.ef-papi span{margin-left:5px}
.ef-zslast{margin:8px 0 0;color:#C6C5B9}.ef-zslast b{color:#fff}.ef-zsfoot{margin-top:8px}.ef-zsfoot button{padding:8px 12px!important;font-weight:700}.ef-zsfoot button:disabled{opacity:.45;cursor:not-allowed}.ef-zsfoot p{margin:6px 0 0}
.ef-cerc{border-left-color:#62929E!important}.ef-cerc label.ef-row{margin:4px 0}.ef-cewarn{color:#ED6A5E;font-weight:700}.ef-cetab{width:100%;border-collapse:collapse;font-size:12px}.ef-cetab th,.ef-cetab td{text-align:right;padding:3px 6px;border-bottom:1px solid #2A2C30}.ef-cetab th{color:#8A8E96}.ef-cetab tr.on td{color:#ED6A5E;font-weight:700}
.ef-fwarn .ef-wamber{border-color:#E8A04A;color:#E8A04A}.ef-fwarn .ef-wgreen{border-color:#5FCB6E;color:#7FE08A}

.ef-atc{position:absolute;inset:0;pointer-events:none;overflow:hidden}.ef-atcdots{position:absolute;left:0;top:0}
.ef-atcdot{position:absolute;left:0;top:0;width:0;height:0;padding:0!important;border:0!important;background:none!important;pointer-events:auto;cursor:pointer;overflow:visible}
.ef-atcdot i{position:absolute;left:-8px;top:-8px;width:16px;height:16px;border:2px solid rgba(198,197,185,.75);border-radius:50%!important;background:rgba(98,146,158,.3);box-sizing:border-box;transition:background .15s}
.ef-atcdot span{position:absolute;left:14px;top:-9px;white-space:nowrap;color:#fff;font-size:12px;font-weight:700;opacity:0;text-shadow:0 1px 3px #000;transition:opacity .15s;pointer-events:none}
.ef-atcdot:hover span{opacity:1}.ef-atcdot:hover i{background:rgba(237,106,94,.75)}
.ef-atcpan{position:absolute;right:14px;top:60px;width:min(330px,calc(100vw - 28px));background:rgba(22,23,26,.93);border-left:4px solid #62929E;padding:10px 12px;color:#C6C5B9;font-size:12px;line-height:1.5;pointer-events:auto}
.ef-atcpan[hidden]{display:none!important}.ef-atch{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:2px}.ef-atch b{font-size:16px;color:#fff}
.ef-atch button{width:30px;height:26px;padding:0!important;font-size:18px;line-height:1;font-weight:800}.ef-atck{color:#9CC3CC;margin-bottom:6px}
.ef-atcr{margin:6px 0;padding:6px 0;border-top:1px solid #33363B;border-bottom:1px solid #33363B}.ef-atcr b{color:#fff;display:block}
.ef-atcrw{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.ef-atcrw>b{display:inline!important;font-size:14px}.ef-atcrw span b{display:inline!important}
.ef-atcalt[hidden]{display:none!important}.ef-atcalt{margin:-2px 0 8px;display:flex;flex-wrap:wrap;gap:5px;align-items:center}.ef-atcalt span{width:100%;color:#C6C5B9;font-size:11px}.ef-atcalt button{padding:5px 8px!important;font-size:11px;background:#25272B!important;border:1px solid #4A4D53!important;color:#fff}.ef-atcalt button:hover{border-color:#62929E!important}
.ef-gwbtn.ef-auf{background:#2D6CDF!important;border-color:#8DB6FF!important;color:#fff}.ef-apbtn.ef-apon.ef-auf{color:#C9F5CF}
.ef-mmbtn{bottom:146px}.ef-gwpan,.ef-zspan,.ef-appan{bottom:190px}
.ef-bericht[hidden]{display:none!important}
.ef-scstat{margin-top:8px;display:grid;gap:3px}.ef-scl{display:grid;grid-template-columns:1fr 70px 74px;align-items:center;gap:8px}.ef-scl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ef-scl i{display:block;height:6px;background:#33363C;border-radius:3px;overflow:hidden}.ef-scl u{display:block;height:100%;text-decoration:none}.ef-scl em{font-style:normal;text-align:right;color:#A9ACB2;font-variant-numeric:tabular-nums}
.ef-scpax{grid-template-columns:auto 1fr;margin-top:6px;padding-top:6px;border-top:1px solid #44474D}.ef-scpax em{color:#fff}
.ef-glights .ef-gbad{background:#ED6A5E;border-color:#ED6A5E;box-shadow:0 0 8px #ED6A5E}
.ef-bericht{position:absolute;left:50%;top:70px;transform:translateX(-50%);width:min(520px,calc(100vw - 28px));background:rgba(22,23,26,.94);border-top:4px solid #ED6A5E;padding:16px 20px;color:#C6C5B9;font-size:13px;pointer-events:none}
.ef-bericht h2{margin:0;font:800 30px var(--f-display,system-ui,sans-serif);color:#fff}.ef-bericht p{margin:6px 0 0;color:#A9ACB2}.ef-bericht .ef-bkeys{color:#fff;font-weight:700;margin-top:10px}
.ef-bgrid{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;margin-top:12px}.ef-bgrid div{display:flex;justify-content:space-between;border-bottom:1px solid #33363C;padding:3px 0}.ef-bgrid b{color:#fff;font-variant-numeric:tabular-nums}.ef-bgrid small{color:#8A8E96;font-weight:400}
.ef-bgrid .ef-bred{color:#ED6A5E}.ef-bgrid .ef-bamb{color:#E2B341}.ef-rpmode .ef-bericht{display:none!important}
.ef-mmpan{position:absolute;left:14px;bottom:190px;background:rgba(22,23,26,.93);border-left:4px solid #ED6A5E;padding:8px 10px;color:#C6C5B9;font-size:11px;z-index:2}.ef-mmpan[hidden]{display:none!important}
.ef-mmpan h4{margin:0 0 6px;color:#fff;display:flex;justify-content:space-between;align-items:center}.ef-mmpan h4 button{padding:2px 8px!important;font-size:15px;line-height:1.2;background:#25272B!important;border:1px solid #4A4D53!important;color:#fff}
.ef-root .ef-mmpan h4 button[data-mm=w]{margin-left:auto;font-size:12px;font-weight:700;line-height:1.5}.ef-root .ef-mmpan h4 button[data-mm=w].ef-auf{background:#F2B391!important;border-color:#F2B391!important;color:#231610}.ef-root .ef-mmpan h4 button[data-mm=c]{margin-left:0}.ef-mmpan canvas{display:block;cursor:grab;border:1px solid #33363B;touch-action:none}.ef-mmpan canvas:active{cursor:grabbing}.ef-mmpan p{margin:5px 0 0}
.ef-wibtn{position:absolute;right:14px;top:14px;height:36px;min-width:36px;padding:0 9px!important;display:flex;align-items:center;gap:6px;background:rgba(22,23,26,.88)!important;border:1px solid #44474D!important;color:#fff;z-index:3}
.ef-wibtn em{font-style:normal;font-size:11px;font-weight:700;color:#C6C5B9}.ef-wibtn.ef-auf{background:#2D6CDF!important;border-color:#8DB6FF!important}.ef-wibtn.ef-auf em{color:#fff}
.ef-wipan{position:absolute;right:14px;top:58px;width:min(330px,calc(100vw - 28px));max-height:calc(100vh - 140px);overflow:auto;background:rgba(22,23,26,.94);border-left:4px solid #8DB6FF;padding:10px 12px;color:#C6C5B9;font-size:12px;z-index:3}
.ef-wipan[hidden]{display:none!important}.ef-wipan h4{margin:0 0 6px;color:#fff}.ef-wipan .ef-row{display:block;margin:6px 0}.ef-wipan .ef-row span{display:flex;justify-content:space-between}.ef-wipan .ef-row em{font-style:normal;color:#fff;font-weight:700}.ef-wipan input[type=range]{width:100%}
.ef-wion{display:flex;gap:6px;align-items:center;color:#fff;font-weight:700}.ef-wish{margin:10px 0 2px;padding-top:6px;border-top:1px solid #33363B;color:#fff;font-weight:700}.ef-wioff .ef-row{opacity:.45}
.ef-wipre{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 6px;padding-top:6px;border-top:1px solid #33363B;align-items:center}.ef-wipre span{width:100%;color:#fff;font-weight:700}.ef-wipre button{padding:4px 7px!important;font-size:11px;background:#25272B!important;border:1px solid #4A4D53!important;color:#fff}
.ef-winow{background:#0E0F11;padding:6px 8px;line-height:1.5}.ef-winow b{color:#fff}
.ef-atcs{color:#fff;margin:6px 0 8px;min-height:36px}.ef-atcb{display:flex;gap:6px;flex-wrap:wrap}.ef-atcb button{padding:8px 10px!important;font-weight:700}
.ef-crash{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(80,20,16,.35);pointer-events:none}
.ef-crash[hidden],.ef-fpause[hidden]{display:none!important}.ef-crash h2{margin:0;font:800 56px var(--f-display,system-ui,sans-serif);color:#ED6A5E}.ef-crash p{color:#fff;font-weight:700}
.ef-fpause{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(14,15,17,.55)}.ef-fpause>div{display:flex;flex-direction:column;gap:8px;width:260px;background:#16171A;border-left:4px solid #ED6A5E;padding:16px}
.ef-root .ef-fpause.ef-pgr>div{width:min(560px,calc(100vw - 32px))}.ef-root .ef-fpause .ef-pgraf:not([hidden]){display:block;overflow-y:auto;min-height:0;padding-right:6px}.ef-pgraf label{display:block;margin:12px 0 5px;font-weight:650}.ef-pgraf p{margin:5px 0 0;font-size:12.5px}.ef-pgraf .ef-seg button{text-align:center;padding:8px!important;font-size:14px!important}.ef-spweg{margin-top:8px;width:auto!important;font-size:13px!important;padding:7px 12px!important}.ef-spweg.ef-ja{background:#8E3B34!important;color:#fff!important}.ef-fpause h2{margin:0 0 6px}.ef-fpause button{padding:11px!important;font-size:15px!important;text-align:left}
.ef-mplane{color:#C6C5B9;font-weight:700;margin:-8px 0 8px}
@media (max-width:1100px){.ef-pfd{left:14px;transform:none}}
`;

let A = null;
export function mount(host, lang, stamp) {
  if (A) unmount();
  PR.lang = lang === "en" ? "en" : "de"; PR.stamp = stamp || "";
  if (!document.getElementById("ef-css")) { const s = document.createElement("style"); s.id = "ef-css"; s.textContent = thema(CSS) + LAP_CSS + PF_CSS + LADE_CSS + TASTEN_CSS + HANDY_CSS + SV_CSS + PL_CSS + GR_CSS + MP_CSS + WK_CSS + GF_CSS + ZU_CSS + SP_CSS + MAUS_CSS + INNEN_CSS + LIV_CSS + CK_CSS; document.head.appendChild(s); }
  host.innerHTML = "";
  const root = el("div", "ef-root"); host.appendChild(root);
  const engine = new Engine(root), ui = el("div", "ef-ui"); root.appendChild(ui);
  const settings = Object.assign({ grass: 100 }, store.get(KEYS.settings, {}));
  const world = new World(engine); if (!engine.style) engine.style = new StyleSystem(engine); engine.style.spWelt = engine.spWelt; engine.style.wasser = () => (world.env.wOn ? +world.env.wY || 0 : 0);   /* v0.70 */
  const app = A = { engine: engine, world: world, ui: ui, root: root, input: new Input(), settings: settings, lang: PR.lang, mode: null, modeName: "", raf: 0, last: performance.now() };
  world.veg.setDist(settings.grass); grafikAnwenden(app);   /* Grafikstufe (v0.71) */
  app.go = (name, opts) => {
    if (name !== "flight" || !(opts && opts.karriere)) MP.verlassen(true);   /* v0.52: außerhalb der Karriere gibt es keine Lobby */
    if (app.mode) app.mode.dispose();
    engine.style.wkAus = name === "editor" || name === "planes"; engine.sichtMenu = name === "menu"; app.modeName = name; if (app.ged && name !== "flight") app.ged.zu(); ui.setAttribute("data-mode", name);
    app.mode = name === "editor" ? new Editor(app) : name === "planes" ? new PlaneEditor(app) : name === "flight" ? new Flight(app, opts) : name === "gruenden" ? new Gruendung(app) : name === "wolken" ? new WolkenModus(app) : name === "grafik" ? new GrafikModus(app) : new Menu(app, opts);
  };
  app.toast = (msg, ms) => { if (app.lade) { setTimeout(() => { if (A === app) app.toast(msg, ms); }, 400); return; }   /* hinter dem Ladebildschirm sähe sie niemand: danach zeigen */
    const tEl = el("div", "ef-toast", ""); tEl.textContent = msg; ui.appendChild(tEl); setTimeout(() => tEl.remove(), ms || 2600); };
  if (!window._efGrafik) { window._efGrafik = true; window.addEventListener("ef-heil", (e) => { if (A) A.toast((PR.lang === "en" ? "Picture was black and has been rebuilt (code " : "Das Bild war schwarz und wurde neu aufgebaut (Code ") + e.detail + ")", 9000); }); window.addEventListener("ef-grafik", (e) => { if (A) A.toast((PR.lang === "en" ? "A graphics effect does not run on this graphics card and was skipped: " : "Ein Grafik-Effekt läuft auf dieser Grafikkarte nicht und wurde ausgelassen: ") + e.detail, 15000); }); }   /* v0.73.2, stylepost.js pruefen() */
  const onFull = () => { const u = storeUsage(3); app.toast((PR.lang === "de" ? "Speichern fehlgeschlagen: Browser-Speicher voll (" + kb(u.sum) + "). Größte Einträge: " : "Saving failed: browser storage full (" + kb(u.sum) + "). Largest entries: ") + u.top.map((q) => q[0] + " " + kb(q[1])).join(", "), 7000); };
  window.addEventListener("ef-storefull", onFull); app.onFull = onFull;
  app.lf = new Leistung(app);
  app.onKey = (e) => { if (app.lade) { if (/^(F\d|Tab)/.test(e.code)) return; e.preventDefault(); return; } if (e.code === "KeyL" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range")) { app.lf.schalten(); e.preventDefault(); return; } if (app.mode && app.mode.key && app.mode.key(e)) e.preventDefault(); };
  app.onResize = () => { engine.resize(); app.lf.klemmen(); };
  window.addEventListener("keydown", app.onKey); window.addEventListener("resize", app.onResize);
  /* v0.46: Modus wechseln mit Ladebildschirm. app.go bleibt der direkte Wechsel */
  app.menue = () => laden(app, { titel: t("laMenu"), max: 7000, kuer: 1500, machen: () => app.go("menu") });
  app.flug = (opts) => { const o = opts || {}, s = gewaehlterStart(world, settings.efStart), d = o.planeDef || aktuellesFlugzeug(); return laden(app, { titel: s ? s.name : t("laFlug"), text: d.name || "", bild: flugzeugBild(d), max: 10000, kuer: 3500, machen: () => app.go("flight", o) }); };
  const loop = (now) => {
    app.raf = requestAnimationFrame(loop);
    if (app.lade) { app.last = now; app.lade.tick(); return; }
    if (GQ.fps && now - app.last < 1000 / GQ.fps - 1.5) return;   /* Bildrate begrenzen (v0.71) */
    const dt = Math.max(0.001, Math.min(0.05, (now - app.last) / 1000)); app.last = now;   /* v0.75: nie rückwärts und nie null. Nach dem Ladebild lag „now“ manchmal vor „last“, dann rechnete ein Bild mit negativer Zeit (Flugzeug schoss davon) */
    const lf = app.lf.an ? app.lf : null; if (lf) lf.beginn(now);
    world.update(dt); if (lf) lf.teil("welt"); if (app.mode) app.mode.update(dt); if (app.ged) app.ged.update(dt); if (lf) lf.teil("flug"); engine.render(); if (lf) lf.ende();
  };
  /* v0.46: ein Ladebildschirm für den ganzen Start: Map lesen (Browser-Speicher oder Hauptkarte), Hauptmenü aufbauen, Welt darunter fertig laden */
  let da = false;
  app.ready = laden(app, { text: t("laStart"), max: 15000, kuer: 7000, machen: async () => {
    let c = savedIsCurrent(); if (!c) { await nachlesen(); if (A !== app) return; c = savedIsCurrent(); }   /* nachlesen: Spiel ohne Neuladen der Seite wieder geöffnet (v0.39) */
    if (c && world.fromJSON(c)) { istGespeichert(world, c); da = true; } else {
      /* v0.59: Klappt der Download nicht, wird nachgefragt statt mit einer falschen Map weiterzumachen */
      for (;;) { const ok = await loadStandard(world, PR.stamp, (n, g) => { if (app.lade) app.lade.holt(n, g); }); if (A !== app) return; if (ok) break; if (!app.lade) throw new Error(status.grund); await app.lade.fehler(status.grund); if (A !== app) return; }
      if (!status.kaputt) autosave(world, "start"); }
    app.go("menu");
  } }).then(() => { if (A === app && !da && status.kaputt) app.toast(PR.lang === "en" ? "The saved map could not be read. The main map was loaded; the saved data stays untouched until you edit." : "Die gespeicherte Map konnte nicht gelesen werden. Die Hauptkarte wurde geladen, der alte Stand bleibt liegen, bis du etwas änderst.", 9000); });
  app.raf = requestAnimationFrame(loop);
  window.EFDBG = app;
}
export function unmount() {
  if (!A) return; ladenAbbrechen(A);
  cancelAnimationFrame(A.raf); if (A.onFull) window.removeEventListener("ef-storefull", A.onFull); window.removeEventListener("keydown", A.onKey); window.removeEventListener("resize", A.onResize);
  if (A.modeName === "editor") autosave(A.world, true); if (A.ged) A.ged.zu();
  if (A.mode) A.mode.dispose(); A.input.dispose(); A.engine.dispose(); A.root.remove(); A = null; window.EFDBG = null;
}
