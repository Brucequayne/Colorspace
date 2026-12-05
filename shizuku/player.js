/* Shizuku – player.js
   Der Samurai.
   Laufen WASD · Blick zur Maus (8 Richtungen) · Leertaste Dash (kostet 33 % Energie)
   Katana: Linksklick tippen = Hieb, Linksklick halten = Stich aufladen (loslassen = Stich),
           Shift + Linksklick = Drehhieb, Rechtsklick Block (Q / E + Rechtsklick: Parade / Ausweichschritt),
           Rechtsklick halten + Linksklick = Konter (pariert im richtigen Moment, dann starker Gegenschlag)
   Yumi:   Linksklick halten zum Spannen, loslassen zum Schießen
   Waffe wechseln: 1 / 2 oder Mausrad.
   Leben und Energie: Energie lädt nach 2 s ohne Angriff oder Dash. Blocken kostet Energie. */
(function () {
  var SZ = window.SZ, m = SZ.m, TAU = Math.PI * 2;
  var R = 4;

  function Player(world, x, y) {
    var C = SZ.PLAYER;
    this.world = world;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    world.player = this;
    this.face = Math.PI / 2; this.dir = 2; this.bodyAng = this.face;
    this.slots = SZ.loadout.slots(); this.wi = 0; this.weapon = SZ.WEAPONS[this.slots[0]];
    this.act = null; this.guard = null;
    this.combo = 0; this.comboSide = 1; this.queued = false; this.comboT = 0;
    this.walkPh = 0; this.stepT = 0; this.idleT = 0;
    this.trail = [];
    this.appear = 1; this.control = true;
    this.inv = 0; this.hitstop = 0; this.flash = 0;
    this.hp = this.hpMax = C.hp; this.en = this.enMax = C.energy; this.enT = 99;
    this.mana = this.manaMax = C.mana; this.manaT = 99; this.manaFlash = 0;
    this.sphere = null; this.airBuff = 0; this.falling = null; this.safe = [x, y];
    this.perks = {}; this.duty = 0; this.rageT = 0; this.hitWave = false; this.honor = 0;   // Perks (perks.js)
    this.dead = false; this.deadT = 0;
    this.hair = new SZ.samurai.Hair(8, 2.1);
    this.sword = null;
    this.element = SZ.loadout.element();   // "water" oder "none"
    this.throwCd = 0;
    this.inputLock = false;                // true: Maus für den Element-Modus reserviert (keine Angriffe)
    this.sheathed = true;     // Stage-Beginn: Katana steckt in der Scheide, erster Linksklick zieht es
  }
  var P = Player.prototype;

  P.modeIndex = function (I) { return I.down("q") ? 1 : I.down("e") ? 2 : 0; };
  P.setWeapon = function (i) {
    var n = this.slots.length; i = ((i % n) + n) % n;
    if (i === this.wi) { this.wantW = null; return; }
    if (this.act && (this.act.type === "atk" || this.act.type === "draw" || this.act.type === "loose" || this.act.type === "punch")) { this.wantW = i; return; }
    if (this.act && (this.act.type === "beam" || this.act.type === "wcharge" || this.act.type === "acharge")) this.act = null;   // Strahl/Laden endet beim Wechsel
    if (this.world.airArts) this.world.airArts.endStorm(this);
    this.wantW = null; this.wi = i; this.weapon = SZ.WEAPONS[this.slots[i]]; this.press = null;
  };
  P.spend = function () { this.enT = 0; };
  P.air = function () { return this.element === "air"; };
  // Mana verbrauchen (Element-Angriffe). false, wenn nicht genug da ist
  P.useMana = function (c) { c *= SZ.perk.mana(this); if (this.mana < c) return false; this.mana -= c; this.manaT = 0; return true; };

  P.startAttack = function (kind, charge) {
    var A = SZ.ATTACKS[kind], w = this.weapon, sp = (w.speed || 1) * SZ.perk.atkSpeed(this);
    charge = charge || 0;
    if (kind === "kesa") { if (this.combo >= (A.combo || 1)) this.combo = 0; this.comboSide = this.combo % 2 === 0 ? 1 : -1; this.combo++; }
    else this.combo = 0;
    var arc = (A.arcDeg || w.arc * (A.arcMul || 1) * (kind === "kesa" && this.combo === 3 ? 1.25 : 1)) * Math.PI / 180;
    this.act = { type: "atk", kind: kind, A: A, t: 0, ang: this.face, arc: arc, side: kind === "kaeshi" ? 1 : this.comboSide, hits: [],
      wind: A.wind / sp, swing: A.swing / sp, rec: A.rec / sp, dmg: w.dmg * A.dmgMul * ((w.kindMul && w.kindMul[kind]) || 1) * (1 + charge * (A.chargeDmg || 0)), countered: false,
      charge: charge, lunge: A.lunge + charge * (A.chargeLunge || 0), reachBonus: (A.reachBonus || 0) + charge * (A.chargeReach || 0) };
    this.trail = [];
    this.spend();
    if (kind !== "kaeshi") SZ.audio.play(kind === "tsuki" || kind === "dashstab" ? "thrust" : kind === "kaiten" ? "swing_e" : "swing", { x: this.x });
    if (this.airBuff > 0) SZ.airArts(this.world).gust(this, this.face);   // Sturmklinge: Windstoß hinterher
  };
  // Dash-Hieb (seit v0.30): während des Aufladens Leertaste → Stich im Dash. Schaden wie der Stich (bei bisheriger Ladung), kostet einen Dash.
  // Läuft immer in Zielrichtung (Fadenkreuz), kurz unverwundbar wie beim Dash. Rückgabe false = zu wenig Energie.
  P.startDashStrike = function (charge) {
    var C = SZ.PLAYER, airy = this.air(), cost = SZ.perk.dashCost(this) * (airy ? SZ.AIR_ART.passive.dash : 1);
    if (this.en < cost - 0.01) return false;
    this.en -= cost;
    this.startAttack("dashstab", charge);
    var ac = this.act; ac.kind = "tsuki"; ac.dashStrike = true;   // zählt überall (Treffer, Rückstoß, Knock, Pose) wie ein Stich
    ac.dmg *= (this.weapon.kindMul && this.weapon.kindMul.tsuki) || 1;
    this.inv = Math.max(this.inv, ac.wind + ac.swing + 0.04);
    var w = this.world;
    w.parts.swirl(this.x, this.y, 7, 1, 0.6); w.parts.dust(this.x, this.y, 5); w.push(this.x, this.y, 22, 3, 0.6);
    SZ.audio.play("dash", { x: this.x });
    return true;
  };
  P.startParry = function () { this.act = { type: "parry", t: 0, B: SZ.BLOCKS.ukenagashi, ang: this.face }; };
  P.startDodge = function (ix, iy) {
    var B = SZ.BLOCKS.ashisabaki, a = ix || iy ? Math.atan2(iy, ix) : this.face + Math.PI;
    this.act = { type: "dodge", t: 0, B: B, ang: a };
    this.inv = B.dur; SZ.audio.play("dodge", { x: this.x });
  };
  P.startDash = function (ix, iy) {
    var C = SZ.PLAYER;
    // Luft-Element: luftiger Dash – kostet 25 % weniger Energie (bei voller Energie ein Dash mehr) und trägt etwas weiter
    var airy = this.air(), cost = SZ.perk.dashCost(this) * (airy ? SZ.AIR_ART.passive.dash : 1);
    if (this.en < cost - 0.01) return;
    this.en -= cost; this.spend();
    var a = ix || iy ? Math.atan2(iy, ix) : this.face;
    this.act = { type: "dash", t: 0, ang: a, dur: C.dashTime * (airy ? 1.2 : 1), airy: airy };
    this.inv = C.dashTime + 0.06;
    var w = this.world;
    w.parts.swirl(this.x, this.y, 7, 1, 0.6); w.parts.swirl(this.x, this.y, 4, -1, 0.5);
    w.parts.dust(this.x, this.y, 5);
    w.push(this.x, this.y, 22, 3, 0.6);
    SZ.audio.play("dash", { x: this.x });
  };
  // Element-Fähigkeit ausführen: fx ist ein Effekt mit pose(), update(), draw() (siehe element-water.js).
  // dur: nur so lange steht der Samurai in Pose (z. B. Wasserfessel im Kampf); ohne dur bis der Effekt fertig ist.
  P.startCast = function (fx, dur) {
    if (!dur && this.weapon.sheath && !this.sheathed) { this.sheathed = true; SZ.audio.play("unsheathe", { x: this.x, rate: 1.25, vol: 0.7 }); }
    this.world.fx.push(fx);
    this.act = { type: "cast", t: 0, fx: fx, dur: dur || 0 }; this.guard = null; this.press = null;
    if (this.drawSnd) { this.drawSnd.stop(0.05); this.drawSnd = null; }
    return fx;
  };
  P.isParrying = function () {
    var a = this.act;
    return !!a && ((a.type === "parry" && a.t < a.B.window) || (a.type === "atk" && a.kind === "kaeshi" && a.t < a.wind));
  };

  // Wurfwaffe: ein Stern bzw. Messer in Blickrichtung
  P.throwItem = function () {
    var W = this.weapon, a = this.face, w = this.world;
    w.addArrow({ kind: W.proj, x: this.x + Math.cos(a) * 6, y: this.y + Math.sin(a) * 4, z: 13, vx: Math.cos(a) * W.speed, vy: Math.sin(a) * W.speed, ang: a,
      dmg: W.dmg, power: 0.2, knock: W.knock, drop: 0, range: W.range, dist: 0, lastFx: 0, hit: [], trail: [], spin: Math.random() * 6 });
    this.throwCd = 1 / W.rate / (this.air() ? SZ.AIR_ART.passive.rate : 1);   // Luft: 30 % schnellere Feuerrate
    this.act = { type: "throw", t: 0, dur: Math.min(0.16, 0.8 / W.rate) };
    this.spend();
    SZ.audio.play("swing", { x: this.x, rate: W.proj === "star" ? 1.45 : 1.2, vol: 0.55 });
  };

  // Bogen: Pfeil lösen
  P.loose = function (charge) {
    var W = this.weapon, c = m.clamp(charge, 0, 1), w = this.world;
    var spd = m.lerp(W.speed[0], W.speed[1], c * c) * (this.air() ? SZ.AIR_ART.passive.arrow : 1), dmg = m.lerp(W.dmg[0], W.dmg[1], c * c);   // Luft: Pfeile 40 % schneller
    var a = this.face, sx = this.x + Math.cos(a) * 7, sy = this.y + Math.sin(a) * 5;
    w.addArrow({ x: sx, y: sy, z: 15, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, ang: a, dmg: dmg, power: c, drop: c > 0.6 ? 0 : 14 * (1 - c), dist: 0, lastFx: 0, hit: [], trail: [],
                 homing: c >= 0.95 && SZ.perk.n(this, "praezision") > 0 });   // Präzision: voll gespannt lenkt leicht nach
    this.act = { type: "loose", t: 0, dur: 0.24, c: c };
    this.spend();
    this.vx -= Math.cos(a) * 30 * c; this.vy -= Math.sin(a) * 30 * c;
    if (c > 0.8) {
      // Theatralisch: Druckwelle, Wirbel, kurze Zeitlupe
      w.shake = 3.5;
      w.parts.ring(this.x, this.y, 22, 0.5, "rgba(245,240,226,");
      w.parts.swirl(this.x, this.y, 10, 1, 0.8); w.parts.swirl(this.x, this.y, 6, -1, 0.7);
      for (var i = 0; i < 6; i++) { var b = a + Math.PI + (Math.random() - 0.5) * 1.6; w.parts.wind(this.x + Math.cos(b) * 4, this.y - 8 + Math.sin(b) * 3, b, 8 + Math.random() * 8, 0.35, 0.6); }
      w.push(this.x, this.y, 30, 3, 0.8);
      w.parts.dust(this.x, this.y, 6);
      SZ.main.slowmo(0.3, 0.14);
      SZ.audio.play("bow_strong", { x: this.x });
    } else SZ.audio.play("bow", { x: this.x, rate: 0.94 + c * 0.12, vol: 0.6 + c * 0.4 });
  };

  P.update = function (dt, I) {
    var w = this.world, a = w.arena, C = SZ.PLAYER;
    if (this.throwCd > 0) this.throwCd -= dt;
    if (this.dead) { this.deadT += dt; this.hair.update(dt, this.hair.anchor(this.bodyAng, this.x, this.y, 0), w.wind, w.clock); return; }
    if (this.falling) { this.updateFall(dt); return; }
    if (this.inv > 0) this.inv -= dt;
    if (this.flash > 0) this.flash -= dt * 4;
    this.enT += dt;
    if (this.enT > C.regenDelay) this.en = Math.min(this.enMax, this.en + C.regenRate * SZ.perk.enRegen(this) * dt);
    if (this.rageT > 0) this.rageT -= dt;
    this.manaT += dt; if (this.manaFlash > 0) this.manaFlash -= dt;
    if (this.manaT > C.manaDelay) this.mana = Math.min(this.manaMax, this.mana + C.manaRegen * SZ.perk.manaRegen(this) * dt);

    var ix = 0, iy = 0, Wp = this.weapon, ac = this.act;
    if (this.control) {
      if (I.down("a") || I.down("ArrowLeft")) ix -= 1;
      if (I.down("d") || I.down("ArrowRight")) ix += 1;
      if (I.down("w") || I.down("ArrowUp")) iy -= 1;
      if (I.down("s") || I.down("ArrowDown")) iy += 1;
      var il = Math.sqrt(ix * ix + iy * iy); if (il) { ix /= il; iy /= il; }
      if (I.hit("1")) this.setWeapon(0);
      if (I.hit("2")) this.setWeapon(1);
      if (I.hit("3") && this.slots.length > 2) this.setWeapon(2);
      if (w.airArts && w.airArts.storm && this.weapon.type !== "element") w.airArts.endStorm(this);
      if (I.wheel && !ac) this.setWeapon(this.wi + (I.wheel > 0 ? 1 : -1));
      if (this.wantW != null) this.setWeapon(this.wantW);
      Wp = this.weapon;
      if (Wp.type === "bow" || Wp.type === "throw") this.press = null;
      var lock = ac && (ac.type === "cast" || ac.type === "asummon" || ac.type === "beam" || ac.type === "punch" || ac.type === "aslash" || ac.type === "awhirl" || ac.type === "atk" || ac.type === "unsheathe" || ac.type === "dash" || ac.type === "hurt" || ac.type === "dodge");
      if (!lock) this.face = Math.atan2(I.my - (this.y - 12), I.mx - this.x);
      if (I.hit(" ") && ac && ac.type === "charge" && !this.inputLock) {   // Dash-Hieb: aufgeladener Stich + Leertaste
        if (this.startDashStrike(SZ.m.clamp(ac.t / SZ.ATTACKS.tsuki.chargeTime, 0, 1))) { this.press = null; ac = this.act; }
      } else if ((I.hit(" ")) && !(ac && ac.type === "cast") && (!ac || ac.type === "loose" || ac.type === "charge" || ac.type === "punch" || ac.type === "wbolt" || ac.type === "wcharge" || ac.type === "beam" || ac.type === "aslash" || ac.type === "acharge" || ac.type === "asummon" || (ac.type === "atk" && ac.t > ac.wind + ac.swing))) { this.startDash(ix, iy); ac = this.act; }
      var mi = this.modeIndex(I);
      if (this.inputLock || (ac && ac.type === "cast")) {
        // Element-Modus bzw. Beschwörung: keine Angriffe oder Blocks
      } else if (Wp.type === "element") {
        // Element-Slot: Faust, Geschosse, Strahl (element-water.js)
        this.guard = null; this.press = null;
        if (Wp.el === "water") SZ.waterArts(w).input(this, dt, I);
        if (Wp.el === "air") SZ.airArts(w).input(this, dt, I);
        ac = this.act;
      } else if (Wp.type === "throw") {
        // Wurfwaffe: gehalten = Dauerfeuer mit der Feuerrate
        if (I.lmb && this.throwCd <= 0 && (!ac || ac.type === "throw")) { this.throwItem(); ac = this.act; }
      } else if (Wp.type === "bow") {
        this.guard = null;
        if (!ac && I.lmbHit) { this.act = ac = { type: "draw", t: 0, full: false }; this.drawSnd = SZ.audio.play("bow_draw", { x: this.x }); }
        if (ac && ac.type === "draw" && !I.lmb) {
          if (this.drawSnd) { this.drawSnd.stop(0.06); this.drawSnd = null; }
          if (ac.t >= Wp.minDraw) this.loose(ac.t / Wp.full); else this.act = null;
          ac = this.act;
        }
      } else {
        // Katana
        if (I.lmbHit && this.sheathed && Wp.sheath) {
          if (!ac) { this.act = ac = { type: "unsheathe", t: 0, dur: 0.5, drawn: false }; SZ.audio.play("unsheathe", { x: this.x }); }
        } else if (I.lmbHit) {
          if (!ac && this.guard) this.startAttack("kaeshi");
          else if (!ac && I.down("Shift")) this.startAttack("kaiten");
          else if (!ac) this.press = { t: 0, charging: false };      // Tippen oder Halten? Entscheidet sich beim Loslassen
          else if (ac.type === "atk" && ac.kind === "kesa" && ac.t > ac.wind) this.queued = true;
          ac = this.act;
        }
        // Linksklick gehalten: nach 0,16 s Stich aufladen; losgelassen: Hieb bzw. Stich
        if (this.press) {
          var pr = this.press; pr.t += dt;
          if (!I.lmb) {
            if (pr.charging && this.act && this.act.type === "charge") { var cc = SZ.m.clamp(this.act.t / SZ.ATTACKS.tsuki.chargeTime, 0, 1); this.act = null; this.startAttack("tsuki", cc); }
            else if (!pr.charging && !this.act) this.startAttack("kesa");
            this.press = null; ac = this.act;
          } else if (!pr.charging && pr.t >= 0.16 && !this.act) { pr.charging = true; this.act = ac = { type: "charge", t: 0, full: false }; this.spend(); }
          else if (pr.charging && (!this.act || this.act.type !== "charge")) this.press = null;
        }
      }
      this.guard = null;
      if (!ac && I.rmb && !this.inputLock && Wp.type !== "throw" && Wp.type !== "element" && !(this.sheathed && Wp.sheath)) {   // Wurfwaffen können nicht blocken
        var bk = Wp.blocks[mi];
        if (bk === "kamae") this.guard = "kamae";
        else if (I.rmbHit && bk === "ukenagashi") this.startParry();
        else if (I.rmbHit && bk === "ashisabaki") this.startDodge(ix, iy);
      }
    }

    // Bewegung und Aktionen
    // Erschöpft: Energie ganz leer → 25 % langsamer, bis sie wieder lädt
    this.exhausted = this.en < 1 && this.enT < C.regenDelay;
    var tileSpd = (this.element === "water" && a.tilePx(this.x, this.y) === "w") ? 1 : a.speedAt(this.x, this.y);   // Wasser-Element: kein Tempoverlust im Wasser
    var spd = C.walk * (this.exhausted ? C.exhaustMul : 1) * tileSpd * SZ.perk.move(this);
    if (w.gale) spd *= SZ.gale.factor(w, ix, iy, "player");   // Winde: Rückenwind bis +20 %, Gegenwind bremst nicht
    var tx = ix * spd, ty = iy * spd;
    if (this.guard) { tx *= SZ.BLOCKS.kamae.moveMul; ty *= SZ.BLOCKS.kamae.moveMul; }
    ac = this.act;
    var snap = 14;
    if (ac) {
      ac.t += dt;
      if (ac.type === "atk") {
        if (ac.kind === "kaeshi" && ac.t >= ac.wind && ac.t - dt < ac.wind) SZ.audio.play("swing", { x: this.x, rate: ac.countered ? 0.92 : 1 });
        tx *= 0.3 / Wp.weight; ty *= 0.3 / Wp.weight;
        if (ac.t > ac.wind && ac.t < ac.wind + ac.swing) {
          var lk = ac.lunge * (1 - (ac.t - ac.wind) / ac.swing);
          tx += Math.cos(ac.ang) * lk; ty += Math.sin(ac.ang) * lk;
          if (ac.dashStrike) {   // Dash-Hieb: voller Dash-Schwung, Nachbilder und Windstreifen
            tx = Math.cos(ac.ang) * lk; ty = Math.sin(ac.ang) * lk; snap = 40;
            if (Math.floor(ac.t / 0.03) !== Math.floor((ac.t - dt) / 0.03)) {
              w.parts.ghost(this.sprite(), this.x, this.y);
              w.parts.wind(this.x + (Math.random() - 0.5) * 6, this.y - 4 - Math.random() * 14, ac.ang, 10 + Math.random() * 8, 0.3, 0.7);
              w.push(this.x, this.y, 16, 3, 0.5);
              if (a.tilePx(this.x, this.y) === "w") w.parts.splash(this.x, this.y, 3, 0.5); else w.parts.dust(this.x, this.y, 1);
            }
          }
        }
        var end = ac.wind + ac.swing + ac.rec;
        if (this.queued && ac.t > ac.wind + ac.swing * 0.8 && this.combo < (ac.A.combo || 1)) { this.queued = false; this.face = Math.atan2(I.my - (this.y - 12), I.mx - this.x); this.startAttack("kesa"); ac = this.act; }
        else if (ac.t >= end) { this.act = null; if (ac.kind === "kesa") this.comboT = 0.25; else this.combo = 0; }
      } else if (ac.type === "parry") {
        tx *= 0.25; ty *= 0.25;
        if (ac.t > ac.B.window + ac.B.rec) this.act = null;
      } else if (ac.type === "dodge") {
        var dd = ac.t < ac.B.dur ? ac.B.speed * (1 - ac.t / ac.B.dur * 0.6) : 0;
        tx = Math.cos(ac.ang) * dd; ty = Math.sin(ac.ang) * dd; snap = 30;
        if (ac.t < ac.B.dur && Math.floor(ac.t / 0.04) !== Math.floor((ac.t - dt) / 0.04)) w.parts.ghost(this.sprite(), this.x, this.y);
        if (ac.t > ac.B.dur + ac.B.rec) this.act = null;
      } else if (ac.type === "dash") {
        var ds = ac.t < ac.dur ? C.dashSpeed * (1 - ac.t / ac.dur * 0.45) : 0;
        tx = Math.cos(ac.ang) * ds; ty = Math.sin(ac.ang) * ds; snap = 40;
        if (ac.airy && ac.t < ac.dur && Math.floor(ac.t / 0.03) !== Math.floor((ac.t - dt) / 0.03)) SZ.airArts(w).dashTrail(this, ac.ang);
        if (ac.t < ac.dur) {
          if (Math.floor(ac.t / 0.03) !== Math.floor((ac.t - dt) / 0.03)) {
            w.parts.ghost(this.sprite(), this.x, this.y);
            w.parts.wind(this.x + (Math.random() - 0.5) * 6, this.y - 4 - Math.random() * 14, ac.ang, 10 + Math.random() * 8, 0.3, 0.7);
            w.push(this.x, this.y, 16, 3, 0.5);
            if (a.tilePx(this.x, this.y) === "w") w.parts.splash(this.x, this.y, 3, 0.5); else w.parts.dust(this.x, this.y, 1);
          }
        } else if (ac.t > ac.dur + 0.08) { this.act = null; w.parts.swirl(this.x, this.y, 5, -1, 0.45); }
      } else if (ac.type === "draw") {
        tx *= Wp.drawMove; ty *= Wp.drawMove;
        if (this.air()) ac.t += dt * (SZ.AIR_ART.passive.draw - 1);   // Luft: Bogen 30 % schneller gespannt
        if (!ac.full && ac.t >= Wp.full) { ac.full = true; w.parts.swirl(this.x, this.y, 6, 1, 0.5); }
      } else if (ac.type === "loose") {
        tx *= 0.5; ty *= 0.5;
        if (ac.t > ac.dur) this.act = null;
      } else if (ac.type === "charge") {
        tx *= 0.5; ty *= 0.5;
        if (!ac.full && ac.t >= SZ.ATTACKS.tsuki.chargeTime) {
          ac.full = true; w.parts.swirl(this.x, this.y, 6, 1, 0.5);
          var gp = this.swordPose(), tp = SZ.samurai.proj(gp.hand[0] + Math.cos(gp.ang) * 13, gp.hand[1] + Math.sin(gp.ang) * 13, gp.hand[2]);
          w.parts.spark(this.x + tp.x, this.y + tp.y + 6, 6, 5, "#FFFFFF");
        }
      } else if (ac.type === "unsheathe") {
        tx *= 0.6; ty *= 0.6;
        if (!ac.drawn && ac.t >= 0.32) {
          ac.drawn = true; this.sheathed = false;
          var gp = this.swordPose(), tip = SZ.samurai.proj(gp.hand[0] + Math.cos(gp.ang) * 12, gp.hand[1] + Math.sin(gp.ang) * 12, gp.hand[2] - 6);
          w.parts.spark(this.x + tip.x, this.y + tip.y + 4, 4, 5, "#FFFFFF");
          w.parts.swirl(this.x, this.y, 6, 1, 0.45);
        }
        if (ac.t >= ac.dur) this.act = null;
      } else if (ac.type === "cast") {
        tx = ty = 0;
        if (ac.fx.done || (ac.dur && ac.t >= ac.dur)) this.act = null;
      } else if (ac.type === "punch") {
        tx *= 0.7; ty *= 0.7;
        if (ac.t >= ac.dur) { this.act = null; if (ac.queued) { this.face = Math.atan2(I.my - (this.y - 12), I.mx - this.x); SZ.waterArts(w).punch(this); } }
      } else if (ac.type === "aslash") {
        tx *= 0.75; ty *= 0.75;
        if (ac.t >= ac.dur) { this.act = null; if (ac.queued) { this.face = Math.atan2(I.my - (this.y - 12), I.mx - this.x); SZ.airArts(w).slash(this); } }
      } else if (ac.type === "awhirl") {
        tx *= 0.5; ty *= 0.5;
        if (ac.t >= ac.dur) this.act = null;
      } else if (ac.type === "acharge") {
        tx *= 0.7; ty *= 0.7;
      } else if (ac.type === "asummon") {
        tx *= 0.35; ty *= 0.35;                   // Sturm lenken: langsam, Blick zum Tornado
      } else if (ac.type === "wbolt") {
        tx *= 0.8; ty *= 0.8;
        if (ac.t > ac.dur) this.act = null;
      } else if (ac.type === "wcharge") {
        tx *= 0.5; ty *= 0.5;
      } else if (ac.type === "beam") {
        tx *= 0.35; ty *= 0.35;                   // beim Strahl langsam, aber lenkbar
      } else if (ac.type === "throw") {
        tx *= 0.75; ty *= 0.75;
        if (ac.t > ac.dur) this.act = null;
      } else if (ac.type === "hurt") {
        tx = ty = 0; snap = 6;
        if (ac.t > ac.dur) this.act = null;
      }
    } else if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }

    var k = Math.min(1, dt * snap);
    this.vx += (tx - this.vx) * k; this.vy += (ty - this.vy) * k;
    // Dash, Ausweichschritt und Rückstoß sind erzwungene Bewegung: dabei kann man über die Kante stürzen
    var forced = ac && (ac.type === "dash" || ac.type === "dodge" || ac.type === "hurt");
    var np = a.move(this.x, this.y, this.vx * dt, this.vy * dt, R, w.solids, forced);
    var moved = m.dist(this.x, this.y, np.x, np.y);
    this.x = np.x; this.y = np.y;
    if (a.tilePx(this.x, this.y) === "v") { this.startFall(); return; }
    if (!forced && a.walkable(this.x, this.y, 8)) { this.safe[0] = this.x; this.safe[1] = this.y; }

    if (moved > 0.2 && !(ac && (ac.type === "dodge" || ac.type === "dash"))) {
      this.walkPh += moved / 22;
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.32;
        var tile = a.tilePx(this.x, this.y);
        if (tile === "w") { w.parts.ring(this.x, this.y, 7, 0.7); w.parts.splash(this.x, this.y, 2, 0.4); SZ.audio.play("step_water", { x: this.x }); }
        else { w.parts.dust(this.x, this.y, 2, tile === "a" ? "#D6CCB0" : tile === "e" ? "#7A5E44" : tile === "g" ? "#B8B2A4" : "#A8A096");
          // Moos, Erde oder Pflanzen unter den Füßen → weicher Schritt
          var px = this.x, py = this.y, soft = tile === "m" || tile === "e" || a.veg.some(function (v) { return Math.abs(v.x - px) < 6 && Math.abs(v.y - py) < 4 && v.t !== "lotus" && v.t !== "leaves" && v.t !== "petals"; });
          SZ.audio.play(soft ? "step_grass" : "step", { x: this.x }); }
      }
    }
    this.moving = moved > 0.2;
    this.idleT += dt;
    // Körper dreht beim Schwung mit dem Schwert mit
    var sp = this.swordPose();
    if (this.act && this.act.type === "cast") this.bodyAng = this.act.fx.pose().ang;
    else if (this.act && this.act.type === "awhirl") this.bodyAng = this.face + this.act.t * 22;
    else if (this.act && this.act.type === "atk" && sp.cur != null) this.bodyAng = this.act.kind === "kaiten" ? sp.cur : this.face + m.angDiff(this.face, sp.cur) * 0.65;
    else this.bodyAng = this.face;
    this.dir = m.dir8(this.bodyAng);
    this.hair.update(dt, this.hair.anchor(this.bodyAng, this.x, this.y, 0), w.wind + Math.min(2, Math.hypot(this.vx, this.vy) / 80), w.clock);
    this.hitCheck();
  };

  // Treffer einstecken. Rückgabe: "parry", "block", "break", "hit" oder "miss"
  P.hurt = function (dmg, fx, fy, src) {
    if (this.dead || this.inv > 0) return "miss";
    dmg *= SZ.perk.taken(this);   // Beharrlichkeit
    var w = this.world, a = Math.atan2(fy - this.y, fx - this.x), front = Math.abs(m.angDiff(this.face, a)) < 1.3;
    var mx = (this.x + fx) / 2, my = (this.y + fy) / 2 - 12;
    if (src === "arrow" && this.weapon.type) front = false;   // Pfeile lassen sich nur mit Nahkampfwaffen abwehren
    if (this.isParrying() && front) {
      if (this.act.type === "atk") this.act.countered = true;
      this.flash = 0.6;
      w.parts.spark(mx, my + 12, 12, 16, "#BFF4FF"); w.parts.ring(this.x, this.y - 2, 16, 0.4, "rgba(170,240,255,");
      w.shake = 2; SZ.main.slowmo(0.25, 0.22);
      SZ.audio.play("parry_hit", { x: this.x });
      return "parry";
    }
    if (this.guard && front) {
      this.en -= dmg * SZ.PLAYER.blockCost * SZ.perk.block(this); this.spend();   // Demut
      w.parts.spark(mx, my + 12, 12, 8);
      if (this.en < 0) {
        this.en = 0; this.hp -= dmg * 0.5; this.guard = null;
        this.act = { type: "hurt", t: 0, dur: 0.45 }; this.vx = -Math.cos(a) * 120; this.vy = -Math.sin(a) * 120;
        w.shake = 3; SZ.audio.play("guard_break", { x: this.x });
        this.checkDeath(); return "break";
      }
      this.vx = -Math.cos(a) * 70; this.vy = -Math.sin(a) * 70; w.shake = 1.5;
      SZ.audio.play("block", { x: this.x });
      return "block";
    }
    this.hp -= dmg; this.flash = 1; this.hitWave = true;
    if (SZ.perk.n(this, "opfer")) this.rageT = 5;   // Opferbereitschaft: 5 s mehr Schaden
    this.act = { type: "hurt", t: 0, dur: 0.28 }; this.guard = null;
    this.vx = -Math.cos(a) * 150; this.vy = -Math.sin(a) * 150;
    w.shake = 3; this.hitstop = 0.06;
    w.parts.blood(this.x, this.y, 11, 6 + Math.round(dmg * 0.4), a + Math.PI, 0.9);
    SZ.audio.play("hurt", { x: this.x });
    this.checkDeath();
    return "hit";
  };
  // ---------- Absturz ----------
  // Man fällt hinter der Insel in die Tiefe und kommt am letzten sicheren Punkt zurück (kostet 25 % Leben)
  P.startFall = function () {
    this.falling = { t: 0, vx: this.vx * 0.6, vy: this.vy * 0.6, spin: (Math.random() - 0.5) * 4 };
    this.act = null; this.guard = null; this.press = null;
    if (this.world.airArts) this.world.airArts.endStorm(this);
    SZ.audio.play("hurt", { x: this.x, rate: 0.9 });
  };
  P.updateFall = function (dt) {
    var f = this.falling; f.t += dt;
    this.x += f.vx * dt; this.y += f.vy * dt; f.vx *= 0.98; f.vy *= 0.98;
    if (f.t < 1.2) return;
    this.falling = null; this.x = this.safe[0]; this.y = this.safe[1]; this.vx = this.vy = 0;
    this.hp -= this.hpMax * 0.25; this.flash = 1;
    var w = this.world; w.parts.swirl(this.x, this.y, 8, 1, 0.6); w.parts.dust(this.x, this.y, 6);
    if (this.hp <= 0) this.checkDeath(); else this.inv = 1.5;
  };
  P.checkDeath = function () {
    if (this.hp > 0) return;
    this.hp = 0; this.dead = true; this.deadT = 0; this.act = null; this.guard = null; this.control = false;
    this.world.parts.blood(this.x, this.y, 8, 22, this.world.clock * 7, 1.1);
    SZ.main.slowmo(0.25, 0.6);
  };

  // Schwertlage: Griff (Weltversatz), Klingenwinkel, Neigung
  P.swordPose = function () {
    var f = this.face, fx = Math.cos(f), fy = Math.sin(f), rx = -fy, ry = fx;
    function Wv(mx, my, mz) { return [mx * rx + my * fx, mx * ry + my * fy, mz]; }
    var ac = this.act;
    if (ac && ac.type === "atk") {
      var tt = ac.t, p;
      if (ac.kind === "kaeshi" && tt < ac.wind) return { hand: Wv(0.6, 4.6, 15.2), ang: f - Math.PI / 2, tilt: 0.3, guard: true, parry: true };
      if (ac.kind === "tsuki") {
        p = tt < ac.wind ? -0.4 * (tt / ac.wind) : tt < ac.wind + ac.swing ? -0.4 + 1.4 * m.easeOutCubic((tt - ac.wind) / ac.swing) : 1;
        var ext = 3 + p * 6;
        return { hand: [Math.cos(ac.ang) * ext, Math.sin(ac.ang) * ext, 15], ang: ac.ang, tilt: 0.02, swinging: tt > ac.wind && tt < ac.wind + ac.swing };
      }
      var s0 = ac.ang - ac.side * ac.arc / 2, s1 = ac.ang + ac.side * ac.arc / 2;
      var q = tt < ac.wind ? (ac.kind === "kaeshi" ? 0 : -0.08 * (tt / ac.wind)) : tt < ac.wind + ac.swing ? m.easeOutCubic((tt - ac.wind) / ac.swing) : 1;
      var ang = s0 + (s1 - s0) * q;
      return { hand: [Math.cos(ang) * 5.5, Math.sin(ang) * 5.5, 14.5], ang: ang, tilt: 0.06, swinging: tt > ac.wind && tt < ac.wind + ac.swing, s0: s0, cur: ang };
    }
    if (ac && ac.type === "unsheathe") {
      // Ziehen aus der Scheide an der linken Hüfte: Bogen nach vorn, zuletzt Ruhehaltung
      var u = ac.t / 0.32;
      if (u < 0.25) return { sheathed: true };
      var e = m.easeOutCubic((u - 0.25) / 0.75), h0 = Wv(-3.6, 2.8, 12.4), h1 = Wv(4.6, 1.6, 12);
      var a0 = f - Math.PI * 0.7, a1 = f + 0.45;
      return { hand: [m.lerp(h0[0], h1[0], e), m.lerp(h0[1], h1[1], e), m.lerp(h0[2], h1[2], e) + Math.sin(e * Math.PI) * 3], ang: a0 + (a1 - a0) * e, tilt: m.lerp(0.1, -0.55, e), swinging: u < 1, flash: u > 0.85 && u < 1.15 };
    }
    if (this.sheathed && this.weapon.sheath) return { sheathed: true };
    if (ac && ac.type === "charge") {
      // Stich aufladen: Klinge nach hinten gezogen, Spitze nach vorn; voll geladen zittert sie
      var q2 = m.clamp(ac.t / SZ.ATTACKS.tsuki.chargeTime, 0, 1), tr = ac.full ? (Math.random() - 0.5) * 0.08 : 0;
      return { hand: Wv(3.4, 1.5 - q2 * 3.2, 14.2), ang: f + tr, tilt: -0.04, flash: ac.full && Math.floor(this.world.clock * 10) % 3 === 0 };
    }
    if (ac && ac.type === "parry") { var pw = ac.t < ac.B.window; return { hand: Wv(1, 4, 16), ang: f - Math.PI / 2 + 0.7, tilt: 0.85, parry: pw }; }
    if (ac && (ac.type === "dodge" || ac.type === "dash")) return { hand: Wv(4, -1.5, 13), ang: f + Math.PI * 0.8, tilt: -0.3 };
    if (ac && ac.type === "hurt") return { hand: Wv(4.6, 0, 13), ang: f + 1.2, tilt: -0.6 };
    if (this.guard) return { hand: Wv(0.6, 4.6, 15.2), ang: f - Math.PI / 2, tilt: 0.22, guard: true };
    var bob = this.moving ? Math.sin(this.walkPh * TAU) * 0.6 : 0;
    return { hand: Wv(4.6, 1.6, 12 + bob), ang: f + 0.45, tilt: -0.55 };
  };

  P.animName = function () {
    var ac = this.act;
    if (this.dead) return "stagger";
    if (ac) {
      if (ac.type === "atk") return ac.kind === "kaeshi" && ac.t < ac.wind ? "block" : "atk";
      if (ac.type === "parry") return "parry";
      if (ac.type === "draw" || ac.type === "loose") return this.moving ? "bowwalk" : "bow";
      if (ac.type === "hurt") return "stagger";
      if (ac.type === "cast") return ac.fx.pose().anim;
      if (ac.type === "punch" || ac.type === "wbolt" || ac.type === "aslash") return ac.side > 0 ? "punch_r" : "punch_l";
      if (ac.type === "awhirl") return Math.floor(ac.t / 0.08) % 2 ? "cast_flow" : "cast_flow2";
      if (ac.type === "acharge") return Math.floor(ac.t / 0.12) % 2 ? "cast_low" : "cast_push";
      if (ac.type === "asummon") return ["cast_up", "cast_flow", "cast_up", "cast_flow2"][Math.floor(ac.t / 0.22) % 4];   // Beschwörungstanz
      if (ac.type === "wcharge") return ac.t < 0.2 ? "cast_low" : "cast_push";
      if (ac.type === "beam") return "cast_push";
      if (ac.type === "charge" || ac.type === "throw") return "atk";
      if (ac.type === "unsheathe") return ac.t > 0.08 && ac.t < 0.45 ? "atk" : this.moving ? "walk" : "idle";
      return "dash";
    }
    if (this.guard) return this.moving ? "blockwalk" : "block";
    return this.moving ? "walk" : "idle";
  };
  P.sprite = function () {
    var an = this.animName(), k = (an === "walk" || an === "blockwalk" || an === "bowwalk") ? Math.floor(this.walkPh * (an === "walk" ? 6 : 8)) : an === "idle" ? Math.floor(this.idleT / 0.7) : 0;
    return SZ.samurai.frame(this.dir, an, k, "samurai");
  };

  // Treffer mit dem Katana: Gegner und Objekte
  P.hitCheck = function () {
    var ac = this.act; if (!ac || ac.type !== "atk") return;
    var sp = this.swordPose(); if (!sp.swinging) return;
    var self = this, w = this.world, reach = this.weapon.reach;
    function inArc(tx, ty, extra) {
      var dist = m.dist(self.x, self.y, tx, ty), ang = Math.atan2(ty - self.y, tx - self.x);
      if (ac.kind === "tsuki") return dist < reach + 10 + extra + (ac.reachBonus || 0) && Math.abs(m.angDiff(ac.ang, ang)) < 0.45;
      if (dist > reach + 6 + extra) return false;
      if (dist < 8) return true;
      var a0 = sp.s0, a1 = sp.cur, lo = Math.min(a0, a1), hi = Math.max(a0, a1), aa = ang;
      while (aa < lo) aa += TAU; while (aa > lo + TAU) aa -= TAU;
      return aa <= hi + 0.15;
    }
    w.enemies.forEach(function (e) {
      if (e.dead || ac.hits.indexOf(e) >= 0 || !inArc(e.x, e.y, 3 + (e.D.radius - 4))) return;
      ac.hits.push(e);
      var mul = ac.countered ? ac.A.counterMul || 2.4 : 1;
      var pow = (ac.kind === "kaiten" ? 1.3 : ac.countered ? 1.8 : ac.kind === "tsuki" ? 1 + ac.charge * 0.6 : 1) * (self.weapon.knock || 1);   // Speer: stärkerer Rückstoß
      e.hurt(ac.dmg * mul, Math.atan2(e.y - self.y, e.x - self.x), pow, "sword", { k: ac.countered ? "counter" : ac.kind, i: ac });
      if (ac.countered) { w.parts.ring(e.x, e.y - 2, 20, 0.5, "rgba(170,240,255,"); SZ.main.slowmo(0.2, 0.25); w.shake = 4; }
      self.hitstop = ac.countered ? 0.1 : 0.05;
    });
    w.arena.obj.forEach(function (o) {
      var sol = SZ.objSolid(o); if (!sol || ac.hits.indexOf(o) >= 0) return;
      var r = sol[0][2];
      if (!inArc(o.x + sol[0][0], o.y + sol[0][1], r)) return;
      ac.hits.push(o);
      var c = SZ.objCenter(o);
      w.hitObject(o, (self.x + c.x) / 2 + (c.x - self.x) * 0.3, o.y, ac.kind === "kaiten" ? 1.3 : 1);
      w.shake = Math.max(w.shake, 1.5);
      self.hitstop = Math.max(self.hitstop, 0.04);
    });
  };

  P.drawShadow = function (sc, sh) {
    if (this.dead) return;
    var s = this.sprite(), A = SZ.samurai;
    SZ.light.shadowXf(sc, sh, this.x, this.y, A.AX, A.AY);
    sc.globalAlpha = this.appear;
    sc.drawImage(s.sil, 0, 0);
    sc.globalAlpha = 1;
  };

  P.draw = function (ctx) {
    var s = this.sprite(), A = SZ.samurai, x = Math.round(this.x), y = Math.round(this.y), w = this.weapon, ac = this.act;
    ctx.fillStyle = "rgba(10,8,8," + (0.32 * this.appear) + ")";
    ctx.beginPath(); ctx.ellipse(x, y, 6, 2.6, 0, 0, TAU); ctx.fill();
    if (this.dead) {
      var k = Math.min(1, this.deadT / 0.4);
      ctx.save(); ctx.globalAlpha = 1 - Math.max(0, this.deadT - 1.2) / 0.8;
      ctx.translate(x, y); ctx.rotate((Math.cos(this.face) >= 0 ? -1 : 1) * k * Math.PI / 2 * 0.95);
      ctx.drawImage(s.cv, -A.AX, -A.AY); ctx.restore();
      return;
    }
    var hairBehind = this.dir >= 0 && this.dir <= 4;
    ctx.globalAlpha = this.appear;
    if (hairBehind) this.hair.draw(ctx, this.appear);

    if (w.type === "throw" || w.type === "element" || (ac && ac.type === "cast")) {
      // Wurfwaffe (Stern/Messer klein in der Hand) oder Beschwörung (Hände frei)
      ctx.drawImage(s.cv, x - A.AX, y - A.AY);
      if (w.type === "throw" && !(ac && ac.type === "cast")) {
        var ff = this.face, hp = A.proj(Math.cos(ff) * 4 - Math.sin(ff) * 4.4, Math.sin(ff) * 4 + Math.cos(ff) * 4.4, 12.5);
        ctx.fillStyle = "#C8CED4"; ctx.fillRect(Math.round(x + hp.x), Math.round(y + hp.y), w.proj === "star" ? 2 : 1, w.proj === "star" ? 2 : 3);
      }
      this.sword = null;
    } else if (w.type === "bow") {
      var f = this.face, fx = Math.cos(f), fy = Math.sin(f), rx = -fy, ry = fx;
      var aiming = ac && (ac.type === "draw" || ac.type === "loose");
      var hand = aiming ? [-0.6 * rx + 6.4 * fx, -0.6 * ry + 6.4 * fy, 17.4] : [-4.4 * rx + 1 * fx, -4.4 * ry + 1 * fy, 12.5];
      var dr = ac && ac.type === "draw" ? m.clamp(ac.t / w.full, 0, 1) : 0;
      var bowBehind = Math.sin(f) < -0.2;
      function bow() {
        var nock = A.drawBow(ctx, x, y, hand, aiming ? f : f + Math.PI / 2, dr, dr >= 1 ? 0.9 : 0);
        if (ac && ac.type === "draw") A.drawArrow(ctx, nock.x, nock.y, f, 10, dr >= 1 && Math.floor(this.world.clock * 8) % 2 === 0);
      }
      if (bowBehind) bow.call(this);
      ctx.drawImage(s.cv, x - A.AX, y - A.AY);
      if (!bowBehind) bow.call(this);
      this.sword = null;
    } else {
      var sp = this.swordPose();
      if (sp.sheathed) {
        // Griff schaut vorn aus der Scheide
        ctx.drawImage(s.cv, x - A.AX, y - A.AY);
        var f2 = this.face, fx2 = Math.cos(f2), fy2 = Math.sin(f2), rx2 = -fy2, ry2 = fx2;
        var hb = [-3.7 * rx2 + 2.7 * fx2, -3.7 * ry2 + 2.7 * fy2, 12.2], hd = [0.35 * rx2 + 1 * fx2, 0.35 * ry2 + 1 * fy2, 0.45];
        var p0 = A.proj(hb[0], hb[1], hb[2]), p1 = A.proj(hb[0] + hd[0] * 4.5, hb[1] + hd[1] * 4.5, hb[2] + hd[2] * 4.5);
        var hidden = Math.sin(f2) < -0.3;   // von hinten verdeckt der Körper den Griff
        if (!hidden) { var pen = SZ.pen(ctx); pen.line(x + p0.x, y + p0.y, x + p1.x, y + p1.y, w.style.grip); pen.px(x + (p0.x + p1.x) / 2, y + (p0.y + p1.y) / 2, w.style.wrap); pen.px(x + p0.x, y + p0.y, w.style.guard); }
        this.sword = null;
        if (!hairBehind) this.hair.draw(ctx, this.appear);
        ctx.globalAlpha = 1;
        if (this.flash > 0 && !this.dead) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(0.7, this.flash); ctx.drawImage(s.cv, x - A.AX, y - A.AY); ctx.restore(); }
        return;
      }
      var mid = A.proj(sp.hand[0] + Math.cos(sp.ang) * 6, sp.hand[1] + Math.sin(sp.ang) * 6, sp.hand[2]);
      var behind = mid.depth < 3.5 && Math.sin(sp.ang) < 0.2;
      if (behind) this.sword = A.drawSword(ctx, x, y, sp.hand, sp.ang, sp.tilt, w, sp.parry || sp.flash);
      ctx.drawImage(s.cv, x - A.AX, y - A.AY);
      if (!behind) this.sword = A.drawSword(ctx, x, y, sp.hand, sp.ang, sp.tilt, w, sp.parry || sp.flash);
      if (sp.swinging && this.sword) this.trail.push({ a: this.sword.tip, b: this.sword.base, t: this.world.clock, c: ac && ac.countered });
      var now = this.world.clock;
      this.trail = this.trail.filter(function (p) { return now - p.t < 0.12; });
      if (this.trail.length > 1) {
        var T = this.trail;
        for (var i = 1; i < T.length; i++) {
          var kk = 1 - (now - T[i].t) / 0.12;
          ctx.fillStyle = T[i].c ? "rgba(170,240,255," + (0.75 * kk) + ")" : "rgba(255,250,236," + (0.55 * kk) + ")";
          ctx.beginPath(); ctx.moveTo(T[i - 1].a.x, T[i - 1].a.y); ctx.lineTo(T[i].a.x, T[i].a.y);
          ctx.lineTo(T[i].b.x * 0.4 + T[i].a.x * 0.6, T[i].b.y * 0.4 + T[i].a.y * 0.6);
          ctx.lineTo(T[i - 1].b.x * 0.4 + T[i - 1].a.x * 0.6, T[i - 1].b.y * 0.4 + T[i - 1].a.y * 0.6);
          ctx.closePath(); ctx.fill();
        }
      }
      if (sp.guard || sp.parry) {
        var B = sp.parry ? SZ.BLOCKS.ukenagashi : SZ.BLOCKS.kamae, half = B.arc * Math.PI / 360, cy = y - 9;
        ctx.strokeStyle = sp.parry ? "rgba(140,230,245,0.85)" : "rgba(236,228,206,0.45)";
        ctx.lineWidth = 1; ctx.beginPath();
        ctx.ellipse(x, cy, 14, 9, 0, this.face - half, this.face + half); ctx.stroke();
      }
    }
    if (!hairBehind) this.hair.draw(ctx, this.appear);
    ctx.globalAlpha = 1;
    // Rotes Aufblitzen bei Treffern
    if (this.flash > 0 && !this.dead) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(0.7, this.flash);
      ctx.drawImage(s.cv, x - A.AX, y - A.AY); ctx.restore();
    }
  };

  SZ.Player = Player;
})();
