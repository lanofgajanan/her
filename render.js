const $ = (id) => document.getElementById(id);
const art = $("art");
const portrait = document.createElement("canvas");
portrait.width = portrait.height = 1500;
let ascii = "",
  photo = new Image();
let lines = [],
  current = 0;
const pink = "#ffabc6";

function rasterize() {
  if (!photo.naturalWidth) return;
  const cols = +$("detail").value,
    rows = Math.round(cols * 0.74);
  const grid = document.createElement("canvas");
  grid.width = cols;
  grid.height = rows;
  const sample = grid.getContext("2d");
  const scale = $("zoom").value / 100 / Math.min(photo.width, photo.height);
  const w = photo.width * scale,
    h = photo.height * scale;
  sample.imageSmoothingQuality = "high";
  sample.drawImage(
    photo,
    cols * ((1 - w) / 2 + $("x").value / 100),
    rows * ((1 - h) / 2 + $("y").value / 100),
    w * cols,
    h * rows,
  );
  const pixels = sample.getImageData(0, 0, cols, rows).data;
  const ctx = portrait.getContext("2d");
  ctx.clearRect(0, 0, 1500, 1500);
  const dx = 1500 / cols,
    dy = 1500 / rows;
  ctx.font = "bold " + dx * 1.52 + "px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const ramp = " .,:;-+i!ltfxzXYUQ08MW#%@";
  const contrast = $("contrast").value / 100;
  const gain = $("light").value / 100;
  const square = $("shape").value === "square";
  ascii = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = 4 * (y * cols + x);
      const gray =
        (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) /
        255;
      const alpha = pixels[i + 3] / 255;
      const nx = Math.abs((x + 0.5) / cols - 0.5);
      const ny = Math.abs((y + 0.5) / rows - 0.5);
      const radius = square ? Math.max(nx, ny) : Math.hypot(nx, ny);
      const fade = Math.max(0, Math.min(1, (0.5 - radius) * 11));
      const level = Math.min(
        1,
        Math.pow(Math.max(0, (gray - 0.5) * contrast + 0.5), 0.79) *
          alpha *
          gain *
          fade,
      );
      const char = ramp[Math.floor(level * (ramp.length - 1))];
      ascii += char;
      if (char === " ") continue;
      const tone = Math.round(58 + 197 * Math.pow(level, 0.69));
      ctx.fillStyle = "rgb(" + [tone, tone, tone] + ")";
      ctx.fillText(char, (x + 0.5) * dx, (y + 0.5) * dy);
    }
    ascii += "\n";
  }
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
  parts.forEach((part, i) =>
    c.fillText(part, 0, (i - (parts.length - 1) / 2) * size, width),
  );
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
function ellipsePath(rx, ry, front) {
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
  return { length: distance, at };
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
  c.shadowColor = $("paper").value;
  c.shadowBlur = 5 * c.getTransform().a;
  glyphs.forEach((glyph, i) => {
    const step = widths[i] * fit;
    const p = path.at(s + step / 2);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    c.scale(fit, Math.max(fit, 0.72));
    c.fillText(glyph, 0, 0);
    c.restore();
    s += step + gap * fit;
  });
  c.restore();
  return span;
}
function orbit(c, compact, tall, background) {
  const ink = $("ink").value,
    accent = $("highlight").value;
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
  // Give longer verses the full foreground arc instead of squeezing in five lines.
  c.save();
  c.font = "30px " + $("font").value;
  const sparse =
    compact ||
    n < 4 ||
    c.measureText(lyric(0)).width > front.length * 0.42 ||
    [-1, 1].some((i) => c.measureText(lyric(i)).width > front.length * 0.33);
  c.restore();
  function rule(path, start, end, offset, color, alpha, weight) {
    c.save();
    c.strokeStyle = color;
    c.globalAlpha = alpha;
    c.lineWidth = weight;
    c.beginPath();
    for (let i = 0; i <= 180; i++) {
      const p = path.at(start + ((end - start) * i) / 180);
      c.lineTo(
        p.x - offset * Math.sin(p.angle),
        p.y + offset * Math.cos(p.angle),
      );
    }
    c.stroke();
    c.restore();
  }
  c.save();
  c.rotate(tilt);
  if (n) {
    const backRoom = back.length * (compact ? 0.419 : 0.227);
    const start = back.length * (compact ? 0.265 : 0.147);
    const secondary = (compact ? 36 : 30) * factor;
    c.globalAlpha = 0.74;
    if (n >= (sparse ? 3 : 4))
      arcText(
        c,
        back,
        lyric(sparse ? -1 : -2),
        start,
        backRoom,
        secondary,
        false,
      );
    if (n >= (sparse ? 2 : 5))
      arcText(
        c,
        back,
        lyric(sparse ? 1 : 2),
        back.length - start,
        backRoom,
        secondary,
        false,
      );
    c.globalAlpha = 1;
    if (compact) rule(back, 0, back.length, -rim, ink, 0.32, 1);
    else {
      // Leave the far edge behind the head, out of the ASCII highlights.
      rule(back, 0, back.length * 0.31, -rim, ink, 0.32, 1);
      rule(back, back.length * 0.69, back.length, -rim, ink, 0.32, 1);
    }
  }
  c.rotate(-tilt);
  c.imageSmoothingQuality = "high";
  c.drawImage(portrait, -size / 2, -size / 2 - (compact ? 0 : 27), size, size);
  c.rotate(tilt);
  if (n) {
    const activeWidth = front.length * (sparse ? 0.78 : 0.49);
    const activeSize = Math.min(70, (compact ? 58 : 60) * factor);
    // Dim only the part of the portrait directly under the foreground lettering.
    if (!compact) {
      c.save();
      c.globalCompositeOperation = "destination-out";
      if (background) c.globalCompositeOperation = "source-over";
      for (const width of [94, 72, 52])
        rule(
          front,
          center - 315,
          center + 315,
          0,
          $("paper").value,
          0.38,
          width,
        );
      c.restore();
    }
    const span = arcText(
      c,
      front,
      lyric(0),
      center,
      activeWidth,
      activeSize,
      true,
    );
    const sideSpace = center - span / 2;
    c.globalAlpha = 0.86;
    if (!sparse && n >= 3)
      arcText(
        c,
        front,
        lyric(-1),
        sideSpace * 0.48,
        sideSpace * 0.78,
        30 * factor,
        false,
      );
    if (!sparse && n >= 2)
      arcText(
        c,
        front,
        lyric(1),
        front.length - sideSpace * 0.48,
        sideSpace * 0.78,
        30 * factor,
        false,
      );
    c.globalAlpha = 1;
    const underline = $("underline").checked;
    const inset = underline ? span * 0.5 : 0;
    rule(front, 0, center - inset, rim, ink, 0.32, 1);
    rule(front, center + inset, front.length, rim, ink, 0.32, 1);
    if (underline)
      rule(front, center - inset, center + inset, rim, accent, 0.95, 1.8);
    if ($("stars").checked) {
      for (const s of [sideSpace - 24, front.length - sideSpace + 24]) {
        const p = front.at(s);
        star(c, p.x, p.y, 12, accent);
      }
      for (const sign of [-1, 1]) star(c, sign * (rx + rim), 0, 11, ink);
    }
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
    layout === "orbit"
      ? compact
        ? 780
        : 1200
      : !stacked
        ? 1200
        : tall
          ? 620
          : 760;
  const height =
    layout === "orbit"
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
    c.fillStyle = $("paper").value;
    c.fillRect(0, 0, canvas.width, canvas.height);
    if ($("stars").checked)
      for (let i = 1; i < 500; i++) {
        c.fillStyle = "rgba(255,255,255," + (0.18 + 0.16 * Math.sin(i)) + ")";
        c.fillRect(
          (Math.sin(i) * 0.5 + 0.5) * canvas.width,
          (Math.sin(i * 31) * 0.5 + 0.5) * canvas.height,
          3,
          3,
        );
      }
  }
  const scale =
    Math.min(canvas.width / width, canvas.height / height) *
    (background ? 1 - $("margin").value / 100 : 1);
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(scale, scale);
  if (layout === "orbit") {
    orbit(c, compact, tall, background);
    c.restore();
    return;
  }
  const size =
    ((!stacked ? 570 : tall ? 504 : 412) * $("portraitSize").value) / 100;
  c.imageSmoothingQuality = "high";
  c.drawImage(portrait, -size / 2, -size / 2, size, size);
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
  const width = Math.round(art.clientWidth * devicePixelRatio),
    height = Math.round(art.clientHeight * devicePixelRatio);
  if (art.width !== width || art.height !== height) {
    art.width = width;
    art.height = height;
  }
  compose(art);
}
new ResizeObserver(draw).observe(art);
Promise.all([
  document.fonts.load("32px Caveat"),
  document.fonts.load("52px Cormorant"),
]).then(draw);
photo.onload = rasterize;
photo.src = document.querySelector("#track img").src = samplePhoto;
