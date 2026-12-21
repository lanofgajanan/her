const icons = {
  image:
    "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M3 17l6-6 5 5 3-3 4 4 M16 7a1.5 1.5 0 1 0 .01 0",
  pen: "M12 20H4V4h10 M9 15l1-4L19 2l3 3-9 9z",
  music:
    "M9 17V5l12-3v13 M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0 M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0",
  download: "M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5",
  close: "M6 6l12 12M18 6 6 18",
  play: "M6 3L21 12 6 21Z",
  pause: "M5 4h5v16H5zM14 4h5v16h-5z",
  prev: "M19 5L8 12l11 7zM5 5h2v14H5z",
  next: "M5 5l11 7-11 7zM17 5h2v14h-2z",
  expand: "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",
  shrink: "M9 4v5H4m16 0h-5V4M9 20v-5H4m16 0h-5v5",
  volume: "M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14",
  muted: "M3 9h4l5-5v16l-5-5H3z M16 10l5 5m0-5-5 5",
};
function icon(button, name, label) {
  button.querySelector("svg")?.remove();
  button.insertAdjacentHTML(
    "afterbegin",
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      icons[name] +
      '"/></svg>',
  );
  if (label) button.setAttribute("aria-label", label);
}
document
  .querySelectorAll("[data-icon]")
  .forEach((b) => icon(b, b.dataset.icon));
const modal = document.querySelector("dialog");
const song = $("song"),
  lyricsInput = $("words");
let demoUrl = "orbit.mp3";
// Static servers without byte ranges need a blob for seeking.
if (location.protocol === "file:") song.src = demoUrl;
else
  fetch(demoUrl)
    .then((r) => r.blob())
    .then((blob) => {
      demoUrl = URL.createObjectURL(blob);
      if (!audioUrl) song.src = demoUrl;
    })
    .catch(() => {
      if (!audioUrl) song.src = demoUrl;
    });
const original = `Somewhere in the quiet
Between the stars
I keep finding you
In every little thing
In the midnight blue
And every song I sing
The moon leans closer
To hear your name
I trace a constellation
On the window pane
If the lights go out
And the sky falls through
I'll be in your orbit
Still turning to you
When the night is over
And the morning starts`;
let timed = false,
  audioUrl,
  imageUrl,
  lyricsRequestController;
const duration = () => (Number.isFinite(song.duration) ? song.duration : 64);
function parseSyncedLyrics(source) {
  const offset =
    Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  const stamps = /\[(\d+):(\d{1,2}(?:\.\d+)?)\]/g;
  return source
    .split("\n")
    .flatMap((line) => {
      const text = line.replace(stamps, "").trim();
      return text
        ? [...line.matchAll(stamps)].map(([, m, s]) => ({
            text,
            time: Math.max(0, m * 60 + Number(s) - offset),
          }))
        : [];
    })
    .sort((a, b) => a.time - b.time);
}
function applyLyrics(source) {
  lyricsInput.value = source;
  lines = parseSyncedLyrics(source);
  timed = !!lines.length;
  if (!timed)
    lines = source
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({ text }));
  current = -1;
  update();
}
function stamp(t) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
function update() {
  const t = song.currentTime || 0,
    fraction = t / duration();
  const index = timed
    ? Math.max(
        0,
        lines.findLastIndex((l) => l.time <= t),
      )
    : Math.max(
        0,
        Math.min(lines.length - 1, Math.floor(fraction * lines.length + 1e-6)),
      );
  if (current !== index) {
    current = index;
    draw();
  }
  $("now").textContent = stamp(t);
  $("end").textContent = stamp(duration());
  $("seek").value = fraction * 100;
  const ctx = $("wave").getContext("2d");
  ctx.clearRect(0, 0, 600, 72);
  for (let i = 0; i < 75; i++) {
    const h = 6 + Math.abs(Math.sin(i * 123.4) * Math.cos(i * 0.16)) * 54;
    ctx.fillStyle = i <= fraction * 75 ? pink : "#777279";
    ctx.beginPath();
    ctx.roundRect(i * 8, 36 - h / 2, 4, h, 2);
    ctx.fill();
  }
}
applyLyrics(original);
song.ontimeupdate = song.onloadedmetadata = update;
$("seek").oninput = (e) => {
  song.currentTime = (duration() * e.target.value) / 100;
  update();
};
function step(delta) {
  if (!lines.length) {
    song.currentTime = Math.max(0, song.currentTime + 10 * delta);
    return;
  }
  const i = (current + delta + lines.length) % lines.length;
  song.currentTime = timed
    ? lines[i].time
    : (duration() * i) / lines.length + 0.001;
  update();
}
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
song.onplay = () => icon($("play"), "pause", "Pause");
song.onpause = () => icon($("play"), "play", "Play");
$("play").onclick = () =>
  song.paused ? song.play().catch(audioError) : song.pause();
