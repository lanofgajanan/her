const { createReadStream, createWriteStream } = require("node:fs");
const { mkdir, open, rm, stat } = require("node:fs/promises");
const { join } = require("node:path");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");
const { spawn } = require("node:child_process");
const Busboy = require("busboy");

const MEDIA_LIMIT = 100_000_000;
const FILM_LIMIT = 256 * 1024;
const PHOTO_LIMIT = 3_000_000;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function checkPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128 || !password.trim())
    throw new RequestError(400, "Choose a password between 8 and 128 characters.");
}

function validateFilm(film) {
  const string = (value, max) => typeof value === "string" && value.length <= max;
  const color = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  if (![film?.to, film?.from].every((name) => string(name, 32) && name.trim()))
    throw new RequestError(400, "Enter both the recipient and sender names.");
  if (
    !film ||
    !["story", "square", "wide"].includes(film.ratio) ||
    (film.edge !== undefined && !["round", "square"].includes(film.edge)) ||
    ![15, 30, 60].includes(film.duration) ||
    !Number.isFinite(film.offset) || film.offset < 0 || film.offset > 86400 ||
    !string(film.note, 160) ||
    !string(film.question, 100) || !film.question.trim() ||
    ![film.paper, film.ink, film.accent].every(color) ||
    ![film.music, film.stars, film.light].every((value) => typeof value === "boolean") ||
    !["Cormorant, serif", "Caveat, cursive", "Georgia, serif", "Arial, sans-serif", "monospace"].includes(film.font) ||
    !["dusk", "original", "deep", "crescent", "nebula", "atlas", "solid"].includes(film.sky) ||
    !Array.isArray(film.photos) || film.photos.length < 1 || film.photos.length > 6 ||
    !film.photos.every((photo) => typeof photo === "string" && /^[A-Za-z0-9_-]{4608}$/.test(photo)) ||
    !Array.isArray(film.cues) || film.cues.length > 300 ||
    !film.cues.every((cue) => Array.isArray(cue) && cue.length === 2 &&
      Number.isFinite(cue[0]) && cue[0] >= 0 && cue[0] <= film.duration && string(cue[1], 500))
  ) throw new RequestError(400, "The proposal is incomplete or too large.");
}

async function header(path) {
  const handle = await open(path);
  try {
    const bytes = Buffer.alloc(16);
    await handle.read(bytes, 0, bytes.length, 0);
    return bytes;
  } finally {
    await handle.close();
  }
}

function inputAudioFormat(bytes) {
  if (bytes.toString("ascii", 0, 3) === "ID3") return "mp3";
  if (bytes.toString("ascii", 0, 4) === "fLaC") return "flac";
  if (bytes.toString("ascii", 0, 4) === "OggS") return "ogg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE") return "wav";
  if (bytes.toString("ascii", 4, 8) === "ftyp") return "mov";
  if (bytes.readUInt32BE(0) === 0x1a45dfa3) return "matroska";
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return "aac";
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "mp3";
  return null;
}

async function compressAudio(input, output, film, signal) {
  const format = inputAudioFormat(await header(input));
  if (!format) throw new RequestError(400, "Use an MP3, M4A, AAC, WAV, Ogg, WebM, or FLAC track.");
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-max_alloc", "67108864",
    "-filter_threads", "1", "-threads", "1", "-protocol_whitelist", "pipe", "-f", format];
  if (format === "mov") args.push("-enable_drefs", "0");
  args.push("-i", "pipe:0", "-ss", String(film.offset), "-t", String(film.duration),
    "-map", "0:a:0", "-map_metadata", "-1", "-map_chapters", "-1", "-vn", "-threads", "1",
    "-ar", "44100", "-ac", "2", "-codec:a", "libmp3lame", "-b:a", "128k", output);

  // Seekable MP4 files may place metadata after the audio. Use the fixed upload
  // path for those files, with external data references disabled above.
  if (format === "mov") {
    args[args.indexOf("pipe")] = "file";
    args[args.indexOf("pipe:0")] = input;
  }
  const process = spawn("ffmpeg", args, {
    stdio: [format === "mov" ? "ignore" : "pipe", "ignore", "ignore"],
    timeout: 45_000,
    killSignal: "SIGKILL",
    signal,
  });
  if (process.stdin) pipeline(createReadStream(input), process.stdin).catch(() => {});
  await new Promise((resolve, reject) => {
    process.once("error", reject);
    process.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new RequestError(400, "Couldn’t read that audio or start time. Try a shorter MP3."));
    });
  });
  const { size } = await stat(output);
  if (size < 1000 || size > 2_000_000) throw new RequestError(400, "The selected audio has no playable clip.");
  return size;
}

