const $ = (id) => document.getElementById(id);
const art = $("art");
const portrait = document.createElement("canvas");
portrait.width = portrait.height = 1500;
const portraitLive = document.createElement("canvas");
portraitLive.width = portraitLive.height = 720;
let portraitBounds = { left: 0, right: 1, top: 0, bottom: 1 };
let ascii = "",
  photo = new Image();
let lines = [],
  current = 0;
const uiAccent = getComputedStyle(document.documentElement)
  .getPropertyValue("--accent")
  .trim();

function toneEdgeFade(x, y, cols, rows, square, feather, bounds) {
  const u = (x + 0.5) / cols;
  const v = (y + 0.5) / rows;
  const b = bounds || { left: 0, right: 1, top: 0, bottom: 1 };
  const bw = Math.max(0.01, b.right - b.left);
  const bh = Math.max(0.01, b.bottom - b.top);
  const cx = (b.left + b.right) * 0.5;
  const cy = (b.top + b.bottom) * 0.5;
  if (square) {
    // Normalize against the actual visible photo bounds so wide/tall letterboxed
    // photos blur just as softly along their top/bottom or left/right edges.
    const nx = Math.abs(u - cx) / bw;
    const ny = Math.abs(v - cy) / bh;
    const corner = 0.09;
    const limit = 0.5 - corner;
    const qx = Math.max(0, nx - limit),
      qy = Math.max(0, ny - limit);
    const radius = limit + Math.hypot(qx, qy);
    const width = Math.max(feather * 1.6, 0.16);
    const t = Math.max(0, Math.min(1, (0.5 - radius) / width));
    return t * t * (3 - 2 * t);
  }
  const radius = Math.hypot(u - 0.5, v - 0.5);
  let fade = feather
    ? Math.max(0, Math.min(1, (0.5 - radius) / feather))
    : Number(radius <= 0.5);
  fade = fade * fade * (3 - 2 * fade);
  // Also softly feather letterboxed/pillarboxed photo boundaries in round mode.
  if (bw < 0.999 || bh < 0.999) {
    const edgeW = Math.max(feather * 1.4, 0.14);
    const dx = Math.min(u - b.left, b.right - u) / (bw * edgeW);
    const dy = Math.min(v - b.top, b.bottom - v) / (bh * edgeW);
    const edge = Math.max(0, Math.min(1, Math.min(dx, dy)));
    fade *= edge * edge * (3 - 2 * edge);
  }
  return fade;
}

function sampleTones(image, frame, cols, rows, applyEdges = true) {
  const grid = document.createElement("canvas");
  grid.width = cols;
  grid.height = rows;
  const sample = grid.getContext("2d");

  sample.imageSmoothingQuality = "high";
  sample.drawImage(
    image,
    frame.x,
    frame.y,
    frame.side,
    frame.side,
    0,
    0,
    cols,
    rows,
  );
  const pixels = sample.getImageData(0, 0, cols, rows).data;
  const tones = new Float32Array(cols * rows);
  const contrast = $("contrast").value / 100;
  const gain = $("light").value / 100;
  const feather = $("softness").value / 100;
  const square = $("shape").value === "square";
  const bounds = {
    left: Math.max(0, -frame.x / frame.side),
    right: Math.min(1, (image.naturalWidth - frame.x) / frame.side),
    top: Math.max(0, -frame.y / frame.side),
    bottom: Math.min(1, (image.naturalHeight - frame.y) / frame.side),
  };
  tones.bounds = bounds;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = 4 * (y * cols + x);
      const gray =
        (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) /
        255;
      const alpha = pixels[i + 3] / 255;
      const level = Math.pow(Math.max(0, (gray - 0.5) * contrast + 0.5), 0.79) * alpha * gain;
      tones[y * cols + x] = applyEdges
        ? Math.min(1, level * toneEdgeFade(x, y, cols, rows, square, feather, bounds))
        : level;
    }
  }
  return tones;
}

function paintTones(canvas, tones, cols, rows, invert, levels = 1) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.width);
  const dx = canvas.width / cols,
    dy = canvas.width / rows;
  ctx.font = "bold " + dx * 1.52 + "px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const ramp = " .,:;-+i!ltfxzXYUQ08MW#%@";
  let text = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const level = tones[y * cols + x] / levels;
      const char = ramp[Math.floor(level * (ramp.length - 1))];
      text += char;
      if (char === " ") continue;
      const lightness = Math.round(58 + 197 * Math.pow(level, 0.69));
      const tone = invert ? 255 - lightness : lightness;
      ctx.fillStyle = "rgb(" + [tone, tone, tone] + ")";
      ctx.fillText(char, (x + 0.5) * dx, (y + 0.5) * dy);
    }
    text += "\n";
  }
  return text;
}

