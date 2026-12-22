// Share only quantized character tones. Every viewer renders the same artwork
// from the same small grids, without needing the source files.
const filmFormats = {
  story: [720, 1280],
  square: [960, 960],
  wide: [1280, 720],
};
const filmColumns = 96,
  filmRows = 72;
function filmPortraitSamples(image, frame) {
  return sampleTones(image, frame, filmColumns, filmRows, false);
}

function filmPortrait(tones, edge, softness) {
  return packTones(Uint8Array.from(tones, (level, index) => {
    const fade = toneEdgeFade(index % filmColumns, Math.floor(index / filmColumns),
      filmColumns, filmRows, edge === "square", softness);
    return Math.round(Math.min(1, level * fade) * 15);
  }));
}
function portraitLayer(packed, light) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = 960;
  paintTones(
    layer,
    unpackTones(packed, filmColumns * filmRows),
    filmColumns,
    filmRows,
    light,
    15,
  );
  return layer;
}

function filmText(c, text, center, width, height, size, family, color) {
  if (!text) return;
  let rows;
  // Keep the message readable at every aspect ratio, including unbroken text.
  do {
    c.font = size + "px " + family;
    rows = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (c.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) rows.push(line);
      line = "";
      const parts = graphemes
        ? Array.from(graphemes.segment(word), (g) => g.segment)
        : Array.from(word);
      for (const part of parts) {
        if (line && c.measureText(line + part).width > width) {
          rows.push(line);
          line = "";
        }
        line += part;
      }
    }
    if (line) rows.push(line);
    if (rows.length * size * 1.13 <= height || size <= 12) break;
    size -= 2;
  } while (true);
  c.fillStyle = color;
  rows.forEach((row, i) =>
    c.fillText(
      row,
      0,
      center + (i - (rows.length - 1) / 2) * size * 1.13,
      width,
    ),
  );
}

function filmTiming(data) {
  const intro = data.note
    ? Math.min(data.duration * 0.32, 4 + data.note.length / 18)
    : 3;
  const ending =
    data.duration -
    Math.min(data.duration * 0.32, 5 + data.question.length / 25);
  return { intro, ending };
}

function createFilmPainter(canvas, data, portraits) {
  const [w, h] = filmFormats[data.ratio];
  const skyLayer = document.createElement("canvas");
  canvas.width = skyLayer.width = w;
  canvas.height = skyLayer.height = h;
  sky(skyLayer.getContext("2d"), data.sky, data.paper, false, data.stars);
  const c = canvas.getContext("2d");
  const wide = w > h,
    square = w === h;
  const centerX = w * (wide ? 0.27 : 0.5),
    centerY = h * (wide ? 0.5 : square ? 0.34 : 0.37);
  const diameter = wide ? 490 : square ? 466 : 554;
  const titleX = wide ? w * 0.744 : w * 0.5,
    titleY = h * (wide ? 0.5 : square ? 0.796 : 0.767);
  const room = wide ? 568 : w * 0.88;
  const { intro, ending } = filmTiming(data);
  const slideDuration = ending / portraits.length;
  const { ink, accent } = data;
  const ease = (t) => (1 - Math.cos(Math.PI * clampMotion(t))) / 2;
  const squareEdge = data.edge === "square";
  function tracePortraitBorder(radius) {
    c.beginPath();
    if (squareEdge) c.roundRect(-radius, -radius, radius * 2, radius * 2, radius * 0.15);
    else c.arc(0, 0, radius, 0, Math.PI * 2);
    c.stroke();
  }
  return function paint(seconds) {
    const still = reducedMotion.matches;
    const t = Math.min(data.duration, Math.max(0, seconds));
    c.drawImage(skyLayer, 0, 0);
    if (data.sky === "dusk")
      glow(c, centerX, centerY, diameter * 0.65, "#0a0716a0");
    c.save();
    c.translate(centerX, centerY);
    const radius = diameter * 0.52;
    const shift = still ? 0 : 0.09 * Math.sin(t * 0.46);
    if (data.stars) {
      c.save();
      c.rotate(shift);
      c.strokeStyle = accent + "aa";
      c.lineWidth = 1.6;
      tracePortraitBorder(radius);
      c.setLineDash([2, 10]);
      c.strokeStyle = accent + "88";
      tracePortraitBorder(radius + 16);
      for (const sign of [-1, 1]) {
        const x = sign * radius * (squareEdge ? 0.85 : Math.cos(0.72)),
          y = -sign * radius * (squareEdge ? 0.94 : Math.sin(0.72));
        glow(c, x, y, 50, accent + "66");
        star(c, x, y, 24, accent);
        star(c, x + 24, y - 14, 8, ink);
      }
      c.restore();
    }
    const pos = t / slideDuration;
    const index = Math.min(portraits.length - 1, Math.floor(pos));
    const mix =
      index && !still ? ease(((pos - index) * slideDuration) / 0.55) : 1;
    const size = diameter * (still ? 1 : 0.97 + 0.03 * ease(t / ending));
    if (mix < 1) {
      c.globalAlpha = 1 - mix;
      c.drawImage(portraits[index - 1], -size / 2, -size / 2, size, size);
    }
    c.globalAlpha = mix;
    c.drawImage(portraits[index], -size / 2, -size / 2, size, size);
    c.restore();

    const opening = t < intro,
      endingNow = t >= ending;
    const cue = data.cues.findLast(([at]) => at <= t);
    const start = opening
      ? 0
      : endingNow
        ? ending
        : Math.max(intro, cue?.[0] || 0);
    const fade =
      still || start === 0 || (!cue && !endingNow)
        ? 1
        : ease((t - start) / 0.45);
    c.save();
    c.translate(titleX, titleY + 12 * (1 - fade));
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.globalAlpha = fade;
    const dedication = data.to ? "For " + data.to : "For you";
    if (endingNow) {
      filmText(
        c,
        data.question,
        data.from ? -32 : 0,
        room,
        210,
        82,
        "Cormorant, serif",
        accent,
      );
      if (data.from)
        filmText(
          c,
          "— " + data.from,
          112,
          room,
          65,
          46,
          "Caveat, cursive",
          ink,
        );
    } else if (opening || !cue) {
      filmText(
        c,
        dedication,
        data.note ? -110 : 0,
        room,
        data.note ? 80 : 200,
        76,
        "Cormorant, serif",
        accent,
      );
      filmText(c, data.note, 36, room, 195, 46, "Caveat, cursive", ink);
    } else {
      filmText(c, cue[1], 0, room, 260, 72, data.font, accent);
    }
    c.restore();
    if (data.stars) loveMark(c, titleX, titleY - 176, accent);
    return endingNow
      ? data.question
      : opening || !cue
        ? [dedication, data.note].join(" ")
        : cue[1];
  };
}