$("mute").onclick = () => {
  song.muted = !song.muted;
  icon(
    $("mute"),
    song.muted ? "muted" : "volume",
    song.muted ? "Unmute" : "Mute",
  );
};
function announce(message) {
  $("status").textContent = message;
}
function openPanel(id) {
  announce("");
  $("filename").textContent = $("title").textContent;
  modal.querySelectorAll("section").forEach((s) => (s.hidden = s.id !== id));
  modal.showModal();
}
document
  .querySelectorAll("[data-panel]")
  .forEach((b) => (b.onclick = () => openPanel(b.dataset.panel)));
document
  .querySelectorAll("[data-upload]")
  .forEach((b) => (b.onclick = () => $(b.dataset.upload).click()));
$("close").onclick = () => modal.close();
modal.onclick = (e) => {
  const box = modal.getBoundingClientRect();
  if (
    e.target === modal &&
    (e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom)
  )
    modal.close();
};
modal.onclose = () => lyricsRequestController?.abort();
$("apply").onclick = () => {
  applyLyrics(lyricsInput.value);
  modal.close();
};
$("focus").onclick = () => {
  const clean = document.body.classList.toggle("clean");
  icon(
    $("focus"),
    clean ? "shrink" : "expand",
    clean ? "Show controls" : "Hide controls",
  );
};
document.onkeydown = (e) => {
  if (modal.open) return;
  if (e.key === "Escape" && document.body.classList.contains("clean"))
    $("focus").click();
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    $("play").click();
  }
};
function audioError() {
  openPanel("audio");
  announce("Unable to play this file. Try an MP3 or WAV file.");
}
song.onerror = audioError;
function changeSong(file) {
  song.pause();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = file ? URL.createObjectURL(file) : null;
  song.src = audioUrl || demoUrl;
  $("title").textContent = file
    ? file.name.replace(/\.[^.]+$/, "")
    : "In Your Orbit";
  $("artist").textContent = file ? "Local audio" : "her. original";
  if (!file) applyLyrics(original);
  modal.close();
}
$("sound").onchange = (e) => {
  if (e.target.files.length) changeSong(e.target.files[0]);
  e.target.value = "";
};
$("demo").onclick = () => changeSong();
const sliders = document.querySelectorAll("#photo input[type=range]");
sliders.forEach((s) => (s.oninput = rasterize));
$("reset").onclick = () => {
  sliders.forEach((s) => (s.value = s.defaultValue));
  rasterize();
};
$("picture").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  const next = new Image();
  next.src = URL.createObjectURL(file);
  try {
    await next.decode();
  } catch {
    URL.revokeObjectURL(next.src);
    announce("Unable to read this image. Try a JPEG or PNG.");
    return;
  }
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = next.src;
  photo = next;
  document.querySelector("#track img").src = imageUrl;
  $("reset").click();
  modal.close();
};
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("png").onclick = () => {
  const canvas = document.createElement("canvas");
  const format = $("format").value;
  canvas.width = format === "wide" ? 3000 : 2160;
  canvas.height = { wide: 1600, square: 2160, post: 2700, story: 3840 }[format];
  compose(canvas, true);
  canvas.toBlob((blob) =>
    blob
      ? download(blob, "her.png")
      : announce("Image export failed. Try a smaller format."),
  );
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(ascii);
    announce("Copied portrait.");
  } catch {
    announce("Clipboard unavailable. Save the text file instead.");
  }
};
$("txt").onclick = () =>
  download(new Blob([ascii], { type: "text/plain" }), "her.txt");
const trackInput = $("trackInput"),
  artistInput = $("artistInput"),
  lyricsResults = $("lyricsResults"),
  lyricsSearchButton = $("lyricsSearchButton");