function rasterize() {
  if (!photo.naturalWidth) return;
  const frame = cropFrame();
  paintCrop(frame);
  const cols = +$("detail").value,
    rows = Math.round(cols * 0.74);
  const sampled = sampleTones(photo, frame, cols, rows);
  portraitBounds = sampled.bounds || { left: 0, right: 1, top: 0, bottom: 1 };
  ascii = paintTones(
    portrait,
    sampled,
    cols,
    rows,
    document.body.classList.contains("lightPaper"),
  );
  const liveCtx = portraitLive.getContext("2d");
  liveCtx.clearRect(0, 0, portraitLive.width, portraitLive.height);
  liveCtx.imageSmoothingQuality = "high";
  liveCtx.drawImage(portrait, 0, 0, portraitLive.width, portraitLive.height);
  draw();
}

function star(c, x, y, s, color) {
  c.save();
  c.translate(x, y);
  c.scale(s * 0.72, s);
  c.fillStyle = color;
  c.fill(
    new Path2D(
      "M0 -1 Q.06 -.06 1 0 Q.06 .06 0 1 Q-.06 .06 -1 0 Q-.06 -.06 0 -1",
    ),
  );
  c.restore();
}
function loveMark(c, x, y, color) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = 1.9;
  c.lineCap = "round";
  c.stroke(
    new Path2D(
      "M0 10 C-4 4 -16 -1 -12 -8 C-9 -13 -2 -9 0 -4 C5 -14 14 -12 13 -5 Q12 1 0 10",
    ),
  );
  for (const side of [-1, 1]) {
    const grad = c.createLinearGradient(23 * side, 0, 140 * side, 0);
    grad.addColorStop(0, color + "aa");
    grad.addColorStop(1, color + "00");
    c.fillStyle = grad;
    c.fillRect(23 * side, 0, 117 * side, 1.5);
  }
  c.restore();
}
function verse(c, text, x, y, width, angle, active, opacity, rowHeight = 100) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = active ? $("highlight").value : $("ink").value;
  c.globalAlpha = opacity;
  let size = Math.min(
    ((active ? 38 : 30) * $("typeSize").value) / 100,
    rowHeight * 0.78,
  );
  c.font = size + "px " + $("font").value;
  const length = c.measureText(text).width;
  let parts = [text];
  if (length > width * 1.35) {
    const middle = Math.floor(text.length / 2);
    const spaces = [...text.matchAll(/\s/g)].map((m) => m.index);
    const cut = spaces.reduce(
      (a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a),
      spaces[0] ?? middle,
    );
    parts = [text.slice(0, cut), text.slice(cut).trim()];
    size = Math.min(
      size,
      (active ? 24 : 21) * Math.min(1, $("spacing").value / 100),
      rowHeight * 0.4,
    );
  } else size = Math.min(size, (size * width) / length);
  c.font = size + "px " + $("font").value;
  const progress = active ? previewProgress(c) : 1;
  parts.forEach((part, i) => {
    const y = (i - (parts.length - 1) / 2) * size;
    if (progress < 1) movingRow(c, part, 0, y, size, width, progress);
    else c.fillText(part, 0, y, width);
  });
  c.globalAlpha *= progress;
  if (active && text && $("underline").checked) {
    const half = Math.min(width, c.measureText(parts[0]).width) * 0.38;
    const bottom = size * (parts.length > 1 ? 1.12 : 0.68);
    c.strokeStyle = $("highlight").value;
    c.lineWidth = 1.55;
    c.beginPath();
    c.moveTo(-half, bottom + 3);
    c.quadraticCurveTo(0, bottom - 6, half, bottom);
    c.stroke();
  }
  c.restore();
}

