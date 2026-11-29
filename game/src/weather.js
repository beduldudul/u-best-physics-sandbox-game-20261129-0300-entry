// Jembatan Runtuh: Badai & Kereta Barang — src/weather.js
// The storm: rain streaks, lightning (flash + bolt + thunder shake),
// wind gusts that push the train and the bridge, and earthquake tremors
// that jolt every loose point. One module, one job: the sky's mood.
(function () {
  'use strict';

  function makeWeather(level) {
    var w = {
      level: level,
      t: 0,
      rain: [],          // {x, y, len, speed}
      wind: 0,           // current wind applied to the world
      gust: 0,           // gust overlay, -1..1
      gustUntil: 0,
      nextGust: 200,
      flash: 0,          // lightning flash brightness 0..1, decays
      bolt: null,        // {x1, y1, x2, y2, segments, life} or null
      nextFlash: 260,
      flashEvery: level.storm ? 150 : 99999,
      quakeUntil: 0,
      nextQuake: 420,
      quaking: false
    };
    // pre-seed rain so the first frame already looks stormy
    if (level.rain) {
      for (var i = 0; i < 90; i++) {
        w.rain.push({
          x: Math.random() * 1280, y: Math.random() * 720,
          len: 12 + Math.random() * 10, speed: 9 + Math.random() * 5
        });
      }
    }
    return w;
  }

  function spawnBolt(w) {
    var x = 300 + Math.random() * 680;
    var segs = [];
    var px = x, py = 0;
    while (py < 420) {
      var nx = px + (Math.random() - 0.5) * 70;
      var ny = py + 40 + Math.random() * 50;
      segs.push([px, py, nx, ny]);
      px = nx; py = ny;
    }
    w.bolt = { segments: segs, life: 10 };
    w.flash = 0.55;
  }

  function stepWeather(w, world, onQuake) {
    w.t++;
    var lv = w.level;
    // --- wind: a slow base sway plus sharp gusts ---
    var base = (lv.wind || 0) * Math.sin(w.t * 0.013);
    if (w.t >= w.nextGust) {
      w.gust = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6);
      w.gustUntil = w.t + 80 + Math.floor(Math.random() * 60);
      w.nextGust = w.t + 260 + Math.floor(Math.random() * 260);
    }
    if (w.t > w.gustUntil) w.gust *= 0.92;
    w.wind = base + w.gust * (lv.wind || 0) * 2.2;
    if (world) world.wind = w.wind;
    // --- rain streaks fall diagonally with the wind ---
    if (lv.rain) {
      for (var i = 0; i < w.rain.length; i++) {
        var r = w.rain[i];
        r.y += r.speed;
        r.x += w.wind * 22;
        if (r.y > 730) { r.y = -20; r.x = Math.random() * 1400 - 60; }
        if (r.x > 1340) r.x = -20;
        if (r.x < -60) r.x = 1300;
      }
    }
    // --- lightning on storm levels ---
    if (lv.storm) {
      if (w.t >= w.nextFlash) {
        spawnBolt(w);
        w.nextFlash = w.t + w.flashEvery + Math.floor(Math.random() * 120);
      }
    }
    if (w.flash > 0) w.flash *= 0.86;
    if (w.bolt) {
      w.bolt.life--;
      if (w.bolt.life <= 0) w.bolt = null;
    }
    // --- earthquake tremors: jolt every loose point sideways ---
    w.quaking = false;
    if (lv.quake) {
      if (w.t >= w.nextQuake) {
        w.quakeUntil = w.t + 42;
        w.nextQuake = w.t + 380 + Math.floor(Math.random() * 220);
        if (onQuake) onQuake();
      }
      if (w.t <= w.quakeUntil) {
        w.quaking = true;
        if (world) {
          for (var j = 0; j < world.points.length; j++) {
            var p = world.points[j];
            if (!p.pinned) p.x += (Math.random() - 0.5) * 1.6;
          }
        }
      }
    }
    return w.wind;
  }

  // Wind label for the HUD: calm / breeze / gusting, with direction.
  function windLabel(w) {
    var v = w.wind;
    var dir = v > 0.02 ? '→' : v < -0.02 ? '←' : '·';
    var strength = Math.abs(v) < 0.03 ? 'tenang'
      : Math.abs(v) < 0.12 ? 'sepoi'
      : Math.abs(v) < 0.25 ? 'kencang' : 'BADAI';
    return 'Angin: ' + dir + ' ' + strength;
  }

  window.JR.Weather = {
    makeWeather: makeWeather, stepWeather: stepWeather,
    windLabel: windLabel, spawnBolt: spawnBolt
  };
})();
