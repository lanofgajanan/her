// Canvas adaptations of React Bits text effects and Pixel Transition by David Haz.
// See React-Bits-LICENSE.md. All timing is preview-only.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let reveal = 1,
  pixels = 1,
  animation = 0;
let textStart = 0,
  pixelStart = 0,
  textDuration = 0,
  passiveTime = 0,
  lastPassiveTick = 0;
const clampMotion = (t) => Math.max(0, Math.min(1, t));

function exporting() {
  return $("save").closest("dialog").open && !$("save").hidden;
}
function studioOpen() {
  return Boolean($("studio")?.open);
}
function passiveActive() {
  return !reducedMotion.matches && !exporting() && !document.hidden && !studioOpen();
}
function previewProgress(c) {
  return c.canvas === art && !exporting() ? reveal : 1;
}
function animateLyrics() {
  const interval = lines[current + 1]?.time - lines[current]?.time;
  const duration = {
    decrypt: 800,
    split: 1100,
    shine: 1500,
    type: 1300,
    blur: 940,
  };
  textDuration = Math.min(
    duration[$("motion").value] || 0,
    interval > 0 ? interval * 750 : Infinity,
  );
  textStart = performance.now();
  motionFrame(textStart);
}
function revealPhoto() {
  pixelStart = performance.now();
  pixels = 0;
  motionFrame(pixelStart);
}
function motionFrame(now) {
  cancelAnimationFrame(animation);
  animation = 0;
  const still = reducedMotion.matches || exporting() || document.hidden;
  reveal =
    still || !lines.length || !textDuration || $("motion").value === "off"
      ? 1
      : clampMotion((now - textStart) / textDuration);
  pixels =
    still || !$("pixelReveal").checked || pixels === 1
      ? 1
      : clampMotion((now - pixelStart) / 900);
  const activeTransition = reveal < 1 || pixels < 1;
  const passive = passiveActive();
  if (activeTransition || !lastPassiveTick || now - lastPassiveTick >= 1000 / 30) {
    passiveTime = now / 1000;
    lastPassiveTick = now;
    draw();
  }
  if (activeTransition || passive) animation = requestAnimationFrame(motionFrame);
}
reducedMotion.addEventListener("change", () => motionFrame(performance.now()));
document.addEventListener("visibilitychange", () =>
  motionFrame(performance.now()),
);

function itemProgress(t, i, count) {
  const stagger = count > 1 ? 0.55 : 0;
  const delay = count > 1 ? (stagger * i) / (count - 1) : 0;
  return clampMotion((t - delay) / (1 - stagger));
}

// Never sample the original photo here. Mask the rasterized glyphs in a
// temporary canvas so the background and exports stay untouched.
const tiles = document.createElement("canvas");
tiles.width = tiles.height = 720;

// Pre-rendered offscreen cache for the blurred square frame so passive
// animation never runs ctx.filter on the full-resolution canvas.
const squareFrameCache = document.createElement("canvas");
squareFrameCache.width = squareFrameCache.height = 640;
let squareFrameKey = "";
function getSquareBlurFrame(accent, paper, bounds) {
  const b = bounds || { left: 0, right: 1, top: 0, bottom: 1 };
  const key = [
    accent,
    paper,
    b.left.toFixed(3),
    b.right.toFixed(3),
    b.top.toFixed(3),
    b.bottom.toFixed(3),
  ].join("|");
  if (key === squareFrameKey) return squareFrameCache;
  squareFrameKey = key;
  const s = squareFrameCache.width;
  const pad = s * 0.08;
  const inner = s - pad * 2;
  const rx = pad + b.left * inner;
  const ry = pad + b.top * inner;
  const rw = Math.max(inner * 0.12, (b.right - b.left) * inner);
  const rh = Math.max(inner * 0.12, (b.bottom - b.top) * inner);
  const corner = Math.min(rw, rh) * 0.14;
  const ctx = squareFrameCache.getContext("2d");
  ctx.clearRect(0, 0, s, s);

  // Soft blurred accent halo around the actual photo bounds
  ctx.save();
  ctx.filter = "blur(18px)";
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = Math.max(12, Math.min(rw, rh) * 0.07);
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, corner);
  ctx.stroke();
  ctx.restore();

  // Soft frosted paper vignette along all four edges of the photo
  ctx.save();
  ctx.filter = "blur(16px)";
  ctx.strokeStyle = paper;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = Math.max(18, Math.min(rw, rh) * 0.12);
  ctx.beginPath();
  ctx.roundRect(rx - 4, ry - 4, rw + 8, rh + 8, corner);
  ctx.stroke();
  ctx.restore();

  // Subtle luminous inner glass border
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, corner);
  ctx.stroke();
  ctx.restore();

  return squareFrameCache;
}