$("search").onsubmit = searchLyrics;
async function requestLyrics(url) {
  if (lyricsRequestController) lyricsRequestController.abort();
  const controller = new AbortController();
  lyricsRequestController = controller;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 404)
        throw new Error("No lyrics were found for that track.");
      throw new Error(
        `LRCLIB returned an error (${response.status}). Please try again.`,
      );
    }
    try {
      return await response.json();
    } catch {
      throw new Error("LRCLIB returned unreadable data. Please try again.");
    }
  } catch (error) {
    if (timedOut)
      throw new Error(
        "Lyrics lookup timed out. Check your connection and try again.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
    if (lyricsRequestController === controller) lyricsRequestController = null;
  }
}

async function loadTrackLyrics(track, button) {
  if (!Number.isSafeInteger(Number(track.id)) || Number(track.id) <= 0) {
    announce("This LRCLIB result has an invalid track ID.", true);
    return;
  }
  lyricsResults.querySelectorAll("button").forEach((result) => {
    result.disabled = true;
  });
  if (button) button.textContent = "Loading lyrics…";
  announce(`Loading lyrics for ${track.trackName || "this track"}…`);
  try {
    const record = await requestLyrics(
      `https://lrclib.net/api/get/${encodeURIComponent(track.id)}`,
    );
    const timedLines = parseSyncedLyrics(record.syncedLyrics || "");
    const lyrics = (
      record.plainLyrics || timedLines.map((line) => line.text).join("\n")
    ).trim();
    if (!lyrics)
      throw new Error("LRCLIB has no lyrics available for that track.");
    applyLyrics(timedLines.length ? record.syncedLyrics : lyrics);
    announce(
      timedLines.length
        ? "Synced lyrics loaded. Play the matching song to follow along."
        : "Lyrics loaded. This track has no synced timing data.",
    );
  } catch (error) {
    if (error.name === "AbortError") return;
    lyricsResults.querySelectorAll("button").forEach((result) => {
      result.disabled = false;
    });
    if (button)
      button.textContent = `${track.trackName || "Track"} · try again`;
    announce(error.message || "Could not load lyrics from LRCLIB.", true);
  }
}

async function searchLyrics(event) {
  event.preventDefault();
  const title = trackInput.value.trim();
  const artist = artistInput.value.trim();
  if (!title || !artist) {
    announce("Enter both a track title and artist to search.", true);
    return;
  }
  const query = new URLSearchParams({ track_name: title, artist_name: artist });
  lyricsSearchButton.disabled = true;
  lyricsSearchButton.textContent = "Searching…";
  lyricsResults.hidden = false;
  lyricsResults.replaceChildren();
  announce("Searching LRCLIB…");
  try {
    const results = await requestLyrics(
      `https://lrclib.net/api/v2/search?${query}`,
    );
    if (!Array.isArray(results))
      throw new Error(
        "LRCLIB returned an unexpected response. Please try again.",
      );
    if (results.length === 0) {
      lyricsResults.hidden = true;
      announce(
        "No matches found. Check the title and artist, or paste lyrics instead.",
        true,
      );
      return;
    }
    results.slice(0, 8).forEach((track) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lyrics-result";
      const titleLine = document.createElement("strong");
      titleLine.textContent = track.trackName || "Untitled track";
      const details = document.createElement("span");
      const duration = Number.isFinite(Number(track.duration))
        ? ` · ${Math.floor(track.duration / 60)}:${String(Math.floor(track.duration % 60)).padStart(2, "0")}`
        : "";
      details.textContent = `${track.artistName || "Unknown artist"}${track.albumName ? ` · ${track.albumName}` : ""}${duration}`;
      button.append(titleLine, details);
      button.addEventListener("click", () => loadTrackLyrics(track, button));
      lyricsResults.append(button);
    });
    announce(
      `${Math.min(results.length, 8)} matching track${results.length === 1 ? "" : "s"} found. Choose the correct version.`,
    );
  } catch (error) {
    lyricsResults.hidden = true;
    if (error.name !== "AbortError")
      announce(
        error.message ||
          "Could not search LRCLIB. You can paste lyrics instead.",
        true,
      );
  } finally {
    lyricsSearchButton.disabled = false;
    lyricsSearchButton.textContent = "Find lyrics on LRCLIB";
  }
}
