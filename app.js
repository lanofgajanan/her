const icons = {
  ...filmIcons,
  adjust:
    "M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4h4v4H9zM14 10h4v4h-4zM6 16h4v4H6z",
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
let demoUrl = "orbit.mp3?v=ncs1";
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
const original = `[00:10.50]Hold me close 'til I get up
[00:13.20]Time is barely on our side
[00:17.40]I don't wanna waste what's left
[00:21.70]The storms we chase are leading us
[00:24.40]And love is all we'll ever trust, yeah
[00:28.50]No, I don't wanna waste what's left
[00:32.80]And on and on we'll go
[00:38.20]Through the wastelands, through the highways
[00:41.00]'Til my shadow turns to sun rays
[00:43.80]And on and on we'll go
[00:49.30]Through the wastelands, through the highways
[00:52.20]And on and on we'll go
[01:17.20]On we'll go
[01:22.40]Finding life along the way
[01:25.20]Melodies we haven't played
[01:29.40]No, I don't want no rest
[01:33.50]Echoing around these walls
[01:36.40]Fighting to create a song
[01:40.60]I don't wanna miss a beat
[01:44.60]And on and on we'll go
[01:50.10]Through the wastelands, through the highways
[01:53.00]'Til my shadow turns to sun rays
[01:55.70]And on and on we'll go
[02:01.30]Through the wastelands, through the highways
[02:04.20]And on and on we'll go
[02:28.80]And we'll grow in number
[02:31.50]Fueled by thunder, see the horizon
[02:36.20]Turn us to thousands
[02:39.80]And we'll grow in number
[02:42.60]Fueled by thunder, see the horizon
[02:47.20]Turn us to thousands
[02:51.00]And on and on we'll go
[02:56.40]Through the wastelands, through the highways
[02:59.20]'Til my shadow turns to sun rays
[03:02.00]And on and on we'll go
[03:07.60]Through the wastelands, through the highways
[03:10.40]And on and on we'll go`;
let timed = false,
  audioUrl,
  imageUrl,
  lyricsRequestController;
const duration = () => (Number.isFinite(song.duration) ? song.duration : 207);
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
    animateLyrics();
  }
  $("now").textContent = stamp(t);
  $("end").textContent = stamp(duration());
  $("seek").value = fraction * 100;
  const ctx = $("wave").getContext("2d");
  ctx.clearRect(0, 0, 600, 72);
  for (let i = 0; i < 75; i++) {
    const h = 6 + Math.abs(Math.sin(i * 123.4) * Math.cos(i * 0.16)) * 54;
    ctx.fillStyle = i <= fraction * 75 ? uiAccent : "#76879f";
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
  if (id === "save") syncAtmosphere();
  if (id === "photo" && photo.naturalWidth) paintCrop(cropFrame());
  modal.querySelector("section:not([hidden])").scrollTop = 0;
  draw();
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
modal.onclose = () => {
  cancelSearch();
  syncAtmosphere();
  motionFrame(performance.now());
};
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
    : "On & On";
  $("artist").textContent = file ? "Local audio" : "Cartoon, Jéja · NCS";
  if (!file) applyLyrics(original);
  modal.close();
}
$("sound").onchange = (e) => {
  if (e.target.files.length) changeSong(e.target.files[0]);
  e.target.value = "";
};
$("demo").onclick = () => changeSong();
function refreshStyle(preservePalette = false) {
  refreshSky();
  const wasLight = document.body.classList.contains("lightPaper");
  const [red, green, blue] = $("paper")
    .value.slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16));
  document.body.classList.toggle(
    "lightPaper",
    0.299 * red + 0.587 * green + 0.114 * blue > 155,
  );
  if (wasLight !== document.body.classList.contains("lightPaper")) {
    if (!preservePalette) {
      $("ink").value = wasLight ? $("ink").defaultValue : "#101c30";
      $("highlight").value = wasLight ? $("highlight").defaultValue : "#006356";
    }
    rasterize();
  }
  draw();
}
$("styles").oninput = (event) => {
  if (event.target.id === "paper") $("styles").elements.sky.value = "solid";
  if (event.target.name === "sky" && event.target.value !== "solid") {
    $("paper").value = skies[event.target.value][1];
    $("stars").checked = true;
  }
  refreshStyle();
  if (["motion", "layout", "font"].includes(event.target.id)) animateLyrics();
  if (event.target.id === "pixelReveal") revealPhoto();
};
$("resetStyle").onclick = () => {
  $("styles").reset();
  refreshStyle();
};
const looks = {
  tide: ["#081327", "#eef5ff", "#93f5d3", "Cormorant, serif"],
  rose: ["#080809", "#eee7eb", "#ffabc6", "Cormorant, serif"],
  sepia: ["#211912", "#f6ebdd", "#f2b66d", "Georgia, serif"],
};
document.querySelectorAll("[data-look]").forEach(
  (button) =>
    (button.onclick = () => {
      $("styles").reset();
      const look = looks[button.dataset.look];
      if (look) {
        ["paper", "ink", "highlight", "font"].forEach(
          (id, i) => ($(id).value = look[i]),
        );
        if (button.dataset.look === "tide") {
          $("styles").elements.sky.value = "deep";
        } else if (button.dataset.look === "rose") {
          $("layout").value = "duet";
          $("styles").elements.sky.value = "original";
        } else {
          $("tilt").value = "straight";
          $("stars").checked = false;
          $("styles").elements.sky.value = "solid";
          $("typeSize").value = 82;
        }
      }
      refreshStyle(true);
    }),
);
$("format").onchange = draw;
$("margin").oninput = draw;
$("donePhoto").onclick = () => modal.close();
$("replayMotion").onclick = () => {
  revealPhoto();
  animateLyrics();
};
photo.onload = () => {
  resetCrop();
  revealPhoto();
  animateLyrics();
};
photo.src = document.querySelector("#track img").src = samplePhoto;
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
  resetCrop();
  revealPhoto();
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
  [canvas.width, canvas.height] = exportSize();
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
  results = $("lyricsResults"),
  searchStatus = $("searchStatus");
