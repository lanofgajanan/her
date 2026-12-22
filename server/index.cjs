const { createServer } = require("node:http");
const { createReadStream } = require("node:fs");
const { mkdir, mkdtemp, readdir, rename, rm, stat, statfs } = require("node:fs/promises");
const { isIP } = require("node:net");
const { join, resolve, extname } = require("node:path");
const { randomBytes, randomInt, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const { DatabaseSync } = require("node:sqlite");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { MEDIA_LIMIT, RequestError, checkPassword, receiveFilm } = require("./films.cjs");

const day = 86_400_000;
const retention = 100 * day;
const cookieLifetime = 3_600_000;
const tokenLength = 7;
const storageReserve = 2_000_000_000;
const maxProposals = 5000;
const tokenCode = "(?:[A-Za-z0-9]{7}|[A-Za-z0-9]{10})";
const tokenPattern = new RegExp(`^${tokenCode}$`);
const apiPattern = new RegExp(`^/her/api/proposals(?:/(${tokenCode})(?:/(unlock|media/([\\w.-]+)))?)?$`);
const trailingSlash = new RegExp(`^/her/${tokenCode}/$`);
const passwordHash = promisify(scrypt);
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const home = resolve(__dirname, "..");
const staticFiles = new Set([
  "index.html", "style.css", "film.css", "sample.js", "film-icons.js", "render.js",
  "duet.js", "sky.js", "crop.js", "app.js", "film-codec.js", "recorder.js",
  "film-render.js", "film.js", "orbit.mp3", "caveat.ttf", "cormorant-italic.ttf", "stars.svg",
]);
const contentTypes = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mp3": "audio/mpeg", ".jpg": "image/jpeg",
  ".ttf": "font/ttf", ".svg": "image/svg+xml",
};

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

async function jsonBody(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes <= 2048) chunks.push(chunk);
    else throw new RequestError(413, "The request is too large.");
  }
  try {
    return JSON.parse(Buffer.concat(chunks));
  } catch {
    throw new RequestError(400, "Enter the proposal password.");
  }
}

