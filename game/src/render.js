// Jembatan Runtuh — src/render.js
// All drawing: sky, parallax hills, cliffs, beams with wood grain and
// strain glow, ropes, the cart, the wrecking ball, particles, screen shake.
(function () {
  'use strict';

  function makeRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    var shake = 0;
    var clouds = [];
    for (var i = 0; i < 6; i++) {
      clouds.push({ x: Math.random() * W, y: 40 + Math.random() * 120,
                    s: 0.6 + Math.random() * 0.9, v: 0.15 + Math.random() * 0.2 });
    }

    function addShake(amount) { shake = Math.min(14, shake + amount); }

    function drawSky(levelIdx, t) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      if (levelIdx === 2) { // stormy dusk on level 3
        g.addColorStop(0, '#3d4a6b'); g.addColorStop(0.6, '#8a7a72'); g.addColorStop(1, '#e8b06a');
      } else {
        g.addColorStop(0, '#7ec8f7'); g.addColorStop(0.6, '#bfe6fb'); g.addColorStop(1, '#ffe9b8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // sun
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(1080, 90, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,243,196,0.35)';
      ctx.beginPath(); ctx.arc(1080, 90, 62, 0, Math.PI * 2); ctx.fill();
      // drifting clouds
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (var i = 0; i < clouds.length; i++) {
        var c = clouds[i];
        c.x += c.v; if (c.x > W + 90) c.x = -90;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x + 30 * c.s, c.y + 6 * c.s, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // parallax hills
      ctx.fillStyle = '#8fbf7f';
      ctx.beginPath(); ctx.moveTo(0, 560);
      for (var x = 0; x <= W; x += 40) ctx.lineTo(x, 500 + Math.sin(x * 0.008 + 1) * 26);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6da85e';
      ctx.beginPath(); ctx.moveTo(0, 560);
      for (var x2 = 0; x2 <= W; x2 += 40) ctx.lineTo(x2, 530 + Math.sin(x2 * 0.011 + 4) * 18);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    }

    function drawCliffs(geom) {
      // left + right cliff rock faces, grassy tops
      ctx.fillStyle = '#8a5a33';
      ctx.fillRect(0, geom.groundY, geom.gapLeft, H - geom.groundY);
      ctx.fillRect(geom.gapRight, geom.groundY, W - geom.gapRight, H - geom.groundY);
      ctx.fillStyle = '#6e4525';
      for (var i = 0; i < 26; i++) {
        var cx = (i * 97) % W;
        var cy = geom.groundY + 24 + ((i * 53) % 120);
        if (cx > geom.gapLeft - 20 && cx < geom.gapRight + 20) continue;
        ctx.fillRect(cx, cy, 26, 10);
      }
      ctx.fillStyle = '#57a047';
      ctx.fillRect(0, geom.groundY - 8, geom.gapLeft, 12);
      ctx.fillRect(geom.gapRight, geom.groundY - 8, W - geom.gapRight, 12);
      // canyon depth: dark below
      var g = ctx.createLinearGradient(0, geom.groundY + 40, 0, H);
      g.addColorStop(0, 'rgba(30,16,8,0)'); g.addColorStop(1, 'rgba(30,16,8,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(geom.gapLeft, geom.groundY, geom.gapRight - geom.gapLeft, H - geom.groundY);
      // goal flag on the far cliff
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(geom.gapRight + 46, geom.groundY - 8);
      ctx.lineTo(geom.gapRight + 46, geom.groundY - 62); ctx.stroke();
      ctx.fillStyle = '#e33f2f';
      ctx.beginPath();
      ctx.moveTo(geom.gapRight + 46, geom.groundY - 62);
      ctx.lineTo(geom.gapRight + 84, geom.groundY - 50);
      ctx.lineTo(geom.gapRight + 46, geom.groundY - 38);
      ctx.closePath(); ctx.fill();
    }

    function drawBeam(b) {
      if (b.broken) return;
      var dx = b.b.x - b.a.x, dy = b.b.y - b.a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      if (b.kind === 'rope') {
        ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
        return;
      }
      // plank body
      ctx.strokeStyle = '#a4713a'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
      // wood grain line
      ctx.strokeStyle = '#7d5222'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.a.x + nx * 2, b.a.y + ny * 2);
      ctx.lineTo(b.b.x + nx * 2, b.b.y + ny * 2);
      ctx.stroke();
      // strain glow: beams redden as they near snapping
      if (b.strain > 0.02) {
        var s = Math.min(1, (b.strain - 0.02) / 0.035);
        ctx.strokeStyle = 'rgba(230,50,30,' + (0.25 + 0.55 * s) + ')';
        ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
      }
      // joint bolts
      ctx.fillStyle = '#4a2f14';
      ctx.beginPath(); ctx.arc(b.a.x, b.a.y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.b.x, b.b.y, 3, 0, Math.PI * 2); ctx.fill();
    }

    function drawBall(ball, pivot, radius) {
      if (!ball) return;
      var r = radius || 26;
      ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(pivot.x, pivot.y); ctx.lineTo(ball.x, ball.y); ctx.stroke();
      var g = ctx.createRadialGradient(ball.x - 8, ball.y - 10, 4, ball.x, ball.y, r);
      g.addColorStop(0, '#8a8f96'); g.addColorStop(1, '#3c4046');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(ball.x - 9, ball.y - 11, 8, 0, Math.PI * 2); ctx.fill();
    }

    function drawCart(cart) {
      if (!cart) return;
      var w1 = cart.wheelL, w2 = cart.wheelR, body = cart.body;
      // chassis
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w1.x, w1.y - 6); ctx.lineTo(w2.x, w2.y - 6); ctx.stroke();
      // cart bed + driver
      var mx = (w1.x + w2.x) / 2, my = (w1.y + w2.y) / 2;
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(mx - 26, my - 30, 52, 22);
      ctx.fillStyle = '#f7c873';
      ctx.beginPath(); ctx.arc(mx - 2, my - 38, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c6e31';
      ctx.fillRect(mx - 11, my - 30, 18, 8);
      // wheels
      [w1, w2].forEach(function (w) {
        ctx.fillStyle = '#2b2b2b';
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cfd6dd';
        ctx.beginPath(); ctx.arc(w.x, w.y, 5, 0, Math.PI * 2); ctx.fill();
      });
    }

    function drawParticles(particles) {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
    }

    function draw(state) {
      ctx.save();
      if (shake > 0.3) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.88;
      } else shake = 0;
      drawSky(state.levelIdx, state.t);
      drawCliffs(state.geom);
      // crane mast for the wrecking ball
      if (state.ballPivot) {
        ctx.strokeStyle = '#555'; ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(state.ballPivot.x, 40); ctx.lineTo(state.ballPivot.x, state.ballPivot.y);
        ctx.stroke();
        ctx.fillStyle = '#f2c230';
        ctx.fillRect(state.ballPivot.x - 14, 40, 28, 14);
      }
      for (var i = 0; i < state.world.beams.length; i++) drawBeam(state.world.beams[i]);
      drawBall(state.ball, state.ballPivot, state.ballR);
      drawCart(state.cart);
      drawParticles(state.particles);
      // ghost plank preview while dragging
      if (state.ghost) {
        ctx.strokeStyle = 'rgba(164,113,58,0.55)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(state.ghost.x1, state.ghost.y1);
        ctx.lineTo(state.ghost.x2, state.ghost.y2); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    return { draw: draw, addShake: addShake };
  }

  window.JR.Render = { makeRenderer: makeRenderer };
})();
