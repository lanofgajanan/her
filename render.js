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
  const gain = $("light").value / 100;
  ascii = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = 4 * (y * cols + x);
      const gray =
        ((0.2126 * pixels[i] +
          0.7152 * pixels[i + 1] +
          0.0722 * pixels[i + 2]) *
          pixels[i + 3]) /
        65025;
      const radius = Math.hypot(
        (x + 0.5) / cols - 0.5,
        (y + 0.5) / rows - 0.49,
      );
      const fade = Math.max(0, Math.min(1, (0.526 - radius) * 10));
      const level = Math.min(1, Math.pow(gray, 0.79) * gain * fade);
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
function verse(c, text, x, y, width, angle, active, opacity) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = active ? pink : "#eee7eb";
  c.globalAlpha = opacity;
  let size = active ? 38 : 30;
  c.font = size + "px Caveat, cursive";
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
    size = active ? 24 : 21;
  } else size = Math.min(size, (size * width) / length);
  c.font = size + "px Caveat, cursive";
  parts.forEach((part, i) =>
    c.fillText(part, 0, (i - (parts.length - 1) / 2) * size, width),
  );
  if (active && text) {
    const half = Math.min(width, c.measureText(parts[0]).width) * 0.38;
    const bottom = parts.length > 1 ? 30 : 27;
    c.strokeStyle = pink;
    c.lineWidth = 1.55;
    c.beginPath();
    c.moveTo(-half, bottom + 3);
    c.quadraticCurveTo(0, bottom - 6, half, bottom);
    c.stroke();
  }
  c.restore();
}

function compose(canvas, background = false) {
  const c = canvas.getContext("2d");
  const tall = canvas.height > canvas.width * 1.38;
  const stacked = canvas.height >= canvas.width * 0.9;
  const width = tall ? 620 : stacked ? 760 : 1200;
  const height = tall ? 940 : stacked ? 760 : 640;
  c.save();
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (background) {
    c.fillStyle = "#080809";
    c.fillRect(0, 0, canvas.width, canvas.height);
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
  const scale = Math.min(canvas.width / width, canvas.height / height);
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(scale, scale);
  const size = tall ? 558 : stacked ? 476 : 600;
  c.imageSmoothingQuality = "high";
  c.drawImage(portrait, -size / 2, -size / 2, size, size);
  const count = Math.min(lines.length, stacked ? 6 : 10);
  const before = Math.floor(Math.ceil(count / 2) / 2);
  for (let i = 0; i < count; i++) {
    const offset = i - before;
    const text = lines[(current + offset + lines.length) % lines.length].text;
    const side = i < Math.ceil(count / 2) ? -1 : 1;
    const row = i - (side < 0 ? 0 : Math.ceil(count / 2));
    const rows = side < 0 ? Math.ceil(count / 2) : Math.floor(count / 2);
    const j = row - (rows - 1) / 2;
    const active =
      offset === 0 ||
      (lines[0].time === undefined && row === Math.floor(rows / 2));
    if (stacked) {
      verse(
        c,
        text,
        j * 26 * side,
        side * (tall ? 356 : 294) + j * (tall ? 69 : 57),
        width * 0.78,
        -0.055,
        active,
        active ? 1 : 0.62,
      );
    } else {
      verse(
        c,
        text,
        side * (445 - 10 * j * j),
        j * 87 - side * 13,
        296,
        side * j * 0.115 - 0.045,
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
  stars.forEach(([x, y, s], i) =>
    star(c, x, y, s, i % 3 === 0 ? pink : "#eee"),
  );
  c.restore();
}
function draw() {
  const width = Math.round(art.clientWidth * devicePixelRatio),
    height = Math.round(art.clientHeight * devicePixelRatio);
  if (art.width !== width || art.height !== height) {
    art.width = width;
    art.height = height;
  }
  compose(art);
}
new ResizeObserver(draw).observe(art);
document.fonts.load("32px Caveat").then(draw);
photo.onload = rasterize;
photo.src = document.querySelector("#track img").src = samplePhoto;
