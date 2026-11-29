// Jembatan Runtuh: Badai & Kereta Barang — src/render.js
// All drawing: storm sky, rain, lightning bolts, flood water, cliffs,
// beams with wood grain / steel rivets / strain glow, ropes, the freight
// train with its wagons and crates, TNT charges, the wrecking ball,
// particles, and screen shake.
(function () {
  'use strict';

  function makeRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    var shake = 0;
    var clouds = [];
    for (var i = 0; i < 7; i++) {
      clouds.push({ x: Math.random() * W, y: 36 + Math.random() * 130,
                    s: 0.6 + Math.random() * 1.1, v: 0.2 + Math.random() * 0.3 });
    }

    function addShake(amount) { shake = Math.min(16, shake + amount); }

    function drawSky(levelIdx, level, t, weather) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      if (level.storm) { // night thunderstorm
        g.addColorStop(0, '#1c2438'); g.addColorStop(0.55, '#3a4666');
        g.addColorStop(1, '#7a6a58');
      } else if (level.rain) { // grey rainy dusk
        g.addColorStop(0, '#4d5a70'); g.addColorStop(0.6, '#7d8aa0');
        g.addColorStop(1, '#c9a06a');
      } else {
        g.addColorStop(0, '#7ec8f7'); g.addColorStop(0.6, '#bfe6fb');
        g.addColorStop(1, '#ffe9b8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // sun or storm moon
      if (level.storm) {
        ctx.fillStyle = '#e8ecf5';
        ctx.beginPath(); ctx.arc(1090, 84, 30, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(232,236,245,0.25)';
        ctx.beginPath(); ctx.arc(1090, 84, 46, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(1080, 90, 42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,243,196,0.35)';
        ctx.beginPath(); ctx.arc(1080, 90, 62, 0, Math.PI * 2); ctx.fill();
      }
      // drifting clouds — dark and heavy on storm levels
      ctx.fillStyle = level.storm ? 'rgba(28,32,48,0.9)'
        : level.rain ? 'rgba(70,80,100,0.75)' : 'rgba(255,255,255,0.85)';
      for (var i = 0; i < clouds.length; i++) {
        var c = clouds[i];
        c.x += c.v; if (c.x > W + 110) c.x = -110;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, 52 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x + 34 * c.s, c.y + 7 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // parallax hills
      ctx.fillStyle = level.storm ? '#3d4a3a' : '#8fbf7f';
      ctx.beginPath(); ctx.moveTo(0, 560);
      for (var x = 0; x <= W; x += 40) ctx.lineTo(x, 500 + Math.sin(x * 0.008 + 1) * 26);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = level.storm ? '#2f3a2e' : '#6da85e';
      ctx.beginPath(); ctx.moveTo(0, 560);
      for (var x2 = 0; x2 <= W; x2 += 40) ctx.lineTo(x2, 530 + Math.sin(x2 * 0.011 + 4) * 18);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      // rain streaks
      if (weather && weather.rain.length) {
        ctx.strokeStyle = 'rgba(200,220,255,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var r = 0; r < weather.rain.length; r++) {
          var drop = weather.rain[r];
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - weather.wind * 30, drop.y + drop.len);
        }
        ctx.stroke();
      }
      // lightning bolt + flash wash
      if (weather && weather.bolt) {
        ctx.strokeStyle = '#fffbe0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (var s = 0; s < weather.bolt.segments.length; s++) {
          var seg = weather.bolt.segments[s];
          ctx.moveTo(seg[0], seg[1]);
          ctx.lineTo(seg[2], seg[3]);
        }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,251,224,0.5)';
        ctx.lineWidth = 9;
        ctx.stroke();
      }
      if (weather && weather.flash > 0.02) {
        ctx.fillStyle = 'rgba(255,250,220,' + weather.flash.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    function drawCliffs(geom, floodY) {
      // left + right cliff rock faces, grassy tops
      ctx.fillStyle = '#7a4e2c';
      ctx.fillRect(0, geom.groundY, geom.gapLeft, H - geom.groundY);
      ctx.fillRect(geom.gapRight, geom.groundY, W - geom.gapRight, H - geom.groundY);
      ctx.fillStyle = '#5f3a1f';
      for (var i = 0; i < 26; i++) {
        var cx = (i * 97) % W;
        var cy = geom.groundY + 24 + ((i * 53) % 120);
        if (cx > geom.gapLeft - 20 && cx < geom.gapRight + 20) continue;
        ctx.fillRect(cx, cy, 26, 10);
      }
      ctx.fillStyle = '#4d8a3f';
      ctx.fillRect(0, geom.groundY - 8, geom.gapLeft, 12);
      ctx.fillRect(geom.gapRight, geom.groundY - 8, W - geom.gapRight, 12);
      // canyon depth: dark below
      var g = ctx.createLinearGradient(0, geom.groundY + 40, 0, H);
      g.addColorStop(0, 'rgba(30,16,8,0)'); g.addColorStop(1, 'rgba(30,16,8,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(geom.gapLeft, geom.groundY, geom.gapRight - geom.gapLeft, H - geom.groundY);
      // flood water rising in the canyon
      if (floodY < 760) {
        var wg = ctx.createLinearGradient(0, floodY, 0, H);
        wg.addColorStop(0, 'rgba(38,110,160,0.82)');
        wg.addColorStop(1, 'rgba(12,50,90,0.92)');
        ctx.fillStyle = wg;
        ctx.fillRect(geom.gapLeft, floodY, geom.gapRight - geom.gapLeft, H - floodY);
        // choppy surface line
        ctx.strokeStyle = 'rgba(180,225,255,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (var wx = geom.gapLeft; wx <= geom.gapRight; wx += 16) {
          var wy = floodY + Math.sin(wx * 0.06 + Date.now() * 0.002) * 2.5;
          if (wx === geom.gapLeft) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }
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
      if (b.kind === 'steel') {
        // steel beam: slate body, pale edge, rivets
        ctx.strokeStyle = '#5a6b7d'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
        ctx.strokeStyle = '#8fa3b5'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.a.x + nx * 2, b.a.y + ny * 2);
        ctx.lineTo(b.b.x + nx * 2, b.b.y + ny * 2);
        ctx.stroke();
        ctx.fillStyle = '#2e3a46';
        ctx.beginPath(); ctx.arc(b.a.x, b.a.y, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(b.b.x, b.b.y, 3, 0, Math.PI * 2); ctx.fill();
        // strain glow: steel reddens only when truly near snapping
        if (b.strain > 0.05) {
          var s2 = Math.min(1, (b.strain - 0.05) / 0.07);
          ctx.strokeStyle = 'rgba(230,50,30,' + (0.25 + 0.55 * s2) + ')';
          ctx.lineWidth = 11;
          ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
        }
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

    function drawTnt(tnts) {
      for (var i = 0; i < tnts.length; i++) {
        var t = tnts[i];
        if (t.spent) continue;
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(-11, -8, 22, 16);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(-11, -8, 22, 5);
        ctx.strokeStyle = '#7b241c'; ctx.lineWidth = 2;
        ctx.strokeRect(-11, -8, 22, 16);
        ctx.fillStyle = '#f5ead6';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TNT', 0, 4);
        // sparking fuse
        ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(6, -16, 10, -14); ctx.stroke();
        ctx.fillStyle = '#ffd23d';
        ctx.beginPath(); ctx.arc(10, -14, 3 + Math.random() * 2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    function wagonAngle(car) {
      return Math.atan2(car.wheelR.y - car.wheelL.y, car.wheelR.x - car.wheelL.x);
    }

    function drawCar(car, isLoco) {
      var w1 = car.wheelL, w2 = car.wheelR, body = car.body;
      var ang = wagonAngle(car);
      var mx = (w1.x + w2.x) / 2, my = (w1.y + w2.y) / 2;
      // chassis
      ctx.strokeStyle = isLoco ? '#8e2f23' : '#5d4030'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w1.x, w1.y - 6); ctx.lineTo(w2.x, w2.y - 6); ctx.stroke();
      // coupling links to the next car are drawn by the train loop
      ctx.save();
      ctx.translate(mx, my - 16);
      ctx.rotate(ang);
      if (isLoco) {
        // locomotive body + chimney + cabin
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(-30, -22, 60, 22);
        ctx.fillStyle = '#8e2f23';
        ctx.fillRect(-30, -22, 18, 30);
        ctx.fillStyle = '#2b2b2b';
        ctx.fillRect(14, -38, 10, 18); // chimney
        ctx.fillStyle = '#f2c230';
        ctx.beginPath(); ctx.arc(19, -40, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe9b8';
        ctx.fillRect(-26, -18, 12, 10); // cabin window
      } else {
        // wagon bed + side boards
        ctx.fillStyle = '#8a5a33';
        ctx.fillRect(-30, -14, 60, 14);
        ctx.fillStyle = '#6e4525';
        ctx.fillRect(-30, -22, 60, 8);
      }
      // crates riding on the wagon
      if (!isLoco && car.crates) {
        for (var i = 0; i < car.crates.length; i++) {
          var cr = car.crates[i];
          if (cr.state !== 'carried') continue;
          var cx = (i === 0 ? -13 : 13);
          ctx.fillStyle = '#d8a24a';
          ctx.fillRect(cx - 11, -40, 22, 18);
          ctx.strokeStyle = '#8a5f22'; ctx.lineWidth = 2;
          ctx.strokeRect(cx - 11, -40, 22, 18);
          ctx.beginPath(); ctx.moveTo(cx - 11, -40); ctx.lineTo(cx + 11, -22); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx + 11, -40); ctx.lineTo(cx - 11, -22); ctx.stroke();
        }
      }
      ctx.restore();
      // wheels with spokes
      [w1, w2].forEach(function (w) {
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a8f96'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(w.x - w.r + 2, w.y); ctx.lineTo(w.x + w.r - 2, w.y); ctx.stroke();
        ctx.fillStyle = '#cfd6dd';
        ctx.beginPath(); ctx.arc(w.x, w.y, 4, 0, Math.PI * 2); ctx.fill();
      });
    }

    function drawTrain(train) {
      if (!train) return;
      // coupling chains between cars (slack rope links)
      for (var i = 0; i < train.cars.length - 1; i++) {
        var a = train.cars[i].body, b = train.cars[i + 1].body;
        var sag = 10;
        ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 8);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y - 8);
        ctx.stroke();
      }
      for (var j = 0; j < train.cars.length; j++) {
        drawCar(train.cars[j], j === 0);
      }
      // spilled crates falling / floating as debris
      for (var k = 0; k < train.spilled.length; k++) {
        var cr = train.spilled[k];
        ctx.save();
        ctx.translate(cr.x, cr.y);
        ctx.rotate(cr.rot);
        ctx.fillStyle = '#d8a24a';
        ctx.fillRect(-11, -9, 22, 18);
        ctx.strokeStyle = '#8a5f22'; ctx.lineWidth = 2;
        ctx.strokeRect(-11, -9, 22, 18);
        ctx.restore();
      }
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
      drawSky(state.levelIdx, state.geom.level, state.t, state.weather);
      drawCliffs(state.geom, state.floodY);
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
      drawTnt(state.tnts);
      drawBall(state.ball, state.ballPivot, state.ballR);
      drawTrain(state.train);
      drawParticles(state.particles);
      // ghost beam preview while dragging
      if (state.ghost) {
        ctx.strokeStyle = state.ghost.kind === 'steel'
          ? 'rgba(120,140,160,0.6)' : 'rgba(164,113,58,0.55)';
        ctx.lineWidth = state.ghost.kind === 'steel' ? 9 : 10;
        ctx.lineCap = 'round';
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(state.ghost.x1, state.ghost.y1);
        ctx.lineTo(state.ghost.x2, state.ghost.y2); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    return { draw: draw, addShake: addShake, wagonAngle: wagonAngle };
  }

  window.JR.Render = { makeRenderer: makeRenderer };
})();