async function receiveFilm(request, directory, signal) {
  await mkdir(directory, { mode: 0o700 });
  const fields = new Map();
  const photos = [];
  const writes = [];
  let audio;
  let uploaded = 0;
  let problem;
  const invalid = (message = "Invalid proposal upload.") => {
    problem ??= new RequestError(400, message);
  };
  const oversized = () => {
    problem = new RequestError(413, "Keep the photos and audio under 100 MB combined.");
  };

  let parser;
  try {
    parser = Busboy({ headers: request.headers, limits: {
      fields: 2, fieldSize: FILM_LIMIT, files: 7, fileSize: MEDIA_LIMIT + 1, parts: 10,
    } });
  } catch {
    throw new RequestError(400, "Use the proposal editor to upload a film.");
  }
  parser.on("field", (name, value, limits) => {
    if (limits.valueTruncated || !["film", "password"].includes(name) || fields.has(name)) invalid();
    else fields.set(name, value);
  });
  parser.on("file", (field, stream) => {
    let name;
    if (field === "photo" && photos.length < 6) {
      name = `photo-${photos.length + 1}.jpg`;
      photos.push(name);
    } else if (field === "audio" && !audio) {
      audio = name = "audio.upload";
    } else {
      invalid();
      stream.resume();
      return;
    }
    stream.on("limit", oversized);
    let fileSize = 0;
    const count = new Transform({ transform(chunk, encoding, done) {
      uploaded += chunk.length;
      fileSize += chunk.length;
      if (uploaded > MEDIA_LIMIT) oversized();
      if (field === "photo" && fileSize > PHOTO_LIMIT) invalid("A portrait exceeds the compressed image limit.");
      done(null, problem ? undefined : chunk);
    } });
    const destination = createWriteStream(join(directory, name), { flags: "wx", mode: 0o600 });
    writes.push(pipeline(stream, count, destination).catch((error) => { problem ??= error; }));
  });
  for (const event of ["fieldsLimit", "filesLimit", "partsLimit"]) parser.on(event, () => invalid());
  let wireBytes = 0;
  const bound = new Transform({ transform(chunk, encoding, done) {
    wireBytes += chunk.length;
    if (wireBytes > MEDIA_LIMIT + 512 * 1024) {
      oversized();
      done(problem);
    } else done(null, chunk);
  } });
  try {
    await pipeline(request, bound, parser);
  } catch {
    invalid("The proposal upload was interrupted. Try again.");
  } finally {
    await Promise.all(writes);
  }
  if (problem) throw problem;
  const password = fields.get("password");
  checkPassword(password);
  let film;
  try {
    film = JSON.parse(fields.get("film"));
  } catch {
    throw new RequestError(400, "The proposal is incomplete.");
  }
  validateFilm(film);
  if (photos.length > film.photos.length || (audio && !film.music))
    throw new RequestError(400, "The media doesn’t match the proposal.");

  let bytes = Buffer.byteLength(JSON.stringify(film));
  for (const name of photos) {
    const path = join(directory, name);
    const jpeg = await header(path);
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff)
      throw new RequestError(400, "Upload compressed JPEG portraits from the proposal editor.");
    bytes += (await stat(path)).size;
  }
  if (audio) {
    const input = join(directory, audio);
    bytes += await compressAudio(input, join(directory, "soundtrack.mp3"), film, signal);
    await rm(input);
    film.offset = 0;
  }
  return { film, password, photos, hasAudio: Boolean(audio), bytes };
}

module.exports = { MEDIA_LIMIT, RequestError, checkPassword, receiveFilm };
