// Jembatan Runtuh: Badai & Kereta Barang — src/physics.js
// Own verlet physics engine, no library. Points, distance constraints
// (wood planks snap under strain, steel holds much longer, ropes only
// pull), circle bodies (train wheels, wrecking ball) that collide with
// beams and the ground, and a TNT blast that shatters nearby beams.
(function () {
  'use strict';

  var GRAVITY = 0.55;
  var AIR = 0.995;

  function Point(x, y, pinned, invMass) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.pinned = !!pinned;
    this.invMass = pinned ? 0 : (invMass == null ? 1 : invMass);
  }
  Point.prototype.step = function (wind) {
    if (this.pinned) return;
    var vx = (this.x - this.px) * AIR;
    var vy = (this.y - this.py) * AIR;
    // Wind is a drift, not momentum: record the previous position ahead
    // by the wind so a steady wind moves a free point at the wind speed
    // instead of accelerating it without limit (AIR is near 1, so a
    // constant push would otherwise run away to 200x the wind).
    this.px = this.x + (wind || 0); this.py = this.y;
    this.x += vx + (wind || 0);
    this.y += vy + GRAVITY;
  };

  // A beam: a link between two points. Wood snaps when its strain passes
  // 0.055; steel holds to 0.12. Ropes only resist being pulled apart,
  // never being pushed together, so a rope stay crossing the train's path
  // can never act as a wall.
  function Beam(a, b, kind) {
    this.a = a; this.b = b;
    this.kind = kind || 'plank'; // 'plank' | 'steel' | 'rope' | 'chassis'
    var dx = b.x - a.x, dy = b.y - a.y;
    this.rest = Math.sqrt(dx * dx + dy * dy);
    this.strain = 0;
    this.broken = false;
    this.breakAt = this.kind === 'plank' ? 0.055
      : this.kind === 'steel' ? 0.12 : Infinity;
  }
  Beam.prototype.solve = function () {
    if (this.broken) return;
    var dx = this.b.x - this.a.x, dy = this.b.y - this.a.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    var diff = (dist - this.rest) / dist;
    this.strain = Math.abs(dist - this.rest) / this.rest;
    if (this.kind === 'rope' && diff < 0) return; // ropes go slack
    var im = this.a.invMass + this.b.invMass;
    if (im === 0) return;
    var k = diff / im;
    var cx = dx * k, cy = dy * k;
    this.a.x += cx * this.a.invMass;
    this.a.y += cy * this.a.invMass;
    this.b.x -= cx * this.b.invMass;
    this.b.y -= cy * this.b.invMass;
  };

  // A rolling / swinging circle: train wheels and the wrecking ball.
  function Circle(x, y, r, invMass) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.r = r;
    this.invMass = invMass == null ? 1 : invMass;
  }
  Circle.prototype.step = function (wind) {
    var vx = (this.x - this.px) * AIR;
    var vy = (this.y - this.py) * AIR;
    // same wind bookkeeping as Point.step: drift, not momentum
    this.px = this.x + (wind || 0); this.py = this.y;
    this.x += vx + (wind || 0);
    this.y += vy + GRAVITY;
  };

  // Push a circle out of a beam segment (planks and steel have thickness).
  // Wheels only collide with solid beams, never ropes.
  function collideCircleBeam(c, beam, thickness) {
    if (beam.broken) return false;
    var ax = beam.a.x, ay = beam.a.y, bx = beam.b.x, by = beam.b.y;
    var abx = bx - ax, aby = by - ay;
    var len2 = abx * abx + aby * aby || 0.0001;
    var t = ((c.x - ax) * abx + (c.y - ay) * aby) / len2;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var cx = ax + abx * t, cy = ay + aby * t;
    var dx = c.x - cx, dy = c.y - cy;
    var d = Math.sqrt(dx * dx + dy * dy);
    var min = c.r + thickness;
    if (d >= min || d === 0) return false;
    var nx = dx / d, ny = dy / d;
    var push = min - d;
    c.x += nx * push; c.y += ny * push;
    // nudge the beam points a little so heavy wheels sag the bridge
    var w = 0.08;
    beam.a.x -= nx * push * w * beam.a.invMass;
    beam.a.y -= ny * push * w * beam.a.invMass;
    beam.b.x -= nx * push * w * beam.b.invMass;
    beam.b.y -= ny * push * w * beam.b.invMass;
    return true;
  }

  // World: owns points, beams, circles; steps and solves them.
  function World(opts) {
    this.points = [];
    this.beams = [];
    this.circles = [];
    this.groundY = opts.groundY;       // top of the cliffs
    this.gapLeft = opts.gapLeft;       // canyon left edge (x)
    this.gapRight = opts.gapRight;     // canyon right edge (x)
    this.floorY = opts.floorY || 760;  // canyon floor (below the canvas)
    this.iterations = opts.iterations || 10;
    this.onBreak = opts.onBreak || null;
    this.wind = 0;
  }
  World.prototype.addPoint = function (p) { this.points.push(p); return p; };
  World.prototype.addBeam = function (b) { this.beams.push(b); return b; };
  World.prototype.addCircle = function (c) { this.circles.push(c); return c; };

  World.prototype.groundAt = function (x) {
    return (x < this.gapLeft || x > this.gapRight) ? this.groundY : this.floorY;
  };

  // TNT blast: shatter wood beams inside the radius (steel only when very
  // close), and shove every loose point away from the blast centre.
  World.prototype.blast = function (x, y, radius, power) {
    var i, b, p;
    var broke = [];
    for (i = 0; i < this.beams.length; i++) {
      b = this.beams[i];
      if (b.broken || b.kind === 'rope' || b.kind === 'chassis') continue;
      var mx = (b.a.x + b.b.x) / 2, my = (b.a.y + b.b.y) / 2;
      var d = Math.hypot(mx - x, my - y);
      var killR = b.kind === 'steel' ? radius * 0.55 : radius;
      if (d < killR) { b.broken = true; broke.push(b); }
    }
    for (i = 0; i < this.points.length; i++) {
      p = this.points[i];
      if (p.pinned) continue;
      var dx = p.x - x, dy = p.y - y;
      var dist = Math.hypot(dx, dy) || 0.0001;
      if (dist < radius * 1.2) {
        var f = (1 - dist / (radius * 1.2)) * (power || 3.5);
        p.px -= (dx / dist) * f;
        p.py -= (dy / dist) * f;
      }
    }
    for (i = 0; i < this.circles.length; i++) {
      var c = this.circles[i];
      var cdx = c.x - x, cdy = c.y - y;
      var cdist = Math.hypot(cdx, cdy) || 0.0001;
      if (cdist < radius * 1.2) {
        var cf = (1 - cdist / (radius * 1.2)) * (power || 3.5);
        c.px -= (cdx / cdist) * cf;
        c.py -= (cdy / cdist) * cf;
      }
    }
    if (this.onBreak) {
      for (i = 0; i < broke.length; i++) this.onBreak(broke[i]);
    }
    return broke.length;
  };

  World.prototype.step = function () {
    var i, p, c, b;
    for (i = 0; i < this.points.length; i++) this.points[i].step(this.wind);
    for (i = 0; i < this.circles.length; i++) this.circles[i].step(this.wind);
    // stability clamp: no point or circle may move more than 14px in a
    // frame, so a blast + coupling slingshot can never rocket the train
    // out of the sky (falling speed stays under this)
    var MAXV = 14;
    for (i = 0; i < this.points.length; i++) {
      p = this.points[i];
      var pvx = p.x - p.px, pvy = p.y - p.py;
      if (pvx > MAXV) p.px = p.x - MAXV; else if (pvx < -MAXV) p.px = p.x + MAXV;
      if (pvy > MAXV) p.py = p.y - MAXV; else if (pvy < -MAXV) p.py = p.y + MAXV;
    }
    for (i = 0; i < this.circles.length; i++) {
      c = this.circles[i];
      var cvx = c.x - c.px, cvy = c.y - c.py;
      if (cvx > MAXV) c.px = c.x - MAXV; else if (cvx < -MAXV) c.px = c.x + MAXV;
      if (cvy > MAXV) c.py = c.y - MAXV; else if (cvy < -MAXV) c.py = c.y + MAXV;
    }
    for (var it = 0; it < this.iterations; it++) {
      for (i = 0; i < this.beams.length; i++) this.beams[i].solve();
      // ground + cliff-wall collisions
      for (i = 0; i < this.points.length; i++) {
        p = this.points[i];
        var gy = this.groundAt(p.x);
        if (p.y > gy) { p.y = gy; }
        if (p.x < 4) p.x = 4;
        if (p.x > 1276) p.x = 1276;
      }
      for (i = 0; i < this.circles.length; i++) {
        c = this.circles[i];
        var cg = this.groundAt(c.x);
        if (c.y + c.r > cg) { c.y = cg - c.r; }
        if (c.x - c.r < 4) c.x = 4 + c.r;
        if (c.x + c.r > 1276) c.x = 1276 - c.r;
        for (var j = 0; j < this.beams.length; j++) {
          if (this.beams[j].kind !== 'rope') collideCircleBeam(c, this.beams[j], 5);
        }
      }
    }
    // break over-strained planks and steel after solving
    for (i = 0; i < this.beams.length; i++) {
      b = this.beams[i];
      if (!b.broken && (b.kind === 'plank' || b.kind === 'steel') && b.strain > b.breakAt) {
        b.broken = true;
        if (this.onBreak) this.onBreak(b);
      }
    }
  };

  window.JR = window.JR || {};
  window.JR.Physics = {
    Point: Point, Beam: Beam, Circle: Circle, World: World,
    collideCircleBeam: collideCircleBeam
  };
})();