// Small scratch canvas for word blur-in so Gaussian blur never runs on the
// multi-megapixel main canvas.
const blurScratch = document.createElement("canvas");
function drawBlurredWord(c, word, x, y, size, font, color, blurPx) {
  if (blurPx < 0.6) {
    c.fillText(word, x, y);
    return;
  }
  const pad = Math.ceil(blurPx * 2.5 + 4);
  const metricsW = Math.ceil(c.measureText(word).width);
  const w = Math.min(900, Math.max(8, metricsW + pad * 2));
  const h = Math.min(300, Math.max(8, Math.ceil(size * 1.45) + pad * 2));
  if (blurScratch.width < w) blurScratch.width = w;
  if (blurScratch.height < h) blurScratch.height = h;
  const ctx = blurScratch.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.fillText(word, w / 2, h / 2);
  ctx.restore();
  c.drawImage(blurScratch, 0, 0, w, h, x - w / 2, y - h / 2, w, h);
}

function paintPortrait(c, x, y, size) {
  const live = c.canvas === art && !exporting() && !reducedMotion.matches;
  const t = live ? passiveTime || performance.now() / 1000 : 0;
  const breath = live ? 0.5 + 0.5 * Math.sin(t * 0.85) : 0;
  const driftX = live ? Math.sin(t * 0.52) * size * 0.007 : 0;
  const driftY = live ? Math.cos(t * 0.68) * size * 0.011 : 0;
  const scale = live ? 1 + 0.016 * Math.sin(t * 0.74) : 1;
  const sway = live ? 0.011 * Math.sin(t * 0.43) : 0;
  const cx = x + size / 2,
    cy = y + size / 2;

  c.save();
  if (live) {
    c.translate(cx + driftX, cy + driftY);
    c.rotate(sway);
    c.scale(scale, scale);
    c.translate(-cx, -cy);
  }

  const square = $("shape").value === "square";
  let source = live ? portraitLive : portrait;
  if (pixels < 1 && c.canvas === art && !exporting()) {
    const layer = tiles.getContext("2d");
    layer.clearRect(0, 0, 720, 720);
    layer.drawImage(portraitLive, 0, 0, 720, 720);
    const random = starSequence(96);
    layer.fillStyle = document.body.classList.contains("lightPaper")
      ? "#313131"
      : "#eeeeee";
    for (let row = 0; row < 30; row++)
      for (let col = 0; col < 30; col++) {
        const distance = Math.hypot(row - 14.5, col - 14.5) / 21;
        const p = (pixels - 0.48 * distance - 0.33 * random()) / 0.19;
        if (p >= 1) continue;
        const left = 24 * col,
          top = 24 * row;
        layer.clearRect(left, top, 24, 24);
        if (p > 0 && distance < 0.83) {
          layer.globalAlpha = 0.5 * Math.sin(Math.PI * p);
          layer.fillRect(left, top, 23, 23);
        }
      }
    source = tiles;
  }

  if (square) {
    c.drawImage(source, x, y, size, size);
    const frame = getSquareBlurFrame($("highlight").value, $("paper").value, portraitBounds);
    const pad = size / 0.84;
    c.save();
    c.globalAlpha = 0.88 + 0.12 * breath;
    c.drawImage(frame, cx - pad / 2, cy - pad / 2, pad, pad);
    c.restore();
  } else {
    if (live) {
      glow(c, cx, cy, size * (0.52 + 0.03 * breath), $("highlight").value + "18");
    }
    c.drawImage(source, x, y, size, size);
  }
  c.restore();
}

