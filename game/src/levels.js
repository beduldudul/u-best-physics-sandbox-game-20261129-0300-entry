// Jembatan Runtuh — src/levels.js
// Level definitions and the bridge pre-builders the demo scenes use.
// A bridge is a row of deck points across the canyon with planks between
// neighbours, diagonal braces for strength, and ropes hanging the deck
// from anchor points above the cliff edges.
(function () {
  'use strict';
  var P = window.JR.Physics;

  var LEVELS = [
    { name: 'Jurang Kecil', gap: 420, budget: 100, wind: 0,
      hint: 'Bangun jembatan kayu, lalu uji dengan gerobak.' },
    { name: 'Jurang Lebar', gap: 620, budget: 120, wind: 0,
      hint: 'Bentang lebih lebar — segitiga menahan beban lebih baik.' },
    { name: 'Jurang Badai', gap: 800, budget: 140, wind: 0.06,
      hint: 'Angin bertiup! Tambahkan tali penahan dari atas.' }
  ];

  function levelGeom(levelIdx, canvasW) {
    var lv = LEVELS[levelIdx];
    var gapLeft = Math.round((canvasW - lv.gap) / 2);
    var gapRight = gapLeft + lv.gap;
    return { level: lv, gapLeft: gapLeft, gapRight: gapRight, groundY: 560 };
  }

  // Cliff anchor points: fixed pinned points along both cliff edges where
  // the player (and the demos) can attach planks and ropes.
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

  // Build a deck across the gap. style 'strong' triangulates every bay
  // and hangs ropes from the masts; 'weak' is a bare single deck with
  // long spans that sags and snaps under a cart; 'half' is an unfinished
  // strong deck (the build-mode demo).
  function buildBridge(world, geom, style) {
    var deckY = 560; // exactly ground level so the cart rolls on with no step
    var span = style === 'weak' ? 140 : 84;
    var pts = [];
    var n = Math.max(2, Math.round((geom.gapRight - geom.gapLeft) / span) + 1);
    for (var i = 0; i < n; i++) {
      var x = geom.gapLeft + (geom.gapRight - geom.gapLeft) * (i / (n - 1));
      var pinned = (i === 0 || i === n - 1);
      pts.push(world.addPoint(new P.Point(x, deckY, pinned, 1)));
    }
    var beams = [];
    function plank(a, b) {
      var beam = new P.Beam(a, b, 'plank');
      world.addBeam(beam);
      beams.push(beam);
      return beam;
    }
    function rope(a, b) {
      var beam = new P.Beam(a, b, 'rope');
      world.addBeam(beam);
      beams.push(beam);
      return beam;
    }
    for (var j = 0; j < pts.length - 1; j++) plank(pts[j], pts[j + 1]);
    if (style !== 'weak') {
      // triangulation: diagonal braces in every bay
      for (var k = 0; k < pts.length - 1; k++) {
        if (k % 2 === 0 && k + 2 < pts.length) plank(pts[k], pts[k + 2]);
        else if (k + 2 < pts.length) plank(pts[k + 1], pts[k + 2]);
      }
      // rope stays from the masts to mid-deck
      var mastL = new P.Point(geom.gapLeft - 40, 300, true);
      var mastR = new P.Point(geom.gapRight + 40, 300, true);
      world.addPoint(mastL); world.addPoint(mastR);
      var mid = pts[Math.floor(pts.length / 2)];
      rope(mastL, mid);
      rope(mastR, mid);
      if (pts.length > 4) {
        rope(mastL, pts[1]);
        rope(mastR, pts[pts.length - 2]);
      }
    }
    if (style === 'half') {
      // keep only the left half standing: the right half is "not yet built"
      var cut = Math.floor(beams.length * 0.55);
      for (var m = cut; m < beams.length; m++) beams[m].broken = true;
      // drop the orphaned right-half deck points so nothing dangles
      var keepTo = Math.floor(pts.length * 0.55);
      for (var q = pts.length - 1; q >= keepTo; q--) {
        var idx = world.points.indexOf(pts[q]);
        if (idx >= 0) world.points.splice(idx, 1);
      }
    }
    return { deck: pts, beams: beams };
  }

  // Wood cost of a plank: length in px / 10, rounded up.
  function plankCost(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    return Math.max(2, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 10));
  }

  window.JR.Levels = {
    LEVELS: LEVELS, levelGeom: levelGeom,
    cliffAnchors: cliffAnchors, buildBridge: buildBridge,
    plankCost: plankCost
  };
})();