// Sample in arc length so letters keep their spacing around the tight ends.
const ellipseCache = new Map();
function ellipsePath(rx, ry, front) {
  const key = `${rx}|${ry.toFixed(2)}|${front ? 1 : 0}`;
  const cached = ellipseCache.get(key);
  if (cached) return cached;
  const points = [];
  let distance = 0;
  for (let i = 0; i <= 480; i++) {
    const angle = (Math.PI * i) / 480;
    const x = -rx * Math.cos(angle),
      y = (front ? 1 : -1) * ry * Math.sin(angle);
    if (i) distance += Math.hypot(x - points[i - 1].x, y - points[i - 1].y);
    points.push({
      x,
      y,
      distance,
      angle: Math.atan2(
        (front ? 1 : -1) * ry * Math.cos(angle),
        rx * Math.sin(angle),
      ),
    });
  }
  function at(s) {
    let low = 0,
      high = points.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (points[mid].distance < s) low = mid;
      else high = mid;
    }
    const a = points[low],
      b = points[high];
    const t = (s - a.distance) / (b.distance - a.distance);
    return {
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y),
      angle: a.angle + t * (b.angle - a.angle),
    };
  }
  const result = { length: distance, at };
  if (ellipseCache.size > 24) ellipseCache.clear();
  ellipseCache.set(key, result);
  return result;
}

const graphemes =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
function arcText(c, path, text, center, room, size, active) {
  const color = active ? $("highlight").value : $("ink").value;
  c.save();
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const font = $("font").value;
  c.font = size + "px " + font;
  // Keep joined letters together while turning each word along the path.
  const joined = /[\u0590-\u0fff\u1780-\u17ff]/u.test(text);
  const glyphs = joined
    ? text.match(/\S+|\s+/gu)
    : graphemes
      ? Array.from(graphemes.segment(text), (g) => g.segment)
      : Array.from(text);
  if (/^[^\p{L}]*[\u0590-\u08ff]/u.test(text)) {
    glyphs.reverse();
    c.direction = "rtl";
  }
  const widths = glyphs.map((g) => c.measureText(g).width);
  const tracking = active ? 0.005 : 0.045;
  const gap = size * tracking;
  const length = widths.reduce((sum, w) => sum + w + gap, 0) - gap;
  const fit = Math.min(1, room / Math.max(length, 1));
  const span = length * fit;
  let s = center - span / 2;
  const progress = active ? previewProgress(c) : 1;
  if (progress >= 1) {
    c.shadowColor = $("paper").value;
    c.shadowBlur = 5 * Math.abs(c.getTransform().a);
  }
  const effect = $("motion").value;
  glyphs.forEach((glyph, i) => {
    const step = widths[i] * fit;
    const p = path.at(s + step / 2);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    c.scale(fit, Math.max(fit, 0.72));
    if (progress < 1)
      animatedGlyph(
        c,
        glyph,
        c.direction === "rtl" ? glyphs.length - 1 - i : i,
        glyphs.length,
        widths[i],
        size,
        progress,
        joined && effect === "decrypt" ? "split" : effect,
      );
    else c.fillText(glyph, 0, 0);
    c.restore();
    s += step + gap * fit;
  });
  c.restore();
  return span;
}
const orbitBackCache = document.createElement("canvas");
const orbitFrontCache = document.createElement("canvas");
let orbitBackKey = "",
  orbitFrontKey = "",
  orbitDimmerKey = "",
  orbitDimmerPath = null;

