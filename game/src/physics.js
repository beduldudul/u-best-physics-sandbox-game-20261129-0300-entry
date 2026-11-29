// Jembatan Runtuh — src/physics.js
// Own verlet physics engine, no library. Points, distance constraints
// (planks break under strain, ropes only pull), and circle bodies
// (cart wheels, wrecking ball) that collide with beams and the ground.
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
    this.px = this.x; this.py = this.y;
    this.x += vx + (wind || 0);
    this.y += vy + GRAVITY;
  };

  // A beam: a rigid-ish link between two points. Planks snap when the
  // strain (relative stretch) passes their limit; ropes only resist
  // being pulled apart, never being pushed together.
  function Beam(a, b, kind) {
    this.a = a; this.b = b;
    this.kind = kind || 'plank'; // 'plank' | 'rope' | 'chassis'
    var dx = b.x - a.x, dy = b.y - a.y;
    this.rest = Math.sqrt(dx * dx + dy * dy);
    this.strain = 0;
    this.broken = false;
    this.breakAt = this.kind === 'plank' ? 0.055 : Infinity;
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

  // A rolling / swinging circle: cart wheels and the wrecking ball.
  function Circle(x, y, r, invMass) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.r = r;
    this.invMass = invMass == null ? 1 : invMass;
  }
  Circle.prototype.step = function (wind) {
    var vx = (this.x - this.px) * AIR;
    var vy = (this.y - this.py) * AIR;
    this.px = this.x; this.py = this.y;
    this.x += vx + (wind || 0);
    this.y += vy + GRAVITY;
  };

  // Push a circle out of a beam segment (planks have thickness).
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

  World.prototype.step = function () {
    var i, p, c, b;
    for (i = 0; i < this.points.length; i++) this.points[i].step(this.wind);
    for (i = 0; i < this.circles.length; i++) this.circles[i].step(this.wind);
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
          // wheels roll over rope stays: a rope crossing the cart's path
          // would act as a wall (it is anchored at both ends), so the
          // wheels only collide with solid planks, never ropes
          if (this.beams[j].kind !== 'rope') collideCircleBeam(c, this.beams[j], 5);
        }
      }
    }
    // break over-strained planks after solving
    for (i = 0; i < this.beams.length; i++) {
      b = this.beams[i];
      if (!b.broken && b.kind === 'plank' && b.strain > b.breakAt) {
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
