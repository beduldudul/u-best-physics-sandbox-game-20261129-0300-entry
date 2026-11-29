// Jembatan Runtuh: Badai & Kereta Barang — src/tools.js
// Toolbar + mouse/keyboard input: Plank, Steel, Rope, Eraser, TNT,
// Wrecking Ball, Test Train (GO), Clear. Dragging with a beam tool draws
// a beam between two grid-snapped points; beams cost wood from the level
// budget (steel costs double). Clicking a TNT charge detonates it.
(function () {
  'use strict';
  var P = window.JR.Physics;
  var L = window.JR.Levels;

  var GRID = 20;
  var SNAP_R = 26;
  var MAX_BEAM = 240;
  var MIN_BEAM = 36;

  function snap(v) { return Math.round(v / GRID) * GRID; }

  function createController(game) {
    var canvas = game.canvas;
    var drag = null; // {sx, sy, tool}
    var ballDrag = false;

    function mousePos(e) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height)
      };
    }

    function nearestPoint(x, y) {
      var best = null, bd = SNAP_R;
      var pts = game.world.points;
      for (var i = 0; i < pts.length; i++) {
        var d = Math.hypot(pts[i].x - x, pts[i].y - y);
        if (d < bd) { bd = d; best = pts[i]; }
      }
      return best;
    }

    function anchorAt(x, y) {
      var p = nearestPoint(x, y);
      if (p) return p;
      return game.world.addPoint(new P.Point(snap(x), snap(y), false, 1));
    }

    function tryBeam(x1, y1, x2, y2, kind) {
      var len = Math.hypot(x2 - x1, y2 - y1);
      if (len < MIN_BEAM || len > MAX_BEAM) {
        game.flash('Panjang balok 36–240 px!');
        return false;
      }
      var a = anchorAt(x1, y1), b = anchorAt(x2, y2);
      if (a === b) return false;
      // no duplicate beam between the same two points
      var beams = game.world.beams;
      for (var i = 0; i < beams.length; i++) {
        var bm = beams[i];
        if (!bm.broken && ((bm.a === a && bm.b === b) || (bm.a === b && bm.b === a))) return false;
      }
      var cost = kind === 'rope' ? Math.max(1, Math.ceil(len / 20)) : L.beamCost(a, b, kind);
      if (game.wood < cost) { game.flash('Kayu habis! Hapus balok atau reset.'); return false; }
      game.world.addBeam(new P.Beam(a, b, kind));
      game.wood -= cost;
      game.updateHud();
      return true;
    }

    function eraseAt(x, y) {
      var beams = game.world.beams;
      var best = null, bd = 18;
      for (var i = 0; i < beams.length; i++) {
        var b = beams[i];
        if (b.broken || b.kind === 'chassis') continue;
        var ax = b.a.x, ay = b.a.y, bx = b.b.x, by = b.b.y;
        var abx = bx - ax, aby = by - ay;
        var len2 = abx * abx + aby * aby || 1;
        var t = ((x - ax) * abx + (y - ay) * aby) / len2;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        var d = Math.hypot(x - (ax + abx * t), y - (ay + aby * t));
        if (d < bd) { bd = d; best = b; }
      }
      if (best) {
        best.broken = true;
        game.wood += Math.max(1, Math.floor(L.beamCost(best.a, best.b, best.kind) / 2));
        game.updateHud();
      }
    }

    function tntAt(x, y) {
      // click a live charge to detonate it
      for (var i = 0; i < game.tnts.length; i++) {
        var t = game.tnts[i];
        if (!t.spent && Math.hypot(t.x - x, t.y - y) < 26) {
          game.detonate(t);
          return true;
        }
      }
      return false;
    }

    function placeTnt(x, y) {
      if (game.wood < 6) { game.flash('Butuh 6 kayu untuk TNT!'); return; }
      game.tnts.push({ x: snap(x), y: snap(y), spent: false });
      game.wood -= 6;
      game.updateHud();
    }

    canvas.addEventListener('mousedown', function (e) {
      var m = mousePos(e);
      // TNT always detonates on click, in build mode and during a test
      if (tntAt(m.x, m.y)) return;
      if (game.state !== 'build') return;
      if (game.tool === 'ball') {
        ballDrag = true;
        if (game.ball) { game.ball.x = m.x; game.ball.y = m.y; game.ball.px = m.x; game.ball.py = m.y; }
        return;
      }
      if (game.tool === 'erase') { eraseAt(m.x, m.y); return; }
      if (game.tool === 'tnt') { placeTnt(m.x, m.y); return; }
      if (game.tool === 'plank' || game.tool === 'steel' || game.tool === 'rope') {
        drag = { sx: snap(m.x), sy: snap(m.y), tool: game.tool };
        game.setGhost(drag.sx, drag.sy, m.x, m.y, drag.tool);
      }
    });
    canvas.addEventListener('mousemove', function (e) {
      var m = mousePos(e);
      if (ballDrag && game.ball) {
        game.ball.x = m.x; game.ball.y = m.y;
        game.ball.px = m.x; game.ball.py = m.y;
        return;
      }
      if (drag) game.setGhost(drag.sx, drag.sy, snap(m.x), snap(m.y), drag.tool);
    });
    window.addEventListener('mouseup', function (e) {
      if (ballDrag) { ballDrag = false; return; }
      if (!drag) return;
      var m = mousePos(e);
      var x2 = snap(m.x), y2 = snap(m.y);
      game.clearGhost();
      tryBeam(drag.sx, drag.sy, x2, y2, drag.tool);
      drag = null;
    });

    // toolbar buttons
    var buttons = document.querySelectorAll('#toolbar [data-tool]');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = btn.getAttribute('data-tool');
        if (t === 'test') { game.startTest(); return; }
        if (t === 'clear') { game.clearBridge(); return; }
        if (t === 'ball') { game.spawnBall(); }
        game.setTool(t);
      });
    });
    document.getElementById('btn-next').addEventListener('click', function () { game.nextLevel(); });
    document.getElementById('btn-reset').addEventListener('click', function () { game.resetLevel(); });

    window.addEventListener('keydown', function (e) {
      if (e.key === '1') game.setTool('plank');
      else if (e.key === '2') game.setTool('steel');
      else if (e.key === '3') game.setTool('rope');
      else if (e.key === '4') game.setTool('erase');
      else if (e.key === '5') game.setTool('tnt');
      else if (e.key === '6') { game.spawnBall(); game.setTool('ball'); }
      else if (e.key === ' ') { e.preventDefault(); game.startTest(); }
      else if (e.key === 'r' || e.key === 'R') game.resetLevel();
      else if (e.key === 'g' || e.key === 'G') { game.spawnBall(); game.setTool('ball'); }
      else if (e.key === 't' || e.key === 'T') game.detonateAll();
    });

    return {
      setToolButton: function (tool) {
        buttons.forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-tool') === tool);
        });
      }
    };
  }

  window.JR.Tools = { createController: createController };
})();
