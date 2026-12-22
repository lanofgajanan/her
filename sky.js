// Use the same sky painter for swatches, the live backdrop and PNGs.
// A fixed sequence keeps the sky still as the lyrics advance.
function starSequence(seed) {
  let index = 0;
  return () => {
    let x = (seed + Math.imul(index++, 0x9e3779b9)) | 0;
    x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
}
const skies = {
  dusk: ["Dusk", "#130e20"],
  original: ["Original", "#080809"],
  deep: ["Starfield", "#081327"],
  crescent: ["Crescent", "#100e21"],
  nebula: ["Nebula", "#0b0716"],
  atlas: ["Star map", "#03171d"],
  solid: ["Solid Color", "#080809"],
};
function glow(c, x, y, r, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, "transparent");
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// Layer smoothly interpolated noise at several scales in a small texture.
// This is only computed when a nebula is requested, never on a lyric frame.
let cloud;
function nebula(c, w, h) {
  if (!cloud) {
    cloud = document.createElement("canvas");
    cloud.width = 560;
    cloud.height = 420;
    const ctx = cloud.getContext("2d");
    const pixels = ctx.createImageData(560, 420);
    const rand = starSequence(155);
    const lattice = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
    const grid = (x, y) => lattice[(x & 255) + ((y & 255) << 8)];
    const smooth = (t) => t * t * (3 - 2 * t);
    const mix = (a, b, t) => a + (b - a) * t;
    function noise(x, y) {
      const i = Math.floor(x),
        j = Math.floor(y),
        u = smooth(x - i),
        v = smooth(y - j);
      return mix(
        mix(grid(i, j), grid(i + 1, j), u),
        mix(grid(i, j + 1), grid(i + 1, j + 1), u),
        v,
      );
    }
    for (let i = 0; i < 560 * 420; i++) {
      const u = (i % 560) / 560,
        v = Math.floor(i / 560) / 420;
      let f = 0;
      for (let k = 1; k <= 64; k *= 2)
        f += noise(u * 5 * k, v * 4 * k) / Math.pow(k, 0.72);
      const band = v + u * 0.92 - 0.96 + 0.17 * f;
      const density =
        Math.exp(-band * band * 17) *
        Math.max(0, 0.45 + f) *
        Math.min(1, 0.08 + 4 * Math.hypot(u - 0.5, v - 0.5) ** 2);
      pixels.data.set([120 + 90 * u, 44, 220 - 96 * u, 245 * density], i * 4);
    }
    ctx.putImageData(pixels, 0, 0);
  }
  c.drawImage(cloud, 0, 0, w, h);
}
// A band of rose light and a few fine meteor trails around the portrait.
function dusk(c, w, h, unit, thumb) {
  glow(c, w * 0.08, h * 0.8, w * 0.62 + h * 0.24, "#80355290");
  glow(c, w * 0.94, h * 0.17, w * 0.56 + h * 0.4, "#55387b91");
  glow(c, w * 0.5, h * 0.42, Math.min(w, h) * 0.52, "#c361682d");
  const rand = starSequence(715);
  for (let i = 0; i < (thumb ? 80 : 2200); i++) {
    const x = rand(),
      y = 0.84 - x * 0.68 + (rand() + rand() + rand() - 1.5) * 0.32;
    const r = rand() ** 3;
    c.fillStyle = i % 3 ? "#ffc2ac" : "#ebcaff";
    c.globalAlpha = 0.12 + r * 0.36;
    c.fillRect(x * w, y * h, (0.5 + r) * unit, (0.5 + r) * unit);
  }
  c.globalAlpha = 1;
  for (const [x, y, size, tail] of [
    [0.116, 0.32, 6, 147],
    [0.19, 0.25, 3, 73],
    [0.88, w < h ? 0.61 : 0.7, 7, 174],
    [0.82, w < h ? 0.65 : 0.77, 3, 68],
    [0.287, 0.77, 5, 0],
    [0.093, 0.61, 4, 0],
    [0.76, 0.206, 7, 0],
    [0.918, 0.41, 4, 0],
    [0.24, 0.53, 3, 0],
    [0.689, 0.84, 4, 0],
    [0.33, 0.165, 4, 0],
    [0.06, 0.73, 3, 0],
  ]) {
    c.save();
    c.translate(x * w, y * h);
    c.scale(unit, unit);
    if (tail) {
      c.rotate(-0.52);
      const streak = c.createLinearGradient(0, 0, tail, 0);
      streak.addColorStop(0, "#ffdbbaea");
      streak.addColorStop(1, "#ffabbb00");
      c.fillStyle = streak;
      c.beginPath();
      c.moveTo(0, -0.94);
      c.lineTo(tail, 0);
      c.lineTo(0, 0.94);
      c.fill();
      c.rotate(0.52);
    }
    glow(c, 0, 0, size * 5, "#ffac8b6a");
    star(c, 0, 0, size * (thumb ? 4 : 1.5), "#ffe3c9");
    c.restore();
  }
}
function sky(c, theme, paper, thumb = false, stars = $("stars").checked) {
  const w = c.canvas.width,
    h = c.canvas.height;
  const unit = Math.min(w, h) / 850;
  const rand = starSequence(199);
  c.save();
  c.fillStyle =
    theme === "solid" || theme === "original" ? paper : skies[theme][1];
  c.fillRect(0, 0, w, h);
  if (theme === "solid" || (theme === "original" && !thumb && !stars)) {
    c.restore();
    return;
  }
  if (theme === "dusk") dusk(c, w, h, unit, thumb);
  if (theme === "deep") {
    glow(c, 0.78 * w, 0.18 * h, Math.max(w, h) * 0.65, "#27336faf");
    glow(c, 0.14 * w, 0.77 * h, Math.max(w, h) * 0.62, "#08637094");
  }
  if (theme === "nebula") nebula(c, w, h);
  if (theme === "crescent") {
    const portrait = w < h * 1.22;
    const x = w * (thumb ? 0.5 : portrait ? 0.91 : 0.85),
      y = h * (thumb ? 0.5 : portrait ? 0.109 : 0.205),
      r = unit * (thumb ? 278 : portrait ? 43 : 58);
    glow(c, x, y, r * 4, "#da8c6845");
    const moon = new Path2D();
    // The two arcs meet at the crescent's horns.
    moon.arc(x, y, r, -Math.PI * 0.66, Math.PI * 0.34, true);
    moon.quadraticCurveTo(
      x - r * 1.02,
      y + r * 0.46,
      x + r * Math.cos(-Math.PI * 0.66),
      y + r * Math.sin(-Math.PI * 0.66),
    );
    c.save();
    c.fillStyle = "#ffdfaa";
    c.shadowColor = "#ebb078";
    c.shadowBlur = r * 0.28;
    c.fill(moon);
    c.restore();
  }
  const deep = theme === "deep";
  const count = thumb ? 90 : theme === "original" ? 460 : deep ? 1150 : 870;
  for (let i = 0; i < count; i++) {
    const x = rand() * w,
      y = rand() * h;
    const strength = rand() ** 5;
    const radius =
      (thumb ? 6 : 1) * unit * (0.42 + strength * (deep ? 1.1 : 0.8));
    const edge = Math.min(1, 0.1 + Math.hypot(x / w - 0.5, y / h - 0.5) * 1.65);
    c.globalAlpha =
      (0.21 + strength * 0.66) * edge * (theme === "original" ? 0.52 : 1);
    if (strength > 0.985 && deep) glow(c, x, y, radius * 6, "#7ebfff90");
    c.fillStyle = i % 6 ? "#fffffa" : "#a3ccff";
    c.beginPath();
    c.arc(x, y, radius, 0, 2 * Math.PI);
    c.fill();
  }
  c.globalAlpha = 1;
  if (theme === "atlas") {
    glow(c, 0.05 * w, 0.32 * h, unit * 430, "#16607260");
    glow(c, 0.86 * w, 0.92 * h, unit * 400, "#13546480");
    const groups = thumb
      ? [
          [
            [0.09, 0.73],
            [0.29, 0.28],
            [0.51, 0.58],
            [0.75, 0.26],
            [0.91, 0.46],
          ],
        ]
      : [
          [
            [0.016, 0.31],
            [0.09, 0.19],
            [0.17, 0.235],
            [0.217, 0.115],
            [0.32, 0.06],
          ],
          [
            [0.69, 0.91],
            [0.77, 0.79],
            [0.856, 0.84],
            [0.935, 0.73],
            [0.979, 0.785],
          ],
          [
            [0.81, 0.07],
            [0.87, 0.185],
            [0.94, 0.145],
            [0.977, 0.268],
          ],
          [
            [0.024, 0.795],
            [0.078, 0.895],
            [0.172, 0.833],
            [0.19, 0.93],
          ],
        ];
    for (const points of groups) {
      c.strokeStyle = "#88d4da85";
      c.lineWidth = unit * (thumb ? 8 : 1.2);
      c.beginPath();
      points.forEach(([u, v]) => c.lineTo(u * w, v * h));
      c.stroke();
      points.forEach(([u, v], i) => {
        const r = unit * (thumb ? 24 : 3 + (i % 3));
        glow(c, u * w, v * h, 5 * r, "#a4eeee88");
        star(c, u * w, v * h, 2 * r, "#d8ffff");
      });
    }
  }
  c.restore();
}
const skyCanvas = $("sky");
const selectedSky = () => document.querySelector('[name="sky"]:checked').value;
let skyKey = "";
function refreshSky() {
  const theme = selectedSky(),
    paper = $("paper").value;
  $("skyOptions").hidden = theme === "solid";
  syncAtmosphere();
  const width = skyCanvas.clientWidth,
    height = skyCanvas.clientHeight;
  const key = [
    theme,
    paper,
    $("stars").checked,
    width,
    height,
    devicePixelRatio,
  ].join("-");
  if (key === skyKey) return;
  skyKey = key;
  const scale = Math.min(2, devicePixelRatio);
  skyCanvas.width = Math.round(width * scale);
  skyCanvas.height = Math.round(height * scale);
  sky(skyCanvas.getContext("2d"), theme, paper);
  for (const item of $("skies").querySelectorAll("canvas")) {
    sky(
      item.getContext("2d"),
      item.dataset.sky,
      item.dataset.sky === "original" ? skies.original[1] : paper,
      true,
    );
  }
}
for (const [id, [label]] of Object.entries(skies)) {
  const option = document.createElement("label");
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "sky";
  radio.value = id;
  radio.defaultChecked = id === "dusk";
  const preview = document.createElement("canvas");
  preview.width = 180;
  preview.height = 78;
  preview.dataset.sky = id;
  option.append(radio, preview, label);
  $("skies").append(option);
}

// Lightweight 2D treatments of React Bits Galaxy, Aurora and Threads (David Haz).
// Keep the static sky cached and only update this transparent layer.
const atmosphere = $("atmosphere");
let skyTime = 0,
  skyFrame = 0,
  motionKey = "";
function skyEffect() {
  return selectedSky() === "solid" || reducedMotion.matches
    ? "off"
    : $("skyMotion").value;
}
// Keep the normalized pointer position when the export preview freezes.
const threadPointer = { x: -1, y: -1 };
window.addEventListener(
  "pointermove",
  (event) => {
    if (skyEffect() !== "threads" || exporting()) return;
    threadPointer.x = event.clientX / innerWidth;
    threadPointer.y = event.clientY / innerHeight;
  },
  { passive: true },
);
function drawThreads(c, time, w, h, unit) {
  const ribbons = w < h ? 14 : 22;
  const color = $("highlight").value;
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.65, unit * 0.88);
  // The bands hug opposite corners, leaving open space for the face.
  for (const side of [-1, 1]) {
    for (let i = 0; i < ribbons; i++) {
      const u = i / (ribbons - 1);
      c.globalAlpha = 0.06 + 0.25 * Math.sin(Math.PI * u) ** 2;
      c.beginPath();
      for (let j = 0; j <= 100; j++) {
        const x = j / 100;
        const wave = x * 7 + time * 0.33 + side * 1.2;
        const spread = 0.06 * Math.sin(wave * 0.8 + time * 0.14) + 0.052;
        const offset =
          0.1 * Math.sin(wave + u * 0.85) +
          0.028 * Math.sin(x * 11 - time * 0.45 + u);
        const y = 0.5 + side * (0.38 + offset + spread * (u - 0.5));
        const dx = (x - threadPointer.x) * w,
          dy = (y - threadPointer.y) * h;
        const d = Math.hypot(dx, dy) / unit;
        const push = 75 * unit * Math.exp((-d * d) / 19000);
        c.lineTo(x * w, y * h + push * Math.tanh(dy / (18 * unit)));
      }
      c.stroke();
    }
  }
}
function drawAtmosphere(c, time) {
  const effect = skyEffect();
  if (effect === "off") return;
  const w = c.canvas.width,
    h = c.canvas.height,
    unit = Math.min(w, h) / 800;
  c.save();
  if (effect === "threads") {
    drawThreads(c, time, w, h, unit);
  } else if (effect === "galaxy") {
    const rand = starSequence(259);
    for (let i = 0; i < 195; i++) {
      const depth = (rand() + time * 0.018) % 1;
      const angle = rand() * Math.PI * 2;
      const x = w * (0.5 + Math.cos(angle) * depth * 0.75),
        y = h * (0.5 + Math.sin(angle) * depth * 0.75);
      const pulse = Math.sin(time * (0.8 + rand()) + rand() * 6.28);
      c.globalAlpha = depth * (0.62 + 0.28 * pulse);
      const r = (0.8 + depth * 1.8) * unit;
      if (i % 9 === 0) star(c, x, y, r * 2.5, "#f5d9ff");
      else {
        c.beginPath();
        c.arc(x, y, r * 0.72, 0, Math.PI * 2);
        c.fillStyle = "#d8ecff";
        c.fill();
      }
    }
  } else {
    // Soft bands along the outer edges keep the center free of glare.
    c.scale(w / 900, h / 700);
    for (let j = 0; j < 3; j++) {
      const a = time * 0.19 + j * 2;
      const ribbon = c.createLinearGradient(0, 0, 900, 0);
      ribbon.addColorStop(0, "#28f5c8");
      ribbon.addColorStop(0.5, "#566feb");
      ribbon.addColorStop(1, "#e471e6");
      c.strokeStyle = ribbon;
      c.beginPath();
      for (let x = -160; x <= 1060; x += 5) {
        const y =
          35 +
          j * 20 +
          62 * Math.sin(x * 0.008 + a) +
          23 * Math.cos(x * 0.017 - a * 0.7);
        c.lineTo(x, j === 2 ? 700 - y : y);
      }
      for (let k = 1; k <= 20; k++) {
        c.globalAlpha = 0.016 * (1 - k / 21);
        c.lineWidth = k * 12;
        c.stroke();
      }
    }
  }
  c.restore();
}
function syncAtmosphere() {
  const effect = skyEffect();
  const frozen =
    document.hidden || ($("save").closest("dialog").open && !$("save").hidden);
  const width = skyCanvas.clientWidth,
    height = skyCanvas.clientHeight;
  const key = [effect, width, height, frozen].join("/");
  if (key === motionKey) return;
  motionKey = key;
  cancelAnimationFrame(skyFrame);
  const scale = Math.min(1, 1100 / Math.max(width, height));
  atmosphere.width = Math.round(width * scale);
  atmosphere.height = Math.round(height * scale);
  if (frozen || effect === "off") return;
  const c = atmosphere.getContext("2d");
  let last = 0;
  function tick(now) {
    if (now - last >= 1000 / (innerWidth < 680 ? 18 : 24)) {
      if (last) skyTime += Math.min(0.1, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, atmosphere.width, atmosphere.height);
      drawAtmosphere(c, skyTime);
    }
    skyFrame = requestAnimationFrame(tick);
  }
  skyFrame = requestAnimationFrame(tick);
}
new ResizeObserver(refreshSky).observe(skyCanvas);
document.addEventListener("visibilitychange", syncAtmosphere);
reducedMotion.addEventListener("change", () => {
  syncAtmosphere();
  draw();
});
refreshSky();
