// Jembatan Runtuh: Badai & Kereta Barang — src/main.js
// Game loop, state machine (build / test / win / fail), the freight
// train (locomotive + 3 coupled wagons, crates that spill when a wagon
// tilts), the flood that rises during a test, TNT detonation, the
// wrecking ball, scoring, HUD, and the ?demo= scenes the screenshots
// are taken from (real renders of this same code).
(function () {
  'use strict';
  var P = window.JR.Physics;
  var L = window.JR.Levels;
  var R = window.JR.Render;
  var Wx = window.JR.Weather;

  var canvas = document.getElementById('game');
  var renderer = R.makeRenderer(canvas);
  var W = canvas.width;

  var CAR_SPACING = 62;   // distance between car bodies
  var WHEEL_R = 12;
  var DRIVE_SPEED = 3.6;  // px/frame pinned onto every driving wheel
  var CRATE_TILT = 0.7;   // radians: a wagon past this spills a crate
  var SPILL_GRACE = 60;   // frames after test start with no spills (settling)

  var game = {
    canvas: canvas,
    world: null,
    geom: null,
    levelIdx: 0,
    state: 'build', // build | test | win | fail
    tool: 'plank',
    wood: 0,
    train: null,
    ball: null,
    ballPivot: null,
    ballPivotPoint: null,
    tnts: [],
    particles: [],
    ghost: null,
    weather: null,
    floodY: 760,
    t: 0,
    score: 0,
    driving: false,
    controller: null,
    demoBlastAt: -1
  };

  // ---- particles -------------------------------------------------------
  function burst(x, y, color, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = (0.5 + Math.random()) * (speed || 3);
      game.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        size: 4 + Math.random() * 8, color: color,
        life: 40 + Math.random() * 20, maxLife: 60
      });
    }
  }
  function splash(x, y) {
    burst(x, y, '#7cc4f0', 10, 3);
    burst(x, y, '#ffffff', 5, 2);
  }
  function stepParticles() {
    for (var i = game.particles.length - 1; i >= 0; i--) {
      var p = game.particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.rot += p.vr; p.life--;
      if (p.life <= 0) game.particles.splice(i, 1);
    }
  }

  // ---- level setup -----------------------------------------------------
  function resetLevel() {
    var geom = L.levelGeom(game.levelIdx, W);
    game.geom = geom;
    game.world = new P.World({
      groundY: geom.groundY, gapLeft: geom.gapLeft, gapRight: geom.gapRight,
      floorY: 760, iterations: 12,
      onBreak: function (b) {
        burst((b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2,
          b.kind === 'steel' ? '#8fa3b5' : '#a4713a', 10, 3.5);
        burst((b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, '#d8b078', 6, 2);
        renderer.addShake(5);
      }
    });
    L.cliffAnchors(game.world, geom);
    game.weather = Wx.makeWeather(geom.level);
    game.wood = geom.level.budget;
    game.train = null; game.ball = null; game.ballPivot = null; game.ballPivotPoint = null;
    game.tnts = []; game.particles = []; game.ghost = null;
    game.floodY = 760; game.demoBlastAt = -1;
    game.state = 'build'; game.driving = false; game.score = 0;
    hidePanels();
    updateHud();
  }

  function clearBridge() {
    if (game.state !== 'build') return;
    var keep = [];
    for (var i = 0; i < game.world.beams.length; i++) {
      if (game.world.beams[i].kind === 'chassis') keep.push(game.world.beams[i]);
    }
    game.world.beams = keep;
    game.tnts = [];
    game.wood = game.geom.level.budget;
    updateHud();
  }

  // ---- freight train -----------------------------------------------------
  function makeCar(x, y, isLoco) {
    var body = game.world.addPoint(new P.Point(x, y - 30, false, 0.6));
    var wl = new P.Circle(x - 24, y, WHEEL_R, 0.45);
    var wr = new P.Circle(x + 24, y, WHEEL_R, 0.45);
    game.world.addCircle(wl); game.world.addCircle(wr);
    game.world.addBeam(new P.Beam(body, wl, 'chassis'));
    game.world.addBeam(new P.Beam(body, wr, 'chassis'));
    var car = {
      body: body, wheelL: wl, wheelR: wr, isLoco: !!isLoco,
      crates: [], spillCooldown: 0
    };
    if (!isLoco) {
      car.crates = [
        { state: 'carried', side: -1 },
        { state: 'carried', side: 1 }
      ];
    }
    return car;
  }
  function spawnTrain(locoX) {
    var y = game.geom.groundY - WHEEL_R;
    var cars = [];
    for (var i = 0; i < 4; i++) {
      cars.push(makeCar(locoX - i * CAR_SPACING, y, i === 0));
    }
    // chain couplings between neighbouring cars, with a little slack
    var couplings = [];
    for (var j = 0; j < cars.length - 1; j++) {
      var a = cars[j].body, b = cars[j + 1].body;
      var link = new P.Beam(a, b, 'rope');
      link.rest = CAR_SPACING + 14; // slack: wagons lag, then tug gently
      game.world.addBeam(link);
      couplings.push(link);
    }
    game.train = { cars: cars, couplings: couplings, spilled: [] };
    return game.train;
  }
  function trainStartX() {
    // locomotive starts on the near cliff, far enough left that the whole
    // 4-car train fits on screen even on the widest gap
    return Math.max(game.geom.gapLeft - 60, 232);
  }
  function removeTrain() {
    if (!game.train) return;
    var t = game.train;
    t.couplings.forEach(function (c) {
      var i = game.world.beams.indexOf(c);
      if (i >= 0) game.world.beams.splice(i, 1);
    });
    t.cars.forEach(function (car) {
      [car.body].forEach(function (p) {
        var i = game.world.points.indexOf(p);
        if (i >= 0) game.world.points.splice(i, 1);
      });
      [car.wheelL, car.wheelR].forEach(function (w) {
        var i = game.world.circles.indexOf(w);
        if (i >= 0) game.world.circles.splice(i, 1);
      });
      // drop this car's chassis beams from the world
      game.world.beams = game.world.beams.filter(function (b) {
        return b.kind !== 'chassis';
      });
    });
    game.train = null;
  }
  function cratesCarried() {
    if (!game.train) return 0;
    var n = 0;
    game.train.cars.forEach(function (car) {
      car.crates.forEach(function (cr) { if (cr.state === 'carried') n++; });
    });
    return n;
  }
  function constrainPair(a, b, rest) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var d = Math.hypot(dx, dy) || 0.0001;
    var diff = (d - rest) / d;
    var im = a.invMass + b.invMass;
    if (!im) return;
    var k = diff / im;
    a.x += dx * k * a.invMass; a.y += dy * k * a.invMass;
    b.x -= dx * k * b.invMass; b.y -= dy * k * b.invMass;
  }
  function solveTrain() {
    if (!game.train) return;
    game.train.cars.forEach(function (car) {
      for (var i = 0; i < 3; i++) {
        constrainPair(car.body, car.wheelL, 38);
        constrainPair(car.body, car.wheelR, 38);
        constrainPair(car.wheelL, car.wheelR, 48);
      }
    });
  }
  function driveTrain() {
    if (!game.train || !game.driving) return;
    // pin the wheels' velocity so the train plows steadily over sagging
    // deck joints instead of stalling in a valley between planks
    game.train.cars.forEach(function (car) {
      [car.wheelL, car.wheelR].forEach(function (w) {
        var vx = w.x - w.px;
        if (vx < DRIVE_SPEED) { w.px = w.x - DRIVE_SPEED; }
      });
    });
  }
  function spillCrate(car, crate) {
    crate.state = 'spilled';
    var mx = (car.wheelL.x + car.wheelR.x) / 2;
    var my = (car.wheelL.y + car.wheelR.y) / 2;
    var vx = car.wheelL.x - car.wheelL.px;
    game.train.spilled.push({
      x: mx + crate.side * 13, y: my - 31, vx: vx, vy: -2,
      rot: 0, vr: (Math.random() - 0.5) * 0.2, life: 200, splashed: false
    });
    burst(mx, my - 31, '#d8a24a', 6, 2);
    renderer.addShake(3);
  }
  function checkCrateSpills() {
    if (!game.train || game.state !== 'test') return;
    // grace period while the train settles onto the deck
    if (game.t - (game.testStartT || 0) < SPILL_GRACE) return;
    game.train.cars.forEach(function (car) {
      if (car.isLoco || car.spillCooldown > 0) { car.spillCooldown--; return; }
      var ang = Math.atan2(car.wheelR.y - car.wheelL.y, car.wheelR.x - car.wheelL.x);
      if (Math.abs(ang) > CRATE_TILT || car.body.y > 690) {
        for (var i = 0; i < car.crates.length; i++) {
          if (car.crates[i].state === 'carried') {
            spillCrate(car, car.crates[i]);
            car.spillCooldown = 45;
            break;
          }
        }
      }
    });
  }
  function stepSpilled() {
    if (!game.train) return;
    var list = game.train.spilled;
    for (var i = list.length - 1; i >= 0; i--) {
      var cr = list[i];
      cr.vy += 0.4;
      cr.x += cr.vx; cr.y += cr.vy; cr.rot += cr.vr;
      cr.life--;
      if (!cr.splashed && cr.y > game.floodY) {
        cr.splashed = true;
        splash(cr.x, game.floodY);
      }
      if (cr.splashed) { cr.vy *= 0.92; cr.vx *= 0.95; }
      if (cr.life <= 0 || cr.y > 790) list.splice(i, 1);
    }
  }

  // ---- TNT -----------------------------------------------------------------
  function detonate(tnt) {
    if (!tnt || tnt.spent) return;
    tnt.spent = true;
    var broke = game.world.blast(tnt.x, tnt.y, 140, 3.5);
    burst(tnt.x, tnt.y, '#ff9d2e', 26, 6);
    burst(tnt.x, tnt.y, '#5a5a5a', 18, 3);
    burst(tnt.x, tnt.y, '#ffd23d', 12, 4);
    renderer.addShake(11);
    game.flash('BOOM! ' + broke + ' balok hancur.');
  }
  function detonateAll() {
    game.tnts.forEach(function (t) { detonate(t); });
  }

  // ---- wrecking ball ---------------------------------------------------------
  function spawnBall() {
    if (game.ball) return;
    var cx = (game.geom.gapLeft + game.geom.gapRight) / 2;
    game.ballPivot = { x: cx, y: 56 };
    game.ballPivotPoint = game.world.addPoint(new P.Point(cx, 56, true));
    var bp = game.world.addPoint(new P.Point(cx - 150, 300, false, 0.5));
    bp.px = bp.x - 4; // initial swing velocity
    game.world.addBeam(new P.Beam(game.ballPivotPoint, bp, 'rope'));
    game.ball = bp;
    game.ballR = 26;
  }
  function collideBall() {
    var b = game.ball;
    if (!b) return;
    var speed = Math.hypot(b.x - b.px, b.y - b.py);
    for (var i = 0; i < game.world.beams.length; i++) {
      var bm = game.world.beams[i];
      if (bm.broken || bm.kind === 'rope' || bm.kind === 'chassis') continue;
      var ax = bm.a.x, ay = bm.a.y, bx = bm.b.x, by = bm.b.y;
      var abx = bx - ax, aby = by - ay;
      var len2 = abx * abx + aby * aby || 0.0001;
      var t = ((b.x - ax) * abx + (b.y - ay) * aby) / len2;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var cx = ax + abx * t, cy = ay + aby * t;
      var dx = b.x - cx, dy = b.y - cy;
      var d = Math.hypot(dx, dy);
      var min = game.ballR + 5;
      if (d < min && d > 0.001) {
        var nx = dx / d, ny = dy / d;
        b.x = cx + nx * min; b.y = cy + ny * min;
        // hard hits snap planks, only dent steel
        if (speed > 3.5 && bm.kind === 'plank') {
          bm.broken = true;
          burst(cx, cy, '#a4713a', 12, 4);
          renderer.addShake(7);
        } else {
          bm.a.x -= nx * 1.5 * bm.a.invMass; bm.a.y -= ny * 1.5 * bm.a.invMass;
          bm.b.x -= nx * 1.5 * bm.b.invMass; bm.b.y -= ny * 1.5 * bm.b.invMass;
        }
      }
    }
    var gy = game.world.groundAt(b.x);
    if (b.y + game.ballR > gy) b.y = gy - game.ballR;
  }

  // ---- state machine -----------------------------------------------------------
  function startTest(locoX) {
    if (game.state === 'test') { backToBuild(); return; }
    if (game.state !== 'build') return;
    removeTrain();
    spawnTrain(locoX || trainStartX());
    game.testStartT = game.t;
    game.state = 'test';
    game.driving = true;
    updateHud();
  }
  function backToBuild() {
    removeTrain();
    game.state = 'build';
    game.driving = false;
    hidePanels();
    updateHud();
  }
  // ---- stop the train dead: no jackknifing into the far wall ----------
  function stopTrain() {
    if (!game.train) return;
    game.train.cars.forEach(function (car) {
      [car.body, car.wheelL, car.wheelR].forEach(function (p) {
        p.px = p.x; p.py = p.y;
      });
    });
  }
  function winLevel() {
    game.state = 'win';
    game.driving = false;
    stopTrain();
    var carried = cratesCarried();
    var crossed = Math.round(game.geom.gapRight - game.geom.gapLeft);
    game.score = carried * 100 + game.wood * 2 + game.levelIdx * 150 + crossed;
    document.getElementById('score-value').textContent = game.score + ' poin';
    document.getElementById('score-detail').textContent =
      'Muatan ' + carried + '/6 selamat • Kayu sisa: ' + game.wood +
      ' • Level ' + (game.levelIdx + 1) + ' dari 5 — ' + game.geom.level.name;
    document.getElementById('panel-win').classList.remove('hidden');
    document.getElementById('btn-next').classList.remove('hidden');
    burst(game.train.cars[0].body.x, game.train.cars[0].body.y - 40, '#f2c230', 30, 5);
    updateHud();
  }
  function failLevel(reason) {
    game.state = 'fail';
    game.driving = false;
    stopTrain();
    document.getElementById('fail-reason').textContent = reason;
    document.getElementById('panel-fail').classList.remove('hidden');
    updateHud();
  }
  function nextLevel() {
    if (game.levelIdx < 4) { game.levelIdx++; resetLevel(); }
    else { game.levelIdx = 0; resetLevel(); }
  }
  function hidePanels() {
    document.getElementById('panel-win').classList.add('hidden');
    document.getElementById('panel-fail').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
  }

  // ---- HUD ---------------------------------------------------------------------
  var msgTimer = null;
  function flash(msg) {
    var el = document.getElementById('hud-msg');
    el.textContent = msg;
    el.classList.remove('hidden');
    if (msgTimer) clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { el.classList.add('hidden'); }, 2600);
  }
  function updateHud() {
    document.getElementById('hud-budget').textContent = 'Kayu: ' + game.wood;
    document.getElementById('wood-fill').style.width =
      Math.max(0, Math.min(100, game.wood / game.geom.level.budget * 100)) + '%';
    document.getElementById('hud-level').textContent =
      'Level ' + (game.levelIdx + 1) + '/5 — ' + game.geom.level.name;
    document.getElementById('hud-crates').textContent =
      'Muatan: ' + (game.train ? cratesCarried() : 6) + '/6';
    document.getElementById('hud-wind').textContent =
      game.weather ? Wx.windLabel(game.weather) : 'Angin: tenang';
    var floodPct = Math.max(0, Math.min(100,
      Math.round((760 - game.floodY) / 130 * 100)));
    document.getElementById('hud-flood').textContent = 'Banjir: ' + floodPct + '%';
    document.getElementById('hud-state').textContent =
      game.state === 'build' ? 'Mode Bangun — seret untuk membuat balok'
      : game.state === 'test' ? 'Kereta melaju! Jaga muatanmu…'
      : game.state === 'win' ? 'Kereta sampai dengan selamat!'
      : 'Kereta gagal sampai tujuan!';
    document.getElementById('hud-hint').textContent = game.geom.level.hint;
    if (game.controller) game.controller.setToolButton(game.tool);
  }
  function setTool(t) {
    game.tool = t;
    updateHud();
  }

  // ---- debug snapshot (used by headless probes; harmless in play) ------
  window.__jrState = function () {
    var snap = {
      state: game.state, crates: cratesCarried(), t: game.t,
      floodY: Math.round(game.floodY),
      broken: game.world.beams.filter(function (b) { return b.broken; }).length,
      beams: game.world.beams.length,
      wind: game.weather ? +game.weather.wind.toFixed(3) : 0,
      cars: []
    };
    if (game.train) game.train.cars.forEach(function (car) {
      snap.cars.push({
        tilt: +Math.atan2(car.wheelR.y - car.wheelL.y, car.wheelR.x - car.wheelL.x).toFixed(3),
        y: Math.round(car.body.y), x: Math.round(car.body.x)
      });
    });
    return snap;
  };

  // ---- game API for the tools controller -----------------------------------------
  game.resetLevel = resetLevel;
  game.clearBridge = clearBridge;
  game.startTest = startTest;
  game.nextLevel = nextLevel;
  game.spawnBall = spawnBall;
  game.detonate = detonate;
  game.detonateAll = detonateAll;
  game.setTool = setTool;
  game.flash = flash;
  game.updateHud = updateHud;
  game.setGhost = function (x1, y1, x2, y2, kind) {
    game.ghost = { x1: x1, y1: y1, x2: x2, y2: y2, kind: kind || 'plank' };
  };
  game.clearGhost = function () { game.ghost = null; };

  // ---- flood + splash checks -------------------------------------------------------
  function stepFlood() {
    if (game.state !== 'test') return;
    var rate = game.geom.level.floodRate || 0;
    if (rate > 0 && game.floodY > 630) {
      game.floodY -= rate;
      if (game.floodY < 630) game.floodY = 630;
    }
    // wheels splashing through the flood surface
    if (game.train && game.floodY < 760) {
      game.train.cars.forEach(function (car) {
        [car.wheelL, car.wheelR].forEach(function (w) {
          var under = w.y + w.r > game.floodY;
          if (under && !w._wasUnder) splash(w.x, game.floodY);
          w._wasUnder = under;
        });
      });
    }
  }

  // ---- main loop -------------------------------------------------------------------
  function step() {
    game.t++;
    // demo TNT: the collapse scene detonates on a timer
    if (game.demoBlastAt > 0 && game.t >= game.demoBlastAt) {
      game.demoBlastAt = -1;
      detonateAll();
    }
    // weather: rain, lightning, gusts, quakes
    Wx.stepWeather(game.weather, game.world, function () {
      renderer.addShake(8);
      flash('GEMPA! Jembatan berguncang!');
    });
    game.world.step();
    solveTrain();
    collideBall();
    driveTrain();
    stepParticles();
    stepSpilled();
    stepFlood();
    checkCrateSpills();
    if (game.train && game.state === 'test') {
      var loco = game.train.cars[0];
      if (loco.body.x > game.geom.gapRight + 12) winLevel();
      else if (loco.body.y > game.floodY - 6 && game.floodY < 760)
        failLevel('Lokomotif tenggelam dalam banjir! Bangun lebih tinggi / cepat.');
      else if (loco.body.y > 700 || loco.wheelL.y > 710)
        failLevel('Kereta jatuh ke jurang. Perkuat jembatanmu!');
    }
    renderer.draw(game);
    updateHud();
    requestAnimationFrame(step);
  }

  // ---- demo scenes (?demo=) — real renders of this same code --------------------------
  function stageDemo(demo) {
    if (!demo) return;
    if (demo === 'build') {
      L.buildBridge(game.world, game.geom, 'half');
      game.setGhost(500, 560, 620, 504, 'steel');
      game.tool = 'steel';
      game.wood = 42;
    } else if (demo === 'cross') {
      // the storm level: train already mid-bridge, lightning flashing often
      game.levelIdx = 4;
      resetLevel();
      L.buildBridge(game.world, game.geom, 'strong');
      game.weather.flashEvery = 60;
      game.weather.nextFlash = 55;
      startTest(game.geom.gapLeft + 60);
    } else if (demo === 'collapse') {
      // the flood level: weak bridge, wrecking ball swinging, TNT rigged
      game.levelIdx = 3;
      resetLevel();
      L.buildBridge(game.world, game.geom, 'weak');
      game.floodY = 690;
      spawnBall();
      if (game.ball) { game.ball.x = game.geom.gapLeft + 160; game.ball.px = game.ball.x - 9; }
      var midX = (game.geom.gapLeft + game.geom.gapRight) / 2;
      game.tnts.push({ x: midX - 60, y: 560, spent: false });
      game.tnts.push({ x: midX + 60, y: 560, spent: false });
      game.demoBlastAt = game.t + 40;
      startTest();
    } else if (demo === 'win') {
      L.buildBridge(game.world, game.geom, 'strong');
      spawnTrain(game.geom.gapRight + 60);
      game.wood = 35;
      game.state = 'win';
      game.score = 6 * 100 + 35 * 2 + 420;
      document.getElementById('score-value').textContent = game.score + ' poin';
      document.getElementById('score-detail').textContent =
        'Muatan 6/6 selamat • Kayu sisa: 35 • Level 1 dari 5 — Jurang Kecil';
      document.getElementById('panel-win').classList.remove('hidden');
      document.getElementById('btn-next').classList.remove('hidden');
    }
    updateHud();
  }

  // ---- boot ---------------------------------------------------------------------------
  resetLevel();
  game.controller = window.JR.Tools.createController(game);
  var params = new URLSearchParams(window.location.search);
  stageDemo(params.get('demo'));
  updateHud();
  requestAnimationFrame(step);
})();