async function sendFile(request, response, path, cacheControl) {
  const { size } = await stat(path);
  const headers = {
    "Content-Type": contentTypes[extname(path)], "Cache-Control": cacheControl,
    "Accept-Ranges": "bytes", "Content-Length": size,
  };
  let range;
  if (request.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${size}` });
      return response.end();
    }
    range = { start, end };
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    headers["Content-Length"] = end - start + 1;
  }
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === "HEAD") return response.end();
  const source = createReadStream(path, range);
  source.on("error", () => response.destroy());
  response.on("close", () => source.destroy());
  source.pipe(response);
}

async function createProposalServer({
  directory, origin, verifyToken, now = Date.now, storageLimit = 10_000_000_000,
  trustedProxy = false, requestsPerMinute = 120,
}) {
  const media = join(directory, "media");
  const staging = join(directory, "uploads");
  await mkdir(media, { recursive: true, mode: 0o700 });
  await mkdir(staging, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, "proposals.sqlite"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, salt TEXT NOT NULL, proof TEXT NOT NULL,
      film TEXT NOT NULL, photos TEXT NOT NULL, audio INTEGER NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, bytes INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS proposals_owner ON proposals(owner);
    CREATE INDEX IF NOT EXISTS proposals_expiry ON proposals(expires_at);
  `);
  const get = db.prepare("SELECT * FROM proposals WHERE id = ?");
  const erase = db.prepare("DELETE FROM proposals WHERE id = ?");
  const active = db.prepare("SELECT id, film, created_at, expires_at FROM proposals WHERE owner = ? AND expires_at > ? ORDER BY created_at DESC");
  const expired = db.prepare("SELECT id FROM proposals WHERE expires_at <= ?");
  const insert = db.prepare(`
    INSERT INTO proposals
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM proposals WHERE owner = ? AND expires_at > ?)
  `);
  const usage = db.prepare("SELECT COALESCE(SUM(bytes), 0) AS bytes, COUNT(*) AS count FROM proposals");
  const ownerActive = db.prepare("SELECT 1 FROM proposals WHERE owner = ? AND expires_at > ? LIMIT 1");
  const expire = db.prepare("UPDATE proposals SET expires_at = ? WHERE id = ?");
  const sessions = new Map();
  const attempts = new Map();
  const uploading = new Set();
  const uploadPeers = new Set();
  let passwordChecks = 0;
  let tokenChecks = 0;

  function clientAddress(request) {
    const forwarded = request.headers["x-real-ip"];
    return trustedProxy && typeof forwarded === "string" && isIP(forwarded)
      ? forwarded
      : request.socket.remoteAddress;
  }

  function maintainTokens() {
    const time = now();
    for (const [token, session] of sessions) if (session.until <= time) sessions.delete(token);
    for (const [key, attempt] of attempts) if (attempt.until <= time) attempts.delete(key);
  }

  async function removeProposal(id) {
    expire.run(now(), id);
    await rm(join(media, id), { recursive: true, force: true });
    erase.run(id);
    for (const [token, session] of sessions) if (session.id === id) sessions.delete(token);
  }

  async function cleanup() {
    maintainTokens();
    const stale = expired.all(now());
    for (const { id } of stale) await removeProposal(id);
    if (stale.length) db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  // A restarted process owns this private directory. Recover uploads that were
  // interrupted before their SQLite commit.
  for (const entry of await readdir(staging)) {
    if (entry.startsWith("upload-")) await rm(join(staging, entry), { recursive: true, force: true });
  }
  for (const entry of await readdir(media)) {
    if (tokenPattern.test(entry) && !get.get(entry)) await rm(join(media, entry), { recursive: true, force: true });
  }
  await cleanup();

  const timer = setInterval(() => cleanup().catch((error) => console.error("Proposal cleanup:", error.message)), 15 * 60_000);
  timer.unref();
  const tokenTimer = setInterval(maintainTokens, 30_000);
  tokenTimer.unref();

  function summary(row) {
    return { id: row.id, url: `${origin}/her/${row.id}`, to: JSON.parse(row.film).to,
      createdAt: new Date(row.created_at).toISOString(), expiresAt: new Date(row.expires_at).toISOString() };
  }

  async function creator(request) {
    const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? "");
    if (match && match[1].length <= 8000) {
      if (tokenChecks >= 12) throw new RequestError(429, "Sign-in verification is busy. Try again shortly.");
      tokenChecks++;
      try {
        const decoded = await verifyToken(match[1]).catch(() => null);
        if (decoded?.uid && decoded.firebase?.sign_in_provider === "google.com" && decoded.email_verified === true)
          return decoded.uid;
      } finally {
        tokenChecks--;
      }
    }
    throw new RequestError(401, "Sign in with Google to manage proposals.");
  }

  function activeLinkError() {
    return new RequestError(409, "You already have an active link. Delete it in My proposals to create a new one.");
  }

  function checkStorage(bytes = 0) {
    const used = usage.get();
    if (used.count >= maxProposals || used.bytes + bytes >= storageLimit)
      throw new RequestError(507, "Proposal storage is full. Try again later.");
  }

  async function publish(request, response, owner) {
    const peer = clientAddress(request);
    if (ownerActive.get(owner, now())) throw activeLinkError();
    if (uploading.has(owner) || uploadPeers.has(peer) || uploading.size >= 2)
      throw new RequestError(429, "Another upload is in progress. Try again shortly.");
    if (Number(request.headers["content-length"]) > MEDIA_LIMIT + 512 * 1024)
      throw new RequestError(413, "Keep the photos and audio under 100 MB combined.");
    checkStorage();
    uploading.add(owner);
    uploadPeers.add(peer);
    const abort = new AbortController();
    const cancel = () => abort.abort();
    response.once("close", cancel);
    let temporary;
    let destination;
    let committed = false;
    try {
      const disk = await statfs(staging);
      if (disk.bavail * disk.bsize < storageReserve + 2 * MEDIA_LIMIT)
        throw new RequestError(507, "Proposal storage is temporarily unavailable. Try again later.");
      const workspace = await mkdtemp(join(staging, "upload-"));
      temporary = workspace;
      const uploadPath = join(workspace, "files");
      const upload = await receiveFilm(request, uploadPath, abort.signal);
      if (response.destroyed) return;
      const salt = randomBytes(16).toString("hex");
      const proof = (await passwordHash(upload.password, salt, 64)).toString("hex");
      if (response.destroyed) return;
      checkStorage(upload.bytes);
      let id;
      do {
        id = Array.from({ length: tokenLength }, () => alphabet[randomInt(alphabet.length)]).join("");
      } while (get.get(id));
      const created = now();
      const row = { id, film: JSON.stringify(upload.film), created_at: created, expires_at: created + retention };
      const target = join(media, id);
      await mkdir(target, { mode: 0o700 });
      destination = target;
      await rename(uploadPath, destination);
      if (response.destroyed) return;
      // Check capacity again after the async rename, immediately before the commit.
      checkStorage(upload.bytes);
      const result = insert.run(id, owner, salt, proof, row.film, JSON.stringify(upload.photos), Number(upload.hasAudio), created, row.expires_at, upload.bytes, owner, created);
      if (!result.changes) throw activeLinkError();
      committed = true;
      json(response, 201, summary(row));
    } finally {
      response.off("close", cancel);
      if (temporary) await rm(temporary, { recursive: true, force: true }).catch(console.error);
      if (destination && !committed) await rm(destination, { recursive: true, force: true }).catch(console.error);
      uploading.delete(owner);
      uploadPeers.delete(peer);
    }
  }

  function attempt(key, limit, windowMs = 5 * 60_000) {
    const time = now();
    const current = attempts.get(key);
    if (current?.until > time && current.count >= limit) {
      const error = new RequestError(429, "Too many requests. Try again shortly.");
      error.retryAfter = Math.ceil((current.until - time) / 1000);
      throw error;
    }
    if (current?.until > time) current.count++;
    else {
      if (!current && attempts.size >= 10_000) throw new RequestError(429, "Busy right now. Try again shortly.");
      attempts.set(key, { count: 1, until: time + windowMs });
    }
  }

  async function unlock(request, response, row) {
    const password = (await jsonBody(request))?.password;
    checkPassword(password);
    const peer = clientAddress(request);
    const key = `peer:${peer}:${row.id}`;
    if (passwordChecks >= 4) throw new RequestError(429, "Busy right now. Try again shortly.");
    attempt(key, 8);
    attempt(`proposal:${row.id}`, 60);
    passwordChecks++;
    let proof;
    try {
      proof = await passwordHash(password, row.salt, 64);
    } finally {
      passwordChecks--;
    }
    if (!timingSafeEqual(proof, Buffer.from(row.proof, "hex"))) throw new RequestError(403, "That password doesn’t match.");
    const latest = get.get(row.id);
    if (!latest || latest.expires_at <= now()) throw new RequestError(404, "This proposal has expired or is unavailable.");
    attempts.delete(key);
    if (sessions.size >= 5000) throw new RequestError(429, "Busy right now. Try again shortly.");
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, { id: row.id, until: Math.min(now() + cookieLifetime, row.expires_at) });
    const path = `/her/api/proposals/${row.id}`;
    const secure = origin.startsWith("https:") ? "; Secure" : "";
    response.setHeader("Set-Cookie", `her_access=${token}; Path=${path}/media/; HttpOnly; SameSite=Strict; Max-Age=3600${secure}`);
    json(response, 200, { film: JSON.parse(row.film), expiresAt: summary(row).expiresAt,
      audioUrl: row.audio ? `${path}/media/soundtrack.mp3` : null,
      photoUrls: JSON.parse(row.photos).map((name) => `${path}/media/${name}`) });
  }

  async function serveMedia(request, response, row, name) {
    const token = /(?:^|;\s*)her_access=([A-Za-z0-9_-]+)(?:;|$)/.exec(request.headers.cookie ?? "")?.[1];
    const session = sessions.get(token);
    if (session?.id !== row.id || session.until <= now()) throw new RequestError(401, "Enter the proposal password again.");
    if (name === "soundtrack.mp3" ? !row.audio : !JSON.parse(row.photos).includes(name))
      throw new RequestError(404, "This file is unavailable.");
    await sendFile(request, response, join(media, row.id, name), "private, no-store");
  }

  async function route(request, response) {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    const { pathname } = new URL(request.url, origin);
    const method = request.method;
    const api = apiPattern.exec(pathname);
    if (api) {
      attempt("api:global", 60, 1000);
      attempt(`api:${clientAddress(request)}`, requestsPerMinute, 60_000);
      if (["POST", "DELETE"].includes(method) && request.headers.origin !== origin)
        throw new RequestError(403, "Open the proposal from her. to continue.");
      const [, id, action, file] = api;
      if (!id && method === "POST") return publish(request, response, await creator(request));
      if (!id && method === "GET") return json(response, 200, active.all(await creator(request), now()).map(summary));
      const row = id && get.get(id);
      if (!row || row.expires_at <= now()) throw new RequestError(404, "This proposal has expired or is unavailable.");
      if (action === "unlock" && method === "POST") return unlock(request, response, row);
      if (file && ["GET", "HEAD"].includes(method)) return serveMedia(request, response, row, file);
      if (!action && method === "DELETE") {
        if (row.owner !== await creator(request)) throw new RequestError(404, "This proposal is unavailable.");
        await removeProposal(id);
        return json(response, 200, { deleted: true });
      }
    }
    if (["GET", "HEAD"].includes(method)) {
      if (pathname === "/her" || trailingSlash.test(pathname)) {
        response.writeHead(308, { Location: pathname === "/her" ? "/her/" : pathname.slice(0, -1) });
        return response.end();
      }
      const asset = pathname.slice("/her/".length);
      if (pathname.startsWith("/her/") && (staticFiles.has(asset) || !asset || tokenPattern.test(asset))) {
        const shell = asset === "" || asset === "index.html" || tokenPattern.test(asset);
        if (tokenPattern.test(asset)) response.setHeader("X-Robots-Tag", "noindex, nofollow");
        return sendFile(request, response, join(home, shell ? "index.html" : asset), "no-cache");
      }
      if (pathname === "/her/build/proposal-client.js")
        return sendFile(request, response, join(home, "build", "proposal-client.js"), "no-cache");
    }
    throw new RequestError(404, "This page is unavailable.");
  }

  const server = createServer({ requestTimeout: 120_000, headersTimeout: 15_000,
    connectionsCheckingInterval: 5000, maxHeaderSize: 12_288 }, (request, response) => {
    route(request, response).catch((error) => {
      if (response.destroyed) return;
      if (response.headersSent) return response.destroy();
      if (error instanceof RequestError) {
        if (error.status === 429) response.setHeader("Retry-After", error.retryAfter ?? 10);
        if (!request.complete) response.setHeader("Connection", "close");
        return json(response, error.status, { error: error.message });
      }
      if (error.code === "ENOENT") return json(response, 404, { error: "This file is unavailable." });
      console.error("Proposal request:", error.message);
      json(response, 500, { error: "The proposal server had a problem. Try again." });
    });
  });
  server.maxConnections = 128;
  server.on("close", () => { clearInterval(timer); clearInterval(tokenTimer); db.close(); });
  return { server, cleanup };
}

async function start() {
  process.umask(0o077);
  const port = Number(process.env.HER_PORT || 8787);
  const origin = new URL(process.env.HER_ORIGIN || `http://localhost:${port}`).origin;
  const firebase = initializeApp({ projectId: "lanofgajanan-her" });
  const { server } = await createProposalServer({
    directory: resolve(process.env.HER_DATA_DIR || ".proposal-data"), origin,
    trustedProxy: process.env.HER_TRUST_PROXY === "1",
    verifyToken: (token) => getAuth(firebase).verifyIdToken(token),
  });
  server.listen(port, process.env.HER_BIND || "127.0.0.1", () => console.log(`her. proposal server listening on ${port}`));
}

if (require.main === module) start().catch((error) => { console.error(error); process.exitCode = 1; });

module.exports = { createProposalServer };