function animatedGlyph(c, glyph, i, count, width, size, t, effect) {
  const local = itemProgress(t, i, count);
  if (effect === "split") {
    const rest = 1 - local;
    c.globalAlpha *= 1 - rest ** 3;
    c.translate(
      0,
      size * (0.84 * rest ** 3 - 0.11 * Math.sin(Math.PI * local)),
    );
    c.rotate(-0.18 * rest);
  } else if (effect === "type") {
    if (t === 0) return;
    const cursor = Math.floor(t * count);
    if (i >= cursor) {
      if (i === cursor && Math.floor(t * 9) % 3 !== 2)
        c.fillRect(
          -width / 2,
          -size * 0.48,
          Math.max(1, size * 0.036),
          size * 0.96,
        );
      return;
    }
  } else if (effect === "decrypt" && i >= t * count) {
    const pool = ".:/;+=*#%?@";
    glyph = pool[(i * 7 + Math.floor(t * 17)) % pool.length];
    c.globalAlpha *= 0.25 + 0.4 * t;
  } else if (effect === "shine") {
    const d = (i + 0.5) / count - (t * 1.5 - 0.25);
    const glint = Math.exp(-d * d * 95);
    c.globalAlpha *= 0.7 + 0.3 * Math.max(glint, t);
    if (glint > 0.32)
      c.fillStyle = document.body.classList.contains("lightPaper")
        ? "#080809"
        : "#fff";
  } else if (effect === "blur") {
    const rest = 1 - local;
    c.translate(0, rest * size * 0.42);
    if (local < 0.92) {
      const spread = rest * size * 0.085;
      const baseAlpha = c.globalAlpha;
      c.globalAlpha = baseAlpha * local * 0.28;
      c.fillText(glyph, -spread, -spread * 0.45, Math.max(1, width * 1.1));
      c.fillText(glyph, spread, spread * 0.45, Math.max(1, width * 1.1));
      c.globalAlpha = baseAlpha * local * 0.74;
    } else {
      c.globalAlpha *= local;
    }
  }
  c.fillText(glyph, 0, 0, Math.max(1, width * 1.1));
}
function animateRow(c, text, width, size, t, effect) {
  if (effect === "shine") {
    const center = (t * 1.6 - 0.8) * width;
    const band = Math.max(size * 0.5, width * 0.23);
    const gradient = c.createLinearGradient(center - band, 0, center + band, 0);
    gradient.addColorStop(0, c.fillStyle);
    gradient.addColorStop(
      0.5,
      document.body.classList.contains("lightPaper") ? "#050505" : "#fff",
    );
    gradient.addColorStop(1, c.fillStyle);
    c.globalAlpha *= 0.65 + 0.35 * t;
    c.fillStyle = gradient;
    c.fillText(text, 0, 0);
    return;
  }
  const rtl = /^[^\p{L}]*[\u0590-\u08ff]/u.test(text);
  const joined = /[\u0590-\u0fff\u1780-\u17ff]/u.test(text);
  const parts = joined
    ? text.split(/(\s+)/)
    : graphemes
      ? Array.from(graphemes.segment(text), (s) => s.segment)
      : Array.from(text);
  if (joined && effect === "decrypt") effect = "split";
  let left = -width / 2;
  if (rtl) parts.reverse();
  parts.forEach((part, i) => {
    const w = c.measureText(part).width;
    c.save();
    c.translate(left + w / 2, 0);
    animatedGlyph(
      c,
      part,
      rtl ? parts.length - 1 - i : i,
      parts.length,
      w,
      size,
      t,
      effect,
    );
    c.restore();
    left += w;
  });
}
// Match the incoming and outgoing text widths before animating, so that
// changing glyphs never move an adjacent word.
function movingRow(c, text, x, y, size, room, progress) {
  c.save();
  c.font = size + "px " + $("font").value;
  const width = c.measureText(text).width;
  const fit = Math.min(1, room / Math.max(1, width));
  c.translate(x, y);
  c.scale(fit, Math.max(fit, 0.76));
  const effect = $("motion").value;
  if (progress >= 1 || effect === "off") {
    c.fillText(text, 0, 0);
  } else if (effect !== "blur") {
    animateRow(c, text, width, size, progress, effect);
  } else {
    const words = text.split(/(\s+)/);
    let left = -width / 2;
    const rtl = /^[^\p{L}]*[\u0590-\u08ff]/u.test(text);
    if (rtl) words.reverse();
    words.forEach((word, i) => {
      const w = c.measureText(word).width;
      if (word.trim()) {
        const order = words.length === 1 ? 0 : i / (words.length - 1);
        const t = Math.min(
          1,
          Math.max(0, (progress - 0.35 * (rtl ? 1 - order : order)) / 0.65),
        );
        const lift = t < 0.5 ? 1 - 2.2 * t : (t - 1) * 0.2;
        c.save();
        c.globalAlpha = t;
        const blurPx = t < 0.94 ? Math.min(10, (1 - t) * size * 0.13) : 0;
        drawBlurredWord(
          c,
          word,
          left + w / 2,
          lift * size * 0.42,
          size,
          c.font,
          c.fillStyle,
          blurPx,
        );
        c.restore();
      }
      left += w;
    });
  }
  c.restore();
  return width * fit;
}

