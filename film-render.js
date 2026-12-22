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

function filmText(c, text, center, width, height, size, family, color, progress = 1) {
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
  if (progress >= 1) {
    rows.forEach((row, i) =>
      c.fillText(
        row,
        0,
        center + (i - (rows.length - 1) / 2) * size * 1.13,
        width,
      ),
    );
    return;
  }
  const rtl = /^[^\p{L}]*[\u0590-\u08ff]/u.test(text);
  rows.forEach((row, rowIndex) => {
    const rowY = center + (rowIndex - (rows.length - 1) / 2) * size * 1.13;
    const rowProgress = clampMotion((progress - rowIndex * 0.14) / (1 - rowIndex * 0.14));
    const words = row.split(/(\s+)/);
    if (rtl) words.reverse();
    const rowWidth = c.measureText(row).width;
    const fit = Math.min(1, width / Math.max(1, rowWidth));
    c.save();
    c.translate(0, rowY);
    c.scale(fit, Math.max(fit, 0.8));
    let left = -rowWidth / 2;
    words.forEach((word, i) => {
      const w = c.measureText(word).width;
      if (word.trim()) {
        const order = words.length <= 1 ? 0 : i / (words.length - 1);
        const wt = clampMotion((rowProgress - 0.34 * (rtl ? 1 - order : order)) / 0.66);
        const smooth = 1 - (1 - wt) ** 3;
        c.save();
        c.globalAlpha *= smooth;
        if (wt < 1) {
          c.filter = `blur(${((1 - smooth) * size * 0.16).toFixed(2)}px)`;
        }
        c.fillText(word, left + w / 2, (1 - smooth) * size * 0.34);
        c.restore();
      }
      left += w;
    });
    c.restore();
  });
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
    const driftX = still ? 0 : Math.sin(t * 0.55) * diameter * 0.008;
    const driftY = still ? 0 : Math.cos(t * 0.72) * diameter * 0.012;
    const breath = still ? 0 : 0.5 + 0.5 * Math.sin(t * 0.9);
    c.translate(centerX + driftX, centerY + driftY);
    const radius = diameter * 0.52;
    const shift = still ? 0 : 0.09 * Math.sin(t * 0.46);
    if (squareEdge) {
      // Soft blurred halo around the square frame
      c.save();
      c.filter = `blur(${Math.round(diameter * 0.042)}px)`;
      c.strokeStyle = accent;
      c.globalAlpha = 0.22 + 0.07 * breath;
      c.lineWidth = diameter * 0.055;
      c.beginPath();
      c.roundRect(-radius * 0.94, -radius * 0.94, radius * 1.88, radius * 1.88, radius * 0.16);
      c.stroke();
      c.restore();
    }
    if (data.stars) {
      c.save();
      if (!squareEdge) c.rotate(shift);
      else c.rotate(shift * 0.22);
      c.strokeStyle = accent + "aa";
      c.lineWidth = 1.6;
      tracePortraitBorder(squareEdge ? radius * 0.95 : radius);
      c.setLineDash([2, 10]);
      c.strokeStyle = accent + "88";
      tracePortraitBorder((squareEdge ? radius * 0.95 : radius) + 16);
      for (const sign of [-1, 1]) {
        const x = sign * radius * (squareEdge ? 0.85 : Math.cos(0.72)),
          y = -sign * radius * (squareEdge ? 0.92 : Math.sin(0.72));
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
    const size =
      diameter *
      (still ? 1 : (0.97 + 0.03 * ease(t / ending)) * (1 + 0.015 * Math.sin(t * 0.78)));
    const sway = still ? 0 : 0.012 * Math.sin(t * 0.48);
    c.save();
    c.rotate(sway);
    if (squareEdge) {
      const clipHalf = size * 0.485;
      c.beginPath();
      c.roundRect(-clipHalf, -clipHalf, clipHalf * 2, clipHalf * 2, size * 0.085);
      c.clip();
    }
    if (mix < 1) {
      c.globalAlpha = 1 - mix;
      c.drawImage(portraits[index - 1], -size / 2, -size / 2, size, size);
    }
    c.globalAlpha = mix;
    c.drawImage(portraits[index], -size / 2, -size / 2, size, size);
    if (squareEdge) {
      c.save();
      c.filter = `blur(${Math.round(size * 0.032)}px)`;
      c.strokeStyle = data.paper;
      c.globalAlpha = 0.55;
      c.lineWidth = size * 0.07;
      const half = size * 0.49;
      c.beginPath();
      c.roundRect(-half, -half, half * 2, half * 2, size * 0.09);
      c.stroke();
      c.restore();
    }
    c.restore();
    c.restore();

    const opening = t < intro,
      endingNow = t >= ending;
    const cue = data.cues.findLast(([at]) => at <= t);
    const start = opening
      ? 0
      : endingNow
        ? ending
        : Math.max(intro, cue?.[0] || 0);
    const lyricReveal =
      still || (!cue && !opening && !endingNow)
        ? 1
        : clampMotion((t - start) / 0.78);
    const fade = still ? 1 : ease(lyricReveal / 0.65);
    c.save();
    c.translate(titleX, titleY + 10 * (1 - fade));
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.globalAlpha = Math.max(0.01, fade);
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
        lyricReveal,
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
          clampMotion((lyricReveal - 0.22) / 0.78),
        );
    } else if (opening || !cue) {
      const openReveal = still ? 1 : clampMotion(t / 0.85);
      filmText(
        c,
        dedication,
        data.note ? -110 : 0,
        room,
        data.note ? 80 : 200,
        76,
        "Cormorant, serif",
        accent,
        openReveal,
      );
      filmText(
        c,
        data.note,
        36,
        room,
        195,
        46,
        "Caveat, cursive",
        ink,
        still ? 1 : clampMotion((t - 0.18) / 0.9),
      );
    } else {
      filmText(c, cue[1], 0, room, 260, 72, data.font, accent, lyricReveal);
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