const library = "https://lrclib.net/api/";
const normalize = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function cancelSearch() {
  lyricsRequestController?.abort();
  lyricsRequestController = null;
  results.replaceChildren();
  searchStatus.textContent = "";
}
trackInput.oninput = cancelSearch;
async function request(url, signal, timeout = 9000) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
  if (!response.ok) throw Error("Search service unavailable");
  return response.json();
}
function rankTracks(tracks, query) {
  const score = (t) => {
    const title = normalize(t.trackName);
    return (
      (title === query
        ? 10
        : query.includes(title)
          ? 5
          : title.startsWith(query)
            ? 3
            : 0) + (t.hasSyncedLyrics ? 2 : 0)
    );
  };
  const seen = new Set();
  return tracks
    .filter(
      (t) =>
        t.trackName &&
        !t.instrumental &&
        !(t.hasPlainLyrics === false && t.hasSyncedLyrics === false),
    )
    .sort((a, b) => score(b) - score(a))
    .filter((t) => {
      const key = normalize(t.trackName + " " + t.artistName);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
$("search").onsubmit = async (event) => {
  event.preventDefault();
  cancelSearch();
  const q = trackInput.value.trim();
  if (!q) return;
  const { signal } = (lyricsRequestController = new AbortController());
  searchStatus.textContent = "Looking for songs…";
  const [apple, lrclib] = await Promise.allSettled([
    request(
      "https://itunes.apple.com/search?" +
        new URLSearchParams({ term: q, entity: "song", limit: 16 }),
      signal,
      5000,
    ),
    request(library + "v2/search?" + new URLSearchParams({ q }), signal),
  ]);
  if (signal.aborted) return;
  const songs = (apple.value?.results || []).map((t) => ({
    trackName: t.trackName,
    artistName: t.artistName,
    duration: Math.round(t.trackTimeMillis / 1000),
  }));
  const tracks = rankTracks(
    [...songs, ...(Array.isArray(lrclib.value) ? lrclib.value : [])],
    normalize(q),
  );
  searchStatus.textContent = tracks.length
    ? ""
    : apple.status === "rejected" && lrclib.status === "rejected"
      ? "Search unavailable. Try again or paste lyrics below."
      : "No matches. Try a shorter title.";
  for (const track of tracks.slice(0, 20)) {
    const button = document.createElement("button");
    button.className = "lyrics-result";
    const title = document.createElement("strong"),
      artist = document.createElement("span"),
      time = document.createElement("time");
    title.textContent = track.trackName;
    artist.textContent = track.artistName || "Unknown artist";
    time.textContent =
      (track.hasSyncedLyrics ? "Synced · " : "") +
      (track.duration ? stamp(track.duration) : "");
    button.append(title, artist, time);
    button.onclick = () => loadTrack(track, signal);
    results.append(button);
  }
  results.scrollTop = 0;
};
async function loadTrack(track, signal) {
  results.querySelectorAll("button").forEach((b) => (b.disabled = true));
  searchStatus.textContent = "Loading lyrics…";
  try {
    // Apple supplies popular title matches. Resolve those to a lyric record.
    if (!track.id) {
      const query = new URLSearchParams({
        track_name: track.trackName,
        artist_name: track.artistName,
      });
      const matches = await request(library + "v2/search?" + query, signal);
      const distance = (t) => Math.abs(t.duration - track.duration);
      track = rankTracks(
        matches.sort((a, b) => distance(a) - distance(b)),
        normalize(track.trackName),
      )[0];
    }
    if (!Number.isSafeInteger(track?.id)) throw Error();
    const record = await request(library + "get/" + track.id, signal);
    if (signal.aborted) return;
    const source = parseSyncedLyrics(record.syncedLyrics || "").length
      ? record.syncedLyrics
      : record.plainLyrics;
    if (!source?.trim()) throw Error();
    applyLyrics(source);
    modal.close();
  } catch {
    if (signal.aborted) return;
    searchStatus.textContent =
      "Couldn’t load lyrics. Try another version or paste them below.";
    results.querySelectorAll("button").forEach((b) => (b.disabled = false));
  }
}

new ResizeObserver(draw).observe(art);
Promise.all([
  document.fonts.load("32px Caveat"),
  document.fonts.load("52px Cormorant"),
]).then(draw);