function dividePhrase(text, preferPause = false) {
  const breaks = Array.from(text.matchAll(/\s+/g));
  if (!breaks.length) return [text, ""];
  const score = (m) => {
    const ratio = m.index / text.length;
    const pause =
      preferPause &&
      /^(on|in|with|at|and|for|like|to|from|of|by)\b/i.test(
        text.slice(m.index).trim(),
      );
    return Math.abs(0.5 - ratio) - (pause ? 0.16 : 0);
  };
  const best = breaks.reduce((a, b) => (score(a) <= score(b) ? a : b));
  return [text.slice(0, best.index), text.slice(best.index).trim()];
}

// Two phrases face one another across the portrait. On narrow canvases
// the same reading order runs from the top left to the lower right.
function duet(c, compact, tall, background) {
  const ink = $("ink").value,
    accent = $("highlight").value;
  const progress = background ? 1 : reveal;
  const factor = Number($("typeSize").value) / 100;
  const spacing = Number($("spacing").value) / 100;
  const angled = $("tilt").value === "curve";
  const size =
    ((compact ? (tall ? 550 : 430) : 604) * $("portraitSize").value) / 100;
  const n = lines.length;
  const lyric = (i) => lines[(current + i + n) % n].text;
  c.save();
  c.imageSmoothingQuality = "high";
  if (n && $("stars").checked) {
    c.save();
    c.beginPath();
    c.rect(-700, -550, 1400, 1100);
    if ($("shape").value === "round") {
      c.moveTo(size * 0.48, 0);
      c.arc(0, 0, size * 0.48, 0, Math.PI * 2);
    } else {
      const half = size * 0.49;
      c.roundRect(-half, -half, half * 2, half * 2, size * 0.085);
    }
    c.clip("evenodd");
    // A fine loop runs behind the portrait and breaks at its silhouette.
    if (compact) c.scale(0.52, tall ? 1 : 0.78);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, side);
      c.strokeStyle = accent;
      c.globalAlpha = 0.45;
      if (progress < 1) {
        c.setLineDash([820, 820]);
        c.lineDashOffset = 820 * (1 - progress) ** 2;
      }
      c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(216, -83);
      c.bezierCurveTo(336, -147, 425, -257, 357, -226);
      c.bezierCurveTo(279, -189, 397, -66, 639, -205);
      c.stroke();
      c.globalAlpha = 1;
      star(
        c,
        516,
        -153,
        14 * (1 + 0.45 * Math.sin(Math.PI * progress)),
        accent,
      );
      star(c, 539, -173, 6, ink);
      c.restore();
    }
    c.restore();
  }
  paintPortrait(c, -size / 2, -size / 2, size);
  if (!n) {
    c.restore();
    return;
  }
  c.textBaseline = "middle";
  c.textAlign = "center";
  const [first, last] = dividePhrase(lyric(0), true);
  const family = $("font").value;
  const display = family.startsWith("Cormorant") || family.startsWith("Caveat");
  const room = compact ? 625 : 628 - size / 2;
  const fontSize =
    (compact ? (tall ? 76 : 62) : 88) * (display ? 1 : 0.76) * factor;
  const y = compact ? (tall ? 350 : 284) : angled ? 58 : 0;
  function phrase(text, side) {
    if (!text) return;
    const x = compact ? (angled ? side * 24 : 0) : side * (650 - room / 2);
    let anchor = side * y;
    const active = side === 1;
    c.fillStyle = active ? accent : ink;
    c.font = fontSize + "px " + family;
    const rows =
      c.measureText(text).width > room * 1.15
        ? dividePhrase(text).filter(Boolean)
        : [text];
    const scale = Math.min(
      1,
      room / Math.max(1, ...rows.map((t) => c.measureText(t).width)),
    );
    const px = Math.min(
      fontSize * scale,
      compact
        ? ((tall ? 495 : 385) - size / 2 - 40) /
            (1.15 + (rows.length - 1) * spacing)
        : 104,
    );
    const leading = px * 0.97 * spacing;
    if (compact) {
      const outer = tall ? 496 : 385;
      const half = ((rows.length - 1) * leading) / 2;
      anchor =
        side *
        Math.min(
          outer - half - px * 0.7 - 36,
          Math.max(y, size / 2 + half + px * 0.52),
        );
    }
    let bottom = anchor,
      span = 0;
    rows.forEach((line, i) => {
      bottom = anchor + (i - (rows.length - 1) / 2) * leading;
      const delay = (side === 1 ? 0.25 : 0) + i * 0.09;
      // One typing cursor advances through the two phrases in reading order.
      const t =
        $("motion").value === "type"
          ? clampMotion((progress * 2 - (side === 1 ? 1 : 0)) * rows.length - i)
          : clampMotion((progress - delay) / 0.66);
      span = movingRow(c, line, x, bottom, px, room, t);
    });
    if (active && $("underline").checked) {
      const half = span * 0.43,
        base = bottom + px * 0.68;
      c.save();
      c.globalAlpha = progress;
      c.translate(x, base);
      c.scale(progress, 1);
      c.fillStyle = accent;
      c.beginPath();
      c.moveTo(-half, 6);
      c.quadraticCurveTo(0, -10, half, 0);
      c.quadraticCurveTo(0, -5, -half, 6);
      c.fill();
      c.restore();
    }
    const index = side === -1 ? -1 : 1;
    if (n > 2 || (n === 2 && index === 1)) {
      const caption = lyric(index);
      const offset =
        ((rows.length - 1) * leading) / 2 +
        px * 0.7 +
        (compact ? 40 : 42) * spacing;
      c.save();
      c.fillStyle = ink;
      c.globalAlpha = 0.6;
      c.font = (compact ? 28 : 27) + "px " + family;
      c.fillText(
        caption,
        x,
        side *
          Math.min(
            Math.abs(anchor) + offset,
            compact ? (tall ? 494 : 386) : 268,
          ),
        room * 0.93,
      );
      c.restore();
    }
  }
  if (!last) {
    // A one-word refrain sits under the face, with context on either side.
    const baseline = compact ? (tall ? 360 : 295) : 243;
    c.fillStyle = accent;
    c.shadowColor = $("paper").value;
    c.shadowBlur = 8;
    const w = movingRow(
      c,
      first,
      0,
      baseline,
      Math.min(87, fontSize),
      compact ? 600 : 690,
      progress,
    );
    if ($("underline").checked)
      c.fillRect(
        -w * 0.4,
        baseline + Math.min(87, fontSize) * 0.67,
        w * 0.8 * progress,
        2,
      );
    c.fillStyle = ink;
    c.font = "32px " + family;
    c.globalAlpha = 0.66;
    if (n > 2)
      c.fillText(
        lyric(-1),
        compact ? 0 : -465,
        compact ? -baseline : 0,
        compact ? 620 : room,
      );
    if (n > 1)
      c.fillText(
        lyric(1),
        compact ? 0 : 465,
        compact ? baseline + 90 : 0,
        compact ? 620 : room,
      );
  } else {
    phrase(first, -1);
    phrase(last, 1);
  }
  c.restore();
}
