/*
 * remove_marks.js  --  the × at the end of each row on the Map page, drawn in a [jsui]
 * (Max 8, ES5). Design: v0.2.0 UI changes, section 2 (remove any note).
 *
 * Messages in:
 *   model <json>   { count, rest, waiting, min }: notes shown, the rest row (-1 = none),
 *                  the row waiting for Remove (-1 = none), the fewest notes the device keeps
 * Out:
 *   removeask <i>  a row's × was clicked (markov.js decides what it means)
 */

inlets = 1;
outlets = 1;

var ROW = 14;
var FONT = "Arial";

var COLORS = {
  bg: [0.184, 0.184, 0.184, 1],
  text: [0.824, 0.824, 0.824, 1],
  dim: [0.549, 0.549, 0.549, 1],
  faint: [0.38, 0.38, 0.38, 1]
};

/** How a row's × looks: "on" (can be clicked to remove), "waiting" (grey: click to keep), "off" (dimmed). */
function markState(v, r) {
  if (r === v.waiting) return "waiting";
  if (r === v.rest || v.count <= v.min) return "off";
  return "on";
}

function draw(g, v, w, h) {
  g.set_source_rgba(COLORS.bg[0], COLORS.bg[1], COLORS.bg[2], 1);
  g.rectangle(0, 0, w, h);
  g.fill();
  g.select_font_face(FONT);
  g.set_font_size(10);
  for (var r = 0; r < v.count; r++) {
    var st = markState(v, r);
    var c = st === "on" ? COLORS.text : st === "waiting" ? COLORS.dim : COLORS.faint;
    g.set_source_rgba(c[0], c[1], c[2], 1);
    g.move_to(2, r * ROW + ROW - 4);
    g.show_text("×");
  }
}

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

var view = { count: 0, rest: -1, waiting: -1, min: 2 };

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, view, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = { count: v.count || 0, rest: v.rest === undefined ? -1 : v.rest, waiting: v.waiting === undefined ? -1 : v.waiting, min: v.min || 2 };
  } catch (e) {
    post("remove_marks: bad model (" + e.message + ")\n");
    return;
  }
  mgraphics.redraw();
}

function onclick(x, y) {
  var r = Math.floor(y / ROW);
  if (r < 0 || r >= view.count || markState(view, r) === "off") return;
  outlet(0, "removeask", r);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { markState: markState, draw: draw, ROW: ROW };
}
