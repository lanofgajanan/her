const assert = require("node:assert/strict");
const { mkdtemp, readdir, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");
const { createProposalServer } = require("../server/index.cjs");

const day = 86_400_000;
const origin = "http://localhost";
const password = "test passphrase";
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]);
const owner = { Origin: origin, Authorization: "Bearer creator" };
const other = { Origin: origin, Authorization: "Bearer someone-else" };
const mockFilm = {
  to: "Sky", from: "River", note: "The test film", question: "Go stargazing?",
  duration: 15, ratio: "story", offset: 0, music: true, stars: true, light: false,
  sky: "dusk", edge: "square", paper: "#102030", ink: "#ffdddd", accent: "#ffccee", font: "Georgia, serif",
  photos: ["A".repeat(4608)], cues: [[0, "Look up"]],
};

function upload(film = mockFilm, audio) {
  const form = new FormData();
  form.set("film", JSON.stringify(film));
  form.set("password", password);
  form.append("photo", new Blob([jpeg], { type: "image/jpeg" }), "test.jpg");
  if (audio) form.append("audio", new Blob([audio], { type: "audio/wav" }), "test.wav");
  return form;
}

function unlock(proposal, value = password) {
  return fetch(proposal + "/unlock", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ password: value }),
  });
}

test("proposals are private, owned, short, and deleted after 100 days", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "her-test-"));
  const created = 1_800_000_000_000;
  let clock = created;
  const { server, cleanup } = await createProposalServer({
    directory, origin, now: () => clock,
    async verifyToken(uid) { return { uid, email_verified: true, firebase: { sign_in_provider: "google.com" } }; },
  });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = base + "/her/api/proposals";
  const post = (headers, body = upload()) => fetch(api, { method: "POST", headers, body });

  assert.equal((await post({ Origin: origin })).status, 401);
  assert.equal((await post(owner, upload({ ...mockFilm, to: "  " }))).status, 400);
  assert.equal((await post(owner, upload({ ...mockFilm, from: "" }))).status, 400);
  const simultaneous = await Promise.all([post(owner), post(owner)]);
  const statuses = simultaneous.map((response) => response.status);
  assert.equal(statuses.filter((status) => status === 201).length, 1);
  assert.ok(statuses.some((status) => status === 409 || status === 429));
  const published = simultaneous.find((response) => response.status === 201);
  assert.equal((await post(owner)).status, 409);
  const row = await published.json();
  assert.match(row.url, /^http:\/\/localhost\/her\/[A-Za-z0-9]{7}$/);
  assert.equal(Date.parse(row.expiresAt), created + 100 * day);
  const proposal = api + "/" + row.id;
  const shell = await fetch(base + "/her/" + row.id);
  assert.equal(shell.status, 200);
  assert.equal(shell.headers.get("x-robots-tag"), "noindex, nofollow");
  const html = await shell.text();
  for (const [, asset] of html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"?]+)/g)) {
    if (asset.startsWith("build/")) continue;
    const source = await fetch(base + "/her/" + asset, { method: "HEAD" });
    assert.equal(source.status, 200, `${asset} must be available on short proposal pages`);
  }
  assert.equal((await fetch(base + "/her/aB01234567")).headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal((await fetch(api)).status, 401);
  assert.deepEqual(await (await fetch(api, { headers: owner })).json(), [row]);
  assert.deepEqual(await (await fetch(api, { headers: other })).json(), []);
  assert.equal((await fetch(proposal, { method: "DELETE", headers: other })).status, 404);
  const media = proposal + "/media/photo-1.jpg";
  assert.equal((await fetch(media)).status, 401);
  assert.equal((await unlock(proposal, "wrong passphrase")).status, 403);
  const unlocked = await unlock(proposal);
  assert.equal(unlocked.status, 200);
  assert.match(unlocked.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  const cookie = unlocked.headers.get("set-cookie").split(";")[0];
  assert.deepEqual((await unlocked.json()).film, mockFilm);
  const image = await fetch(media, { headers: { Cookie: cookie, Range: "bytes=0-2" } });
  assert.equal(image.status, 206);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), jpeg.subarray(0, 3));

  const ffmpeg = spawnSync("ffmpeg", ["-version"]);
  if (ffmpeg.status === 0) {
    const fixture = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-f", "wav", "pipe:1"]);
    assert.equal(fixture.status, 0);
    const withAudio = await post(other, upload({ ...mockFilm, offset: 1 }, fixture.stdout));
    assert.equal(withAudio.status, 201);
    const audioRow = await withAudio.json();
    const audioProposal = api + "/" + audioRow.id;
    const access = await unlock(audioProposal);
    const gift = await access.json();
    assert.equal(gift.film.offset, 0);
    const sound = await fetch(base + gift.audioUrl, { headers: { Cookie: access.headers.get("set-cookie").split(";")[0] } });
    assert.equal(sound.headers.get("content-type"), "audio/mpeg");
    assert.ok((await sound.arrayBuffer()).byteLength > 1000);
    assert.equal((await fetch(audioProposal, { method: "DELETE", headers: other })).status, 200);
    assert.equal((await unlock(audioProposal)).status, 404);
    assert.equal((await post(other)).status, 201);
  } else {
    t.diagnostic("FFmpeg unavailable. Audio round-trip requires a separate FFmpeg-enabled run.");
  }

  clock += 100 * day;
  assert.equal((await unlock(proposal)).status, 404);
  await cleanup();
  assert.deepEqual(await readdir(join(directory, "media")), []);
  assert.deepEqual(await (await fetch(api, { headers: owner })).json(), []);
  assert.equal((await post(owner)).status, 201);
});

test("API enforces a bounded request window and ignores untrusted proxy headers", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "her-rate-test-"));
  let clock = 1_800_000_000_000;
  const { server } = await createProposalServer({
    directory, origin, now: () => clock, requestsPerMinute: 2,
    async verifyToken() { return null; },
  });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const api = `http://127.0.0.1:${server.address().port}/her/api/proposals`;
  assert.equal((await fetch(api)).status, 401);
  assert.equal((await fetch(api)).status, 401);
  const limited = await fetch(api, { headers: { "X-Real-IP": "192.0.2.1" } });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "60");
  clock += 60_000;
  assert.equal((await fetch(api)).status, 401);
});
