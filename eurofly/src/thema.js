// ===== thema.js · Farben und Formen der Oberfläche (seit Euro Flight Simulator v0.37) =====
// Ein Ort für den Look: Die bisherigen Farben im CSS (main.js) werden beim Laden auf die Palette umgerechnet, danach kommen die Regeln für
// Formen (leicht abgerundet), Flächen (dunkles Nachtblau, leicht durchsichtig, weicher Schatten), Knöpfe, Regler und Fenster.
// Palette „Dämmerung“: Nachtblau als Grund, Nebelblau für Aktives, Aprikose nur für die wichtigste Aktion, Salbei = gut, Honig = Achtung, Koralle = Gefahr.
export const FARBE = {
  grund: "#121924", tief: "#0F151E", flaeche: "#1A2331", feld: "#222D3D", rand: "#33415A", text: "#E9EFF6", leise: "#A6B4C6", still: "#7D8CA1",
  blau: "#7FA9CC", blauTief: "#4F7596", aprikose: "#EFAE8B", gut: "#8DC3A2", achtung: "#E5BF7A", gefahr: "#E5806F"
};
const F = FARBE;
/* alte Farbe → Palette (nur im CSS) */
const TAUSCH = {
  "#ED6A5E": F.blau, "#F6A49B": F.aprikose, "#C6C5B9": F.leise, "#A9ACB2": F.leise, "#8A8E96": F.still, "#8E9198": F.still, "#62929E": F.blauTief, "#7FC8D4": F.blau, "#9CC3CC": F.blau, "#4A6D7C": F.blauTief, "#ECEAE4": F.text, "#F2F0EA": F.text, "#F4F2EC": F.text, "#E8E6DF": F.text,
  "#44474D": F.rand, "#4A4D53": F.rand, "#33363B": "#2A364A", "#33363C": "#2A364A", "#34383C": "#2A364A", "#1B1C1F": F.flaeche, "#1F2125": F.flaeche, "#2A2C30": F.feld, "#2E3035": F.feld, "#26292E": F.feld, "#25272B": F.feld, "#141518": F.tief, "#16171A": F.flaeche, "#15181A": F.tief, "#111214": F.grund, "#0E0F11": F.tief,
  "#33403F": F.feld, "#2E3A39": F.feld, "#26302F": F.flaeche, "#2B3534": F.flaeche, "#2B2E30": F.flaeche, "#2B3A40": F.feld, "#3E4B4C": F.rand, "#3E4C4B": F.rand, "#44514F": F.rand, "#475657": F.rand, "#4A5A5B": F.rand, "#5FCB6E": F.gut, "#9BE7A5": F.gut, "#8DB6FF": F.blau, "#2D6CDF": F.blauTief, "#E8A04A": F.achtung, "#E8C66A": F.achtung, "#E3C567": F.achtung, "#E2B341": F.achtung, "#FF5A4C": F.gefahr
};
const FORM = `
.ef-root{--ef-navy:${F.grund};--ef-teal:${F.blauTief};--ef-teal2:#5F88AB;--ef-ice:#C9DAE8;--ef-terra:${F.aprikose};--ef-panel:rgba(22,30,43,.82);--ef-panel2:rgba(22,30,43,.93);--ef-line:rgba(166,180,198,.14);--ef-line2:rgba(166,180,198,.34);--ef-text:${F.text};--ef-dim:rgba(201,214,228,.7);--ef-r:10px;--ef-r2:7px;background:${F.grund};letter-spacing:.005em}
.ef-root button{border-radius:var(--ef-r2);border-color:rgba(166,180,198,.16);background:rgba(166,180,198,.1);color:${F.text};transition:background .14s,border-color .14s,color .14s}
.ef-root button:hover:not(:disabled){background:rgba(166,180,198,.19);border-color:rgba(166,180,198,.34)}
.ef-root button[aria-pressed=true]{background:${F.blau};border-color:${F.blau};color:${F.tief}}.ef-root button[aria-pressed=true]:hover{background:#93B8D6}
.ef-root button[aria-pressed=true] small,.ef-root button[aria-pressed=true] i,.ef-root button[aria-pressed=true] span,.ef-root button[aria-pressed=true] b{color:${F.tief}}
.ef-root .ef-pri,.ef-root .ef-pri[aria-pressed=true]{background:${F.aprikose};border-color:${F.aprikose};color:#2A1B14}.ef-root .ef-pri:hover:not(:disabled){background:#F5BD9F;border-color:#F5BD9F}
.ef-root button:focus-visible,.ef-root input:focus-visible,.ef-root select:focus-visible{outline:2px solid ${F.blau};outline-offset:2px}
.ef-root input[type=text],.ef-root input[type=password],.ef-root input[type=number],.ef-root select,.ef-root textarea{border-radius:var(--ef-r2);background:${F.tief};border-color:rgba(166,180,198,.2);color:${F.text}}
.ef-root input[type=color]{border-radius:var(--ef-r2);overflow:hidden}
.ef-root input[type=range]{accent-color:${F.blau}}.ef-root input[type=checkbox]{accent-color:${F.blau}}
.ef-root ::-webkit-scrollbar{width:10px;height:10px}.ef-root ::-webkit-scrollbar-thumb{background:rgba(166,180,198,.28);border-radius:8px;border:2px solid transparent;background-clip:padding-box}.ef-root ::-webkit-scrollbar-track{background:transparent}
.ef-seg{border-radius:var(--ef-r2);overflow:hidden;gap:2px}.ef-seg button{border-radius:4px}
/* Fenster und Flächen: gleiche Fläche, runde Ecken, kein farbiger Balken mehr an der Seite */
.ef-panel,.ef-gwpan,.ef-zspan,.ef-appan,.ef-scpan,.ef-mmpan,.ef-wipan,.ef-mbox,.ef-fpause>div,.ef-atcpan,.ef-levers,.ef-bericht,.ef-trwrap,.ef-toast,.ef-loadmap{background:rgba(22,30,43,.88)!important;border:1px solid rgba(166,180,198,.14)!important;border-radius:14px!important;box-shadow:0 10px 32px rgba(6,10,18,.34);backdrop-filter:blur(9px)}
.ef-gwpan,.ef-zspan,.ef-appan,.ef-scpan,.ef-mmpan,.ef-wipan{padding:14px 16px}.ef-gwpan h4,.ef-zspan h4,.ef-appan h4,.ef-scpan h4,.ef-mmpan h4,.ef-wipan h4{font-size:14px;letter-spacing:.01em}
.ef-mmpan canvas{border-radius:var(--ef-r2)}.ef-winow{border-radius:var(--ef-r2);background:rgba(15,21,30,.7)}
.ef-toast{padding:11px 18px;border-radius:999px!important}
.ef-gwbtn{border-radius:var(--ef-r)!important;background:rgba(22,30,43,.82)!important;border:1px solid rgba(166,180,198,.16)!important;font-weight:600;min-width:118px;text-align:left}.ef-gwbtn:hover{background:rgba(40,53,73,.92)!important}
.ef-gwbtn.ef-auf{background:${F.blau}!important;border-color:${F.blau}!important;color:${F.tief}}
.ef-wibtn{border-radius:var(--ef-r)!important;background:rgba(22,30,43,.82)!important;border:1px solid rgba(166,180,198,.16)!important}.ef-wibtn.ef-auf{background:${F.blau}!important;color:${F.tief}!important}.ef-wibtn.ef-auf em{color:${F.tief}}
.ef-wepan .ef-wernd{width:100%;padding:10px!important;margin:4px 0 8px}.ef-wechips{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:6px}.ef-wechips button{padding:7px 4px!important;font-size:12px}
.ef-wepan .ef-wion{margin-top:12px;padding-top:10px;border-top:1px solid rgba(166,180,198,.14);font-weight:600}
.ef-fwarn b{border-radius:8px;border-width:1px!important;background:rgba(22,30,43,.86)!important;color:${F.leise};border-color:rgba(166,180,198,.2)!important}
.ef-fwarn .ef-wred{color:#fff!important;background:rgba(190,82,68,.88)!important;border-color:rgba(255,190,178,.4)!important}.ef-fwarn .ef-wamber{color:${F.achtung}!important;border-color:rgba(229,191,122,.45)!important}.ef-fwarn .ef-wgreen{color:${F.gut}!important;border-color:rgba(141,195,162,.45)!important}
.ef-lslot{border-radius:8px}.ef-lhandle{border-radius:6px;background:${F.blau};border-color:rgba(255,255,255,.35)}.ef-gwheel{border-radius:50%;background:${F.text}}.ef-glights span{border-radius:50%}
.ef-glights .ef-gok{background:${F.gut};border-color:${F.gut}}.ef-glights .ef-gmov{background:${F.achtung};border-color:${F.achtung}}.ef-glights .ef-gbad{background:${F.gefahr};border-color:${F.gefahr};box-shadow:0 0 10px ${F.gefahr}}
.ef-fhelp{border-radius:12px;background:rgba(22,30,43,.6)!important;padding:12px 14px!important;line-height:1.55}.ef-pfd,.ef-levers,.ef-fhelp{transition:opacity .5s}.ef-absturz :is(.ef-pfd,.ef-levers,.ef-fhelp){opacity:0;pointer-events:none}
.ef-pfd{border-radius:14px;box-shadow:0 10px 32px rgba(6,10,18,.34)}
.ef-scl i{border-radius:4px}@media(min-width:1260px){.ef-root .ef-levers{padding-right:30px}}.ef-root .ef-ab{display:inline-flex;align-items:center;gap:8px;white-space:nowrap;font-size:13px;color:${F.leise}}.ef-root .ef-ab select{width:auto;min-width:104px;margin:0}.ef-root .ef-tools button:not([aria-pressed=true]){background:rgba(22,30,43,.88)}.ef-root .ef-tools button:not([aria-pressed=true]) i{color:${F.leise}}.ef-root .ef-gwwarn{color:${F.gefahr}}.ef-bred,.ef-bgrid .ef-bred,.ef-resbad,.ef-bad,.ef-zstime.ef-bad{color:${F.gefahr}!important}.ef-bgrid .ef-bamb{color:${F.achtung}!important}
/* Unfallbericht: rechts am Rand statt in der Mitte, damit man das Wrack sieht */
.ef-bericht{left:auto;right:16px;top:70px;transform:none;width:min(390px,calc(100vw - 32px));padding:18px 20px;pointer-events:auto}.ef-bericht h2{font-size:23px;letter-spacing:-.01em}.ef-bgrid{grid-template-columns:1fr;gap:0}.ef-bgrid div{border-bottom-color:rgba(166,180,198,.12);padding:5px 0}
.ef-bbtn{display:flex;gap:8px;margin-top:14px}.ef-bbtn button{flex:1;padding:10px!important}
/* Pause und Menü */
.ef-fpause{background:rgba(12,17,26,.5);backdrop-filter:blur(3px)}.ef-fpause>div{width:290px;padding:20px;gap:7px}.ef-fpause h2{font-size:22px;letter-spacing:-.01em}.ef-fpause button{border-radius:9px;font-weight:600}
.ef-mbox{padding:28px 28px 22px!important}.ef-mbox h1,.ef-menu .ef-mbox h1{letter-spacing:-.02em;font-size:46px}.ef-menu .ef-mbox h1 span{color:${F.aprikose}}.ef-root .ef-menu .ef-mb.ef-pri{background:${F.aprikose};color:#2A1B14}.ef-root .ef-menu .ef-mb{background:rgba(166,180,198,.1)}.ef-mb{border-radius:10px!important;font-weight:650!important}.ef-set{border-radius:10px}.ef-menu{background:linear-gradient(90deg,rgba(18,25,36,.66),rgba(18,25,36,.2) 36%,rgba(18,25,36,0) 56%)}
.ef-cbsec{border-radius:10px;overflow:hidden}.ef-drag h4::after{color:rgba(166,180,198,.5)}

/* Startplatz-Wahl */
.ef-start{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;background:rgba(12,17,26,.55);backdrop-filter:blur(5px);padding:16px}
.ef-stbox{width:min(1010px,100%);max-height:100%;display:flex;flex-direction:column;background:rgba(22,30,43,.95);border:1px solid rgba(166,180,198,.16);border-radius:18px;box-shadow:0 24px 70px rgba(4,8,15,.5);padding:22px}
.ef-stbox header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:16px}.ef-stbox h2{margin:0;font-size:25px;letter-spacing:-.02em;color:${F.text}}.ef-stbox header p{margin:4px 0 0;color:${F.leise}}.ef-root .ef-stx{border:0;background:transparent;font-size:16px;color:${F.leise};padding:6px 10px}
.ef-stgrid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px;min-height:0}.ef-stmap{width:100%;aspect-ratio:1;max-height:min(520px,calc(100vh - 170px));object-fit:contain;border-radius:12px;display:block}
.ef-stside{display:flex;flex-direction:column;gap:12px;min-height:0;max-height:min(520px,calc(100vh - 170px))}.ef-stliste{display:flex;flex-direction:column;gap:6px;max-height:210px;overflow:auto;flex:none}
.ef-root .ef-stliste button{display:flex;flex-direction:column;gap:2px;text-align:left;padding:9px 13px;border-radius:9px}.ef-stliste b{font-size:14px}.ef-stliste small{color:${F.leise};font-weight:500}
.ef-stbahnen{overflow:auto;display:flex;flex-direction:column;gap:12px;flex:1;min-height:0}.ef-stbahn h4{margin:0 0 6px;font-size:13px;color:${F.text}}.ef-stbahn h4 small{color:${F.still};font-weight:500;margin-left:4px}
.ef-stend{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ef-root .ef-stend button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;padding:10px 13px;border-radius:10px;font-weight:500}.ef-stend b{font-size:20px;letter-spacing:-.01em}.ef-stend small{display:flex;flex-direction:column;color:${F.leise}}.ef-stend em{color:${F.aprikose};font-weight:700;margin-left:3px}.ef-root .ef-stend button[aria-pressed=true]{background:${F.aprikose};border-color:${F.aprikose}}.ef-root .ef-stend button[aria-pressed=true] em{color:#7A3D20}
.ef-stend .ef-gut{color:${F.gut}}.ef-stend .ef-schl{color:${F.achtung}}.ef-root .ef-stgo{padding:14px!important;font-size:16px!important;border-radius:11px}.ef-stleer{color:${F.leise};line-height:1.5}
.ef-root .ef-stend button[aria-pressed=true] .ef-gut{color:#1F5A3C}.ef-root .ef-stend button[aria-pressed=true] .ef-schl{color:#8A2A1E}.ef-stflz{display:flex;gap:10px;overflow-x:auto;margin:0 0 16px;padding-bottom:4px;flex:none}.ef-root .ef-stflz button{flex:0 0 196px;display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;padding:10px 12px;border-radius:10px}.ef-stflz img{width:100%;height:50px;object-fit:contain;margin-bottom:4px;pointer-events:none}.ef-stflz b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.ef-stflz small{color:${F.leise};font-weight:500;white-space:nowrap}
.ef-stmitf .ef-stmap{max-height:min(520px,calc(100vh - 320px))}.ef-stmitf .ef-stside{max-height:min(520px,calc(100vh - 320px))}.ef-stmitf .ef-stliste{max-height:150px}.ef-stbahn em.ef-schl{font-style:normal;color:${F.achtung};font-weight:600;margin-left:6px}
@media (max-width:760px){.ef-stgrid{grid-template-columns:1fr;overflow:auto}.ef-stmap{max-height:38vh}.ef-stside{max-height:none}}
@media (prefers-reduced-motion:reduce){.ef-root button{transition:none}}
`;
export function thema(css) {
  let s = css.replace(/#[0-9A-Fa-f]{6}\b/g, (h) => TAUSCH[h.toUpperCase()] || h).replace("border-radius:0!important;", "").replace(/rgba\(22,23,26,/g, "rgba(22,30,43,").replace(/rgba\(14,15,17,/g, "rgba(12,17,26,");
  return s + FORM;
}
