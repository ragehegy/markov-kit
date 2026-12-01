/*
 * drum_chips.js  --  the Drums page's colour chips, drawn in a [jsui] (Max 8, ES5).
 * One 8x8 chip per drum row (rows are 14 px apart), in the drum's colour (Rest is grey).
 *
 * Messages in:
 *   model <json>   { colors: [[r, g, b], ...] } in drum order, from markov.js.
 */

inlets = 1;
outlets = 0;

var ROW = 14; // must match DRUM_ROW in ui-layout.mjs (a test checks)
var CHIP = 8;
var TOP = 3;
var BG = [0.184, 0.184, 0.184, 1]; // device background (#2f2f2f)

var chips = { colors: [] };

function draw(g, v, w, h) {
  g.set_source_rgba(BG[0], BG[1], BG[2], BG[3]);
  g.rectangle(0, 0, w, h);
  g.fill();
  for (var i = 0; i < v.colors.length; i++) {
    var c = v.colors[i];
    g.set_source_rgba(c[0], c[1], c[2], 1);
    g.rectangle(Math.floor((w - CHIP) / 2), TOP + i * ROW, CHIP, CHIP);
    g.fill();
  }
}

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, chips, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    chips = { colors: v.colors || [] };
  } catch (e) {
    post("drum_chips: bad model (" + e.message + ")\n");
    return;
  }
  mgraphics.redraw();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { draw: draw, ROW: ROW };
}
