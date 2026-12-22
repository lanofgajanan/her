// Canvas adaptations of React Bits BlurText and DecryptedText by David Haz.
// See React-Bits-LICENSE.md. Motion is preview-only, never baked into PNGs.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let reveal = 1,
  animation = 0;
function animateLyrics() {
  cancelAnimationFrame(animation);
  const motion = $("motion").value;
  const start = performance.now();
  const interval = lines[current + 1]?.time - lines[current]?.time;
  const duration = Math.min(
    motion === "decrypt" ? 800 : 940,
    interval > 0 ? interval * 750 : Infinity,
  );
  function tick(now) {
    const off =
      motion === "off" ||
      reducedMotion.matches ||
      $("layout").value !== "duet" ||
      !lines.length ||
      ($("save").closest("dialog").open && !$("save").hidden);
    reveal = off ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
    draw();
    if (reveal < 1) animation = requestAnimationFrame(tick);
  }
  tick(start);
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
  } else if (effect === "decrypt" && !/[\u0590-\u0fff]/u.test(text)) {
    const chars = graphemes
      ? Array.from(graphemes.segment(text), (s) => s.segment)
      : Array.from(text);
    const pool = ".:/;+=*#%?@";
    let left = -width / 2;
    chars.forEach((ch, i) => {
      const w = c.measureText(ch).width;
      const unlocked = i < progress * chars.length;
      if (ch.trim()) {
        const symbol = pool[(i * 7 + Math.floor(progress * 17)) % pool.length];
        c.globalAlpha = unlocked ? 1 : 0.25 + 0.4 * progress;
        c.fillText(
          unlocked ? ch : symbol,
          left + w / 2,
          0,
          Math.max(1, w * 1.05),
        );
      }
      left += w;
    });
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
        if (t < 1)
          c.filter =
            "blur(" +
            (1 - t) * size * 0.13 * Math.abs(c.getTransform().a) +
            "px)";
        c.fillText(word, left + w / 2, lift * size * 0.42);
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
    c.moveTo(size * 0.48, 0);
    if ($("shape").value === "round") c.arc(0, 0, size * 0.48, 0, Math.PI * 2);
    else c.rect(-size / 2, -size / 2, size, size);
    c.clip("evenodd");
    // A fine loop runs behind the portrait and breaks at its silhouette.
    if (compact) c.scale(0.52, tall ? 1 : 0.78);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, side);
      c.strokeStyle = accent;
      c.globalAlpha = 0.45;
      c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(216, -83);
      c.bezierCurveTo(336, -147, 425, -257, 357, -226);
      c.bezierCurveTo(279, -189, 397, -66, 639, -205);
      c.stroke();
      c.globalAlpha = 1;
      star(c, 516, -153, 14, accent);
      star(c, 539, -173, 6, ink);
      c.restore();
    }
    c.restore();
  }
  c.drawImage(portrait, -size / 2, -size / 2, size, size);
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
      const t = Math.min(1, Math.max(0, (progress - delay) / 0.66));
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
