// Jembatan Runtuh: Badai & Kereta Barang — src/levels.js
// Level definitions and the bridge pre-builders the demo scenes use.
// A bridge is a row of deck points across the canyon with planks between
// neighbours, diagonal braces for strength, steel stays on the wide gaps,
// and ropes hanging the deck from anchor masts above the cliff edges.
(function () {
  'use strict';
  var P = window.JR.Physics;

  var LEVELS = [
    { name: 'Jurang Kecil', gap: 420, budget: 110, wind: 0,
      rain: false, storm: false, quake: false, floodRate: 0,
      hint: 'Bangun jembatan kayu, lalu kirim kereta barang.' },
    { name: 'Jurang Lebar', gap: 620, budget: 130, wind: 0,
      rain: false, storm: false, quake: false, floodRate: 0,
      hint: 'Bentang lebih lebar — segitiga dan baja menahan beban.' },
    { name: 'Jurang Angin', gap: 700, budget: 140, wind: 0.09,
      rain: true, storm: false, quake: false, floodRate: 0,
      hint: 'Angin bertiup! Tambahkan tali penahan dari atas.' },
    { name: 'Jurang Banjir', gap: 760, budget: 150, wind: 0.04,
      rain: true, storm: false, quake: false, floodRate: 0.35,
      hint: 'Banjir naik saat kereta jalan — jangan sampai gerbong tenggelam!' },
    { name: 'Badai Besar', gap: 820, budget: 170, wind: 0.12,
      rain: true, storm: true, quake: true, floodRate: 0.25,
      hint: 'Badai penuh: angin, banjir, petir, dan gempa. Baja + TNT membantumu.' }
  ];

  function levelGeom(levelIdx, canvasW) {
    var lv = LEVELS[levelIdx];
    var gapLeft = Math.round((canvasW - lv.gap) / 2);
    var gapRight = gapLeft + lv.gap;
    return { level: lv, gapLeft: gapLeft, gapRight: gapRight, groundY: 560 };
  }

  // Cliff anchor points: fixed pinned points along both cliff edges where
  // the player (and the demos) can attach planks, steel and ropes.
  function cliffAnchors(world, geom) {
    var anchors = [];
    var ys = [480, 520, 560];
    for (var i = 0; i < ys.length; i++) {
      anchors.push(world.addPoint(new P.Point(geom.gapLeft, ys[i], true)));
      anchors.push(world.addPoint(new P.Point(geom.gapRight, ys[i], true)));
    }
    // high mast anchors above each cliff for rope stays
    anchors.push(world.addPoint(new P.Point(geom.gapLeft - 40, 300, true)));
    anchors.push(world.addPoint(new P.Point(geom.gapRight + 40, 300, true)));
    return anchors;
  }

  // Build a deck across the gap. style 'strong' builds a real truss:
  // a deck, a lower chord 42px below it, and slanted diagonals between
  // them, plus steel diagonals on wide gaps and ropes hanging the deck
  // from anchor masts above the cliff edges. 'weak' is a bare single
  // deck with long spans that sags and snaps under a train. 'half' is
  // an unfinished strong bridge (the build-mode demo).
  function buildBridge(world, geom, style) {
    var deckY = 560; // exactly ground level so the train rolls on with no step
    var span = style === 'weak' ? 140 : 84;
    var pts = [];
    var n = Math.max(2, Math.round((geom.gapRight - geom.gapLeft) / span) + 1);
    for (var i = 0; i < n; i++) {
      var x = geom.gapLeft + (geom.gapRight - geom.gapLeft) * (i / (n - 1));
      var pinned = (i === 0 || i === n - 1);
      pts.push(world.addPoint(new P.Point(x, deckY, pinned, 1)));
    }
    var beams = [];
    function beam(a, b, kind) {
      var bm = new P.Beam(a, b, kind);
      world.addBeam(bm);
      beams.push(bm);
      return bm;
    }
    for (var j = 0; j < pts.length - 1; j++) beam(pts[j], pts[j + 1], 'plank');
    var lower = [];
    if (style !== 'weak') {
      // lower chord + slanted diagonals: a proper truss (no two beams
      // share a line, so a wheel never meets coincident segments)
      var wide = (geom.gapRight - geom.gapLeft) >= 620;
      for (var k = 0; k < pts.length - 1; k++) {
        var lx = (pts[k].x + pts[k + 1].x) / 2;
        lower.push(world.addPoint(new P.Point(lx, deckY + 42, false, 1)));
      }
      for (var m = 0; m < lower.length; m++) {
        var kind = (wide && m % 3 === 0) ? 'steel' : 'plank';
        beam(pts[m], lower[m], kind);
        beam(pts[m + 1], lower[m], kind);
        if (m + 1 < lower.length) beam(lower[m], lower[m + 1], 'plank');
      }
      // rope stays from the masts to the deck — anchored high above the
      // train's path so no stay ever blocks a wheel
      var mastL = new P.Point(geom.gapLeft - 40, 300, true);
      var mastR = new P.Point(geom.gapRight + 40, 300, true);
      world.addPoint(mastL); world.addPoint(mastR);
      var mid = pts[Math.floor(pts.length / 2)];
      beam(mastL, mid, 'rope');
      beam(mastR, mid, 'rope');
      if (pts.length > 4) {
        beam(mastL, pts[1], 'rope');
        beam(mastR, pts[pts.length - 2], 'rope');
      }
    }
    if (style === 'half') {
      // unfinished: remove the right 45% of the truss outright so the
      // gap is visibly unbuilt (keep pinned cliff anchors)
      var cutX = geom.gapLeft + (geom.gapRight - geom.gapLeft) * 0.55;
      world.beams = world.beams.filter(function (b) {
        if (b.a.x > cutX && b.b.x > cutX) return false;
        if (b.a.x > cutX || b.b.x > cutX) { b.broken = true; return true; }
        return true;
      });
      var all = pts.concat(lower);
      for (var q = all.length - 1; q >= 0; q--) {
        var pt = all[q];
        if (!pt.pinned && pt.x > cutX) {
          var idx = world.points.indexOf(pt);
          if (idx >= 0) world.points.splice(idx, 1);
        }
      }
    }
    return { deck: pts, lower: lower, beams: beams };
  }

  // Wood cost of a beam: length in px / 10, rounded up; steel costs double.
  function beamCost(a, b, kind) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    var base = Math.max(2, Math.ceil(len / 10));
    return kind === 'steel' ? base * 2 : base;
  }
  function plankCost(a, b) { return beamCost(a, b, 'plank'); }

  window.JR.Levels = {
    LEVELS: LEVELS, levelGeom: levelGeom,
    cliffAnchors: cliffAnchors, buildBridge: buildBridge,
    beamCost: beamCost, plankCost: plankCost
  };
})();
