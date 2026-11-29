// Jembatan Runtuh — src/main.js
// Game loop, state machine (build / test / win / fail), the test cart,
// the wrecking ball, scoring, HUD, and the ?demo= scenes the
// screenshots are taken from (real renders of this same code).
(function () {
  'use strict';
  var P = window.JR.Physics;
  var L = window.JR.Levels;
  var R = window.JR.Render;

  var canvas = document.getElementById('game');
  var renderer = R.makeRenderer(canvas);
  var W = canvas.width;

  var game = {
    canvas: canvas,
    world: null,
    geom: null,
    levelIdx: 0,
    state: 'build', // build | test | win | fail
    tool: 'plank',
    wood: 0,
    cart: null,
    ball: null,
    ballPivot: null,
    ballPivotPoint: null,
    particles: [],
    ghost: null,
    t: 0,
    score: 0,
    driving: false,
    controller: null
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
        burst((b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, '#a4713a', 10, 3.5);
        burst((b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, '#d8b078', 6, 2);
        renderer.addShake(5);
      }
    });
    L.cliffAnchors(game.world, geom);
    game.wood = geom.level.budget;
    game.cart = null; game.ball = null; game.ballPivot = null; game.ballPivotPoint = null;
    game.particles = []; game.ghost = null;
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
    game.wood = game.geom.level.budget;
    updateHud();
  }

  // ---- cart ------------------------------------------------------------
  function spawnCart(x, y) {
    var body = game.world.addPoint(new P.Point(x, y - 34, false, 0.6));
    var wl = new P.Circle(x - 28, y - 14, 14, 0.45);
    var wr = new P.Circle(x + 28, y - 14, 14, 0.45);
    game.world.addCircle(wl); game.world.addCircle(wr);
    game.cart = { body: body, wheelL: wl, wheelR: wr, startX: x };
    return game.cart;
  }
  function removeCart() {
    if (!game.cart) return;
    var bi = game.world.points.indexOf(game.cart.body);
    if (bi >= 0) game.world.points.splice(bi, 1);
    [game.cart.wheelL, game.cart.wheelR].forEach(function (w) {
      var i = game.world.circles.indexOf(w);
      if (i >= 0) game.world.circles.splice(i, 1);
    });
    game.cart = null;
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
  function solveCart() {
    var c = game.cart;
    if (!c) return;
    for (var i = 0; i < 3; i++) {
      constrainPair(c.body, c.wheelL, 38);
      constrainPair(c.body, c.wheelR, 38);
      constrainPair(c.wheelL, c.wheelR, 56);
    }
  }
  function driveCart() {
    var c = game.cart;
    if (!c || !game.driving) return;
    // pin the wheels' velocity so the cart plows steadily over sagging
    // deck joints instead of stalling in a valley between planks
    [c.wheelL, c.wheelR].forEach(function (w) {
      var vx = w.x - w.px;
      if (vx < 3.2) { w.px = w.x - 3.2; }
    });
  }

  // ---- wrecking ball ---------------------------------------------------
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
      if (bm.broken || bm.kind === 'rope') continue;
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
        // hard hits snap planks
        if (speed > 3.5 && bm.kind === 'plank') {
          bm.broken = true;
          burst(cx, cy, '#a4713a', 12, 4);
          renderer.addShake(7);
        } else {
          // shove the beam a little so hits visibly shake the bridge
          bm.a.x -= nx * 1.5 * bm.a.invMass; bm.a.y -= ny * 1.5 * bm.a.invMass;
          bm.b.x -= nx * 1.5 * bm.b.invMass; bm.b.y -= ny * 1.5 * bm.b.invMass;
        }
      }
    }
    var gy = game.world.groundAt(b.x);
    if (b.y + game.ballR > gy) b.y = gy - game.ballR;
  }

  // ---- state machine ---------------------------------------------------
  function startTest() {
    if (game.state === 'test') { backToBuild(); return; }
    if (game.state !== 'build') return;
    removeCart();
    spawnCart(game.geom.gapLeft - 80, game.geom.groundY);
    game.state = 'test';
    game.driving = true;
    updateHud();
  }
  function backToBuild() {
    removeCart();
    game.state = 'build';
    game.driving = false;
    hidePanels();
    updateHud();
  }
  function winLevel() {
    game.state = 'win';
    game.driving = false;
    var crossed = Math.round(game.geom.gapRight - game.geom.gapLeft);
    game.score = crossed + game.wood * 2 + game.levelIdx * 150;
    document.getElementById('score-value').textContent = game.score + ' poin';
    document.getElementById('score-detail').textContent =
      'Jembatan ' + game.geom.level.name + ' dilewati! Kayu sisa: ' + game.wood +
      ' • Level ' + (game.levelIdx + 1) + ' dari 3';
    document.getElementById('panel-win').classList.remove('hidden');
    document.getElementById('btn-next').classList.remove('hidden');
    burst(game.cart.body.x, game.cart.body.y - 40, '#f2c230', 30, 5);
    updateHud();
  }
  function failLevel(reason) {
    game.state = 'fail';
    game.driving = false;
    document.getElementById('fail-reason').textContent = reason;
    document.getElementById('panel-fail').classList.remove('hidden');
    updateHud();
  }
  function nextLevel() {
    if (game.levelIdx < 2) { game.levelIdx++; resetLevel(); }
    else { game.levelIdx = 0; resetLevel(); }
  }
  function hidePanels() {
    document.getElementById('panel-win').classList.add('hidden');
    document.getElementById('panel-fail').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
  }

  // ---- HUD ---------------------------------------------------------------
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
      'Level ' + (game.levelIdx + 1) + '/3 — ' + game.geom.level.name;
    document.getElementById('hud-state').textContent =
      game.state === 'build' ? 'Mode Bangun — seret untuk membuat balok'
      : game.state === 'test' ? 'Uji jalan! Gerobak melaju…'
      : game.state === 'win' ? 'Jembatan berhasil dilewati!'
      : 'Gerobak jatuh ke jurang!';
    document.getElementById('hud-hint').textContent = game.geom.level.hint;
    if (game.controller) game.controller.setToolButton(game.tool);
  }
  function setTool(t) {
    game.tool = t;
    updateHud();
  }

  // ---- game API for the tools controller ---------------------------------
  game.resetLevel = resetLevel;
  game.clearBridge = clearBridge;
  game.startTest = startTest;
  game.nextLevel = nextLevel;
  game.spawnBall = spawnBall;
  game.setTool = setTool;
  game.flash = flash;
  game.updateHud = updateHud;
  game.setGhost = function (x1, y1, x2, y2) { game.ghost = { x1: x1, y1: y1, x2: x2, y2: y2 }; };
  game.clearGhost = function () { game.ghost = null; };

  // ---- main loop ---------------------------------------------------------
  function step() {
    game.t++;
    // wind on level 3
    game.world.wind = game.geom.level.wind * Math.sin(game.t * 0.02) * 2;
    game.world.step();
    solveCart();
    collideBall();
    driveCart();
    stepParticles();
    if (game.cart && game.state === 'test') {
      var c = game.cart;
      if (c.body.x > game.geom.gapRight + 12) winLevel();
      else if (c.body.y > 700 || c.wheelL.y > 710) failLevel('Gerobak jatuh ke jurang. Perkuat jembatanmu!');
    }
    renderer.draw(game);
    requestAnimationFrame(step);
  }

  // ---- demo scenes (?demo=) — real renders of this same code ------------
  function stageDemo(demo) {
    if (!demo) return;
    if (demo === 'build') {
      L.buildBridge(game.world, game.geom, 'half');
      game.setGhost(500, 560, 620, 504);
      game.tool = 'plank';
      game.wood = 42;
    } else if (demo === 'cross') {
      L.buildBridge(game.world, game.geom, 'strong');
      startTest();
    } else if (demo === 'collapse') {
      game.levelIdx = 1;
      resetLevel();
      L.buildBridge(game.world, game.geom, 'weak');
      // no pre-break: the ball smashes the weak bridge while the cart
      // is mid-span, so the collapse unfolds on camera
      spawnBall();
      if (game.ball) { game.ball.x = game.geom.gapLeft + 160; game.ball.px = game.ball.x - 9; }
      startTest();
    } else if (demo === 'win') {
      L.buildBridge(game.world, game.geom, 'strong');
      spawnCart(game.geom.gapRight + 60, game.geom.groundY);
      game.wood = 35;
      game.state = 'win';
      game.score = 420 + 35 * 2;
      document.getElementById('score-value').textContent = game.score + ' poin';
      document.getElementById('score-detail').textContent =
        'Jembatan Jurang Kecil dilewati! Kayu sisa: 35 • Level 1 dari 3';
      document.getElementById('panel-win').classList.remove('hidden');
      document.getElementById('btn-next').classList.remove('hidden');
    }
    updateHud();
  }

  // ---- boot ---------------------------------------------------------------
  resetLevel();
  game.controller = window.JR.Tools.createController(game);
  var params = new URLSearchParams(window.location.search);
  stageDemo(params.get('demo'));
  updateHud();
  requestAnimationFrame(step);
})();