function orbit(c, compact, tall, background) {
  const ink = $("ink").value,
    accent = $("highlight").value,
    paper = $("paper").value,
    font = $("font").value;
  const spacing = $("spacing").value / 100;
  const factor = $("typeSize").value / 100;
  const rx = compact ? 334 : 531;
  const ry = (compact ? (tall ? 375 : 299) : 211) * (0.54 + 0.46 * spacing);
  const size = ((compact ? 546 : 576) * $("portraitSize").value) / 100;
  const tilt = $("tilt").value === "curve" ? (compact ? -0.09 : -0.16) : 0;
  const front = ellipsePath(rx, ry, true),
    back = ellipsePath(rx, ry, false);
  const n = lines.length;
  const lyric = (i) => lines[(current + i + n) % n].text;
  const center = front.length / 2;
  const rim = compact ? 39 : 42;
  const underline = $("underline").checked;
  const showStars = $("stars").checked;
  const live = c.canvas === art && !background && !exporting();
  const progress = live ? previewProgress(c) : 1;
  // Give longer verses the full foreground arc instead of squeezing in five lines.
  c.save();
  c.font = "30px " + font;
  const sparse =
    compact ||
    n < 4 ||
    c.measureText(lyric(0)).width > front.length * 0.42 ||
    [-1, 1].some((i) => c.measureText(lyric(i)).width > front.length * 0.33);
  c.restore();
  function rule(ctx, path, start, end, offset, color, alpha, weight) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = weight;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const p = path.at(start + ((end - start) * i) / 120);
      ctx.lineTo(
        p.x - offset * Math.sin(p.angle),
        p.y + offset * Math.cos(p.angle),
      );
    }
    ctx.stroke();
    ctx.restore();
  }
  function paintBack(ctx) {
    ctx.save();
    ctx.rotate(tilt);
    if (n) {
      const backRoom = back.length * (compact ? 0.419 : 0.227);
      const start = back.length * (compact ? 0.265 : 0.147);
      const secondary = (compact ? 36 : 30) * factor;
      ctx.globalAlpha = 0.74;
      if (n >= (sparse ? 3 : 4))
        arcText(
          ctx,
          back,
          lyric(sparse ? -1 : -2),
          start,
          backRoom,
          secondary,
          false,
        );
      if (n >= (sparse ? 2 : 5))
        arcText(
          ctx,
          back,
          lyric(sparse ? 1 : 2),
          back.length - start,
          backRoom,
          secondary,
          false,
        );
      ctx.globalAlpha = 1;
      if (compact) rule(ctx, back, 0, back.length, -rim, ink, 0.32, 1);
      else {
        // Leave the far edge behind the head, out of the ASCII highlights.
        rule(ctx, back, 0, back.length * 0.31, -rim, ink, 0.32, 1);
        rule(ctx, back, back.length * 0.69, back.length, -rim, ink, 0.32, 1);
      }
    }
    ctx.restore();
  }
  function paintFront(ctx) {
    if (!n) return;
    ctx.save();
    ctx.rotate(tilt);
    const activeWidth = front.length * (sparse ? 0.78 : 0.49);
    const activeSize = Math.min(70, (compact ? 58 : 60) * factor);
    const span = arcText(
      ctx,
      front,
      lyric(0),
      center,
      activeWidth,
      activeSize,
      true,
    );
    const sideSpace = center - span / 2;
    ctx.globalAlpha = 0.86;
    if (!sparse && n >= 3)
      arcText(
        ctx,
        front,
        lyric(-1),
        sideSpace * 0.48,
        sideSpace * 0.78,
        30 * factor,
        false,
      );
    if (!sparse && n >= 2)
      arcText(
        ctx,
        front,
        lyric(1),
        front.length - sideSpace * 0.48,
        sideSpace * 0.78,
        30 * factor,
        false,
      );
    ctx.globalAlpha = 1;
    const inset = underline ? span * 0.5 : 0;
    rule(ctx, front, 0, center - inset, rim, ink, 0.32, 1);
    rule(ctx, front, center + inset, front.length, rim, ink, 0.32, 1);
    if (underline)
      rule(ctx, front, center - inset, center + inset, rim, accent, 0.95, 1.8);
    if (showStars) {
      for (const s of [sideSpace - 24, front.length - sideSpace + 24]) {
        const p = front.at(s);
        star(ctx, p.x, p.y, 12, accent);
      }
      for (const sign of [-1, 1]) star(ctx, sign * (rx + rim), 0, 11, ink);
    }
    ctx.restore();
  }

  const cw = (compact ? 780 : 1200) + 120;
  const ch = (compact ? (tall ? 950 : 800) : 660) + 120;
  const cacheScale = live ? Math.min(1.6, Math.max(0.5, Math.abs(c.getTransform().a))) : 1;
  const baseKey = [
    compact,
    tall,
    current,
    n,
    n ? lyric(0) : "",
    n > 1 ? lyric(1) : "",
    n > 2 ? lyric(-1) : "",
    ink,
    accent,
    paper,
    font,
    spacing,
    factor,
    tilt,
    underline,
    showStars,
    cacheScale.toFixed(2),
  ].join("|");

  if (live) {
    if (orbitBackKey !== baseKey) {
      orbitBackKey = baseKey;
      orbitBackCache.width = Math.round(cw * cacheScale);
      orbitBackCache.height = Math.round(ch * cacheScale);
      const bctx = orbitBackCache.getContext("2d");
      bctx.clearRect(0, 0, orbitBackCache.width, orbitBackCache.height);
      bctx.save();
      bctx.translate(orbitBackCache.width / 2, orbitBackCache.height / 2);
      bctx.scale(cacheScale, cacheScale);
      paintBack(bctx);
      bctx.restore();
    }
    c.drawImage(orbitBackCache, -cw / 2, -ch / 2, cw, ch);
  } else {
    paintBack(c);
  }

  c.imageSmoothingQuality = live ? "medium" : "high";
  paintPortrait(c, -size / 2, -size / 2 - (compact ? 0 : 27), size);

  if (n && !compact) {
    const dimmerKey = `${rx}|${ry.toFixed(2)}`;
    if (orbitDimmerKey !== dimmerKey) {
      orbitDimmerKey = dimmerKey;
      orbitDimmerPath = new Path2D();
      for (let i = 0; i <= 80; i++) {
        const p = front.at(center - 315 + (630 * i) / 80);
        if (i === 0) orbitDimmerPath.moveTo(p.x, p.y);
        else orbitDimmerPath.lineTo(p.x, p.y);
      }
    }
    // Dim only the part of the portrait directly under the foreground lettering.
    c.save();
    c.rotate(tilt);
    c.globalCompositeOperation = background ? "source-over" : "destination-out";
    c.strokeStyle = paper;
    c.globalAlpha = 0.38;
    for (const width of [94, 72, 52]) {
      c.lineWidth = width;
      c.stroke(orbitDimmerPath);
    }
    c.restore();
  }

  if (live && progress >= 1) {
    if (orbitFrontKey !== baseKey) {
      orbitFrontKey = baseKey;
      orbitFrontCache.width = Math.round(cw * cacheScale);
      orbitFrontCache.height = Math.round(ch * cacheScale);
      const fctx = orbitFrontCache.getContext("2d");
      fctx.clearRect(0, 0, orbitFrontCache.width, orbitFrontCache.height);
      fctx.save();
      fctx.translate(orbitFrontCache.width / 2, orbitFrontCache.height / 2);
      fctx.scale(cacheScale, cacheScale);
      paintFront(fctx);
      fctx.restore();
    }
    c.drawImage(orbitFrontCache, -cw / 2, -ch / 2, cw, ch);
  } else {
    paintFront(c);
  }
}

