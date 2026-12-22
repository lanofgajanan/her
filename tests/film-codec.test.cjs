const test = require("node:test");
const assert = require("node:assert/strict");

require("../film-codec.js");

const { packTones, unpackTones, encodeFilm, decodeFilm } = globalThis;

test("packTones and unpackTones round-trip odd lengths and boundary tones", () => {
  const tones = Uint8Array.from([0, 15, 7]);
  assert.deepEqual(unpackTones(packTones(tones), tones.length), tones);
});

test("packTones rejects tones above 15", () => {
  assert.throws(() => packTones(Uint8Array.from([16])));
});

test("unpackTones rejects a malformed packed length", () => {
  assert.throws(() => unpackTones("AA", 3));
});

test("encodeFilm and decodeFilm round-trip Unicode and tones", async () => {
  const data = {
    title: "映画 🎬",
    tones: packTones(Uint8Array.from([0, 15, 3])),
  };
  assert.deepEqual(await decodeFilm(await encodeFilm(data)), data);
});

test("decodeFilm rejects malformed and oversized tokens", async () => {
  await assert.rejects(decodeFilm("v1.!"));
  await assert.rejects(decodeFilm("x".repeat(64001)));
});

test("encodeFilm rejects oversized JSON", async () => {
  await assert.rejects(encodeFilm({ text: "x".repeat(128 * 1024) }));
});

test("decodeFilm bounds expansion before parsing JSON", async () => {
  const { deflateSync } = require("node:zlib");
  const oversized = JSON.stringify({ text: "x".repeat(200000) });
  const token = "v1." + deflateSync(oversized).toString("base64url");
  await assert.rejects(decodeFilm(token), RangeError);
});