// Keep a whole lyric in the foreground. The quieter lines move above and
// below the portrait when there isn't space in the side margins.
function moonrise(c, compact, tall) {
  const ink = $("ink").value,
    accent = $("highlight").value;
  const spacing = Number($("spacing").value) / 100;
  const scale = Number($("typeSize").value) / 100;
  const family = $("font").value;
  const size =
    ((compact ? (tall ? 570 : 430) : 502) * $("portraitSize").value) / 100;
  const centerY = !lines.length ? 0 : compact ? (tall ? -82 : -60) : -69;
  const progress = previewProgress(c);
  const radius = size * 0.514;
  c.save();
  c.translate(0, centerY);
  if ($("stars").checked) {
    const square = $("shape").value === "square";
    const rimRadius = radius * (square ? 0.96 : 1);
    // A thin lit edge with a gap where the title sits.
    if (selectedSky() === "dusk" && !square) {
      glow(c, 0, 0, radius * 1.34, "#0a0716a0");
      c.save();
      c.lineWidth = 1;
      for (const side of [-1, 1]) {
        c.rotate(-0.24 * side);
        c.strokeStyle = accent + "62";
        c.beginPath();
        c.ellipse(
          0,
          0,
          radius + 39,
          radius - 5,
          side * 0.6,
          Math.PI * (side < 0 ? 0.95 : 1.48),
          Math.PI * (side < 0 ? 1.56 : 2.09),
        );
        c.stroke();
        c.rotate(0.24 * side);
      }
      c.restore();
    } else if (selectedSky() === "dusk") {
      glow(c, 0, 0, radius * 1.34, "#0a0716a0");
    }
    const rim = c.createLinearGradient(0, -rimRadius, 0, rimRadius);
    rim.addColorStop(0, accent + "bb");
    rim.addColorStop(0.65, accent + "50");
    rim.addColorStop(1, accent + "00");
    c.strokeStyle = rim;
    c.lineWidth = 1.6;
    c.beginPath();
    if (square)
      c.roundRect(-rimRadius, -rimRadius, rimRadius * 2, rimRadius * 2, rimRadius * 0.16);
    else c.arc(0, 0, rimRadius, 0.64 * Math.PI, 2.36 * Math.PI);
    c.stroke();
    c.lineWidth = 1;
    c.setLineDash([1.8, 8]);
    c.beginPath();
    const outer = rimRadius + 13;
    if (square)
      c.roundRect(-outer, -outer, outer * 2, outer * 2, outer * 0.17);
    else c.arc(0, 0, outer, Math.PI * 0.86, Math.PI * 2.14);
    c.stroke();
    c.setLineDash([]);
    const angle = $("tilt").value === "curve" ? -0.69 : 0;
    for (const side of [-1, 1]) {
      const x = side * rimRadius * (square ? 0.96 : Math.cos(angle)),
        y = side * rimRadius * (square ? -0.78 : Math.sin(angle));
      glow(c, x, y, 42, accent + "42");
      star(c, x, y, side === 1 ? 23 : 13, accent);
      star(c, x + side * 23, y - 16, 6, ink);
    }
  }
  c.imageSmoothingQuality = "high";
  paintPortrait(c, -size / 2, -size / 2, size);
  c.restore();
  if (!lines.length) return;
  c.save();
  c.textAlign = "center";
  c.textBaseline = "middle";
  const lyric = (offset) =>
    lines[(current + offset + lines.length) % lines.length].text;
  const display = /Cormorant|Caveat/.test(family);
  const text = lyric(0);
  const room = compact ? 694 : 1060;
  const desired =
    (display ? 1 : 0.8) * (compact ? (tall ? 68 : 58) : 78) * scale;
  c.font = desired + "px " + family;
  const rows =
    c.measureText(text).width > room * 1.26
      ? dividePhrase(text, true).filter(Boolean)
      : [text];
  const totalHeight = compact ? (tall ? 164 : 120) : 140;
  const px = Math.min(
    desired,
    totalHeight / (1 + (rows.length - 1) * spacing),
    (desired * room) / Math.max(1, ...rows.map((t) => c.measureText(t).width)),
  );
  const base = compact ? (tall ? 322 : 241) : 249;
  const leading = px * spacing;
  c.fillStyle = accent;
  let width = 0;
  rows.forEach((line, i) => {
    const y = base + (i - (rows.length - 1) / 2) * leading;
    const t =
      $("motion").value === "type"
        ? clampMotion(progress * rows.length - i)
        : clampMotion((progress - i * 0.15) / (1 - i * 0.15));
    width = movingRow(c, line, 0, y, px, room, t);
  });
  if ($("underline").checked) {
    const y = base + ((rows.length - 1) * leading) / 2 + px * 0.68;
    const half = Math.min(width * 0.37, 180) * progress;
    const shine = c.createLinearGradient(-half, 0, half, 0);
    shine.addColorStop(0, accent + "00");
    shine.addColorStop(0.5, accent);
    shine.addColorStop(1, accent + "00");
    c.fillStyle = shine;
    if (selectedSky() === "dusk" && $("stars").checked) {
      c.save();
      c.globalAlpha = progress;
      loveMark(c, 0, y + 8, accent);
      c.restore();
    } else c.fillRect(-half, y, 2 * half, 1.6);
  }
  c.fillStyle = ink;
  c.globalAlpha = 0.72;
  for (const side of [-1, 1]) {
    if (lines.length < (side === 1 ? 2 : 3)) continue;
    const x = compact ? 0 : side * 464;
    const y = compact
      ? side * (tall ? 471 : 366)
      : centerY + ($("tilt").value === "curve" ? side * 40 : 0) * spacing;
    const limit = compact ? 635 : 292;
    const fontSize =
      (compact ? 33 : 34) * (display ? 1 : 0.83) * Math.min(scale, 1.14);
    c.font = fontSize + "px " + family;
    const value = lyric(side);
    const parts =
      c.measureText(value).width > limit * 1.18
        ? dividePhrase(value).filter(Boolean)
        : [value];
    parts.forEach((part, i) =>
      c.fillText(part, x, y + (i - (parts.length - 1) / 2) * fontSize, limit),
    );
  }
  c.restore();
}

function compose(canvas, background = false) {
  const c = canvas.getContext("2d");
  const tall = canvas.height > canvas.width * 1.38;
  const layout = $("layout").value;
  const solo = layout === "solo";
  const stacked =
    layout === "stack" ||
    (layout === "auto" && canvas.height >= canvas.width * 0.9) ||
    solo;
  const curved = $("tilt").value === "curve";
  const spacing = $("spacing").value / 100;
  const compact = canvas.height >= canvas.width * 0.82;
  const width =
    layout === "moonrise"
      ? compact
        ? 760
        : 1280
      : layout === "duet"
        ? compact
          ? 760
          : 1340
        : layout === "orbit"
          ? compact
            ? 780
            : 1200
          : !stacked
            ? 1200
            : tall
              ? 620
              : 760;
  const height =
    layout === "moonrise"
      ? compact
        ? tall
          ? 1060
          : 840
        : 720
      : layout === "duet"
        ? compact
          ? tall
            ? 1060
            : 830
          : 660
        : layout === "orbit"
          ? compact
            ? tall
              ? 950
              : 800
            : 660
          : !stacked
            ? 660
            : tall
              ? 960
              : 800;
  c.save();
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (background) {
    sky(c, selectedSky(), $("paper").value);
    drawAtmosphere(c, skyTime);
  }
  const scale =
    Math.min(canvas.width / width, canvas.height / height) *
    (background ? 1 - $("margin").value / 100 : 1);
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(scale, scale);
  if (layout === "moonrise") {
    moonrise(c, compact, tall);
    c.restore();
    return;
  }
  if (layout === "duet") {
    duet(c, compact, tall, background);
    c.restore();
    return;
  }
  if (layout === "orbit") {
    orbit(c, compact, tall, background);
    c.restore();
    return;
  }
  const size =
    ((!stacked ? 570 : tall ? 504 : 412) * $("portraitSize").value) / 100;
  c.imageSmoothingQuality = "high";
  paintPortrait(c, -size / 2, -size / 2, size);
  if (solo && lines.length)
    verse(
      c,
      lines[current].text,
      0,
      tall ? 355 : 310,
      width * 0.86,
      0,
      true,
      1,
    );
  const count = solo ? 0 : Math.min(lines.length, stacked ? 6 : 10);
  const before = Math.floor(Math.ceil(count / 2) / 2);
  for (let i = 0; i < count; i++) {
    const offset = i - before;
    const text = lines[(current + offset + lines.length) % lines.length].text;
    const side = i < Math.ceil(count / 2) ? -1 : 1;
    const row = i - (side < 0 ? 0 : Math.ceil(count / 2));
    const rows = side < 0 ? Math.ceil(count / 2) : Math.floor(count / 2);
    const j = row - (rows - 1) / 2;
    const active = offset === 0;
    if (stacked) {
      verse(
        c,
        text,
        curved ? j * 26 * side : 0,
        side * (tall ? 360 : 298) + j * (tall ? 69 : 57) * spacing,
        width * 0.78,
        curved ? -0.055 : 0,
        active,
        active ? 1 : 0.62,
        (tall ? 69 : 57) * spacing,
      );
    } else {
      verse(
        c,
        text,
        side * (453 - (curved ? 6 * j * j : 0)),
        j * 87 * spacing - (curved ? side * 13 : 0),
        264,
        curved ? side * j * 0.115 - 0.045 : 0,
        active,
        active ? 1 : Math.abs(j) > 1 ? 0.53 : 0.76,
      );
    }
  }
  const stars = stacked
    ? [
        [235, -202, 18],
        [-234, 157, 19],
        [206, 214, 9],
        [-217, -190, 10],
      ]
    : [
        [-560, -135, 16],
        [-530, -151, 6],
        [-274, -228, 10],
        [260, -245, 19],
        [285, -220, 7],
        [561, 119, 14],
        [-242, 226, 19],
        [315, 234, 8],
        [-211, 241, 6],
      ];
  if ($("stars").checked)
    stars.forEach(([x, y, s], i) =>
      star(c, x, y, s, i % 3 === 0 ? $("highlight").value : "#eee"),
    );
  c.restore();
}
function exportSize() {
  const format = $("format").value;
  return [
    format === "wide" ? 3000 : 2160,
    { wide: 1600, square: 2160, post: 2700, story: 3840 }[format],
  ];
}
function draw() {
  if ($("save").closest("dialog").open && !$("save").hidden) {
    const [w, h] = exportSize();
    if (art.width !== w || art.height !== h) {
      art.width = w;
      art.height = h;
    }
    compose(art, true);
    return;
  }
  const dpr = Math.min(2, devicePixelRatio || 1);
  const width = Math.round(art.clientWidth * dpr),
    height = Math.round(art.clientHeight * dpr);
  if (art.width !== width || art.height !== height) {
    art.width = width;
    art.height = height;
  }
  compose(art);
}
