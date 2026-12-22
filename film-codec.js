(function (global) {
  "use strict";

  const VERSION_PREFIX = "v1.";
  const MAX_TOKEN_CHARS = 64000;
  const MAX_DECOMPRESSED_BYTES = 128 * 1024; // 128 KiB
  const DECOMPRESS_FEED_BYTES = 512;

  function isJsonObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function bytesToBase64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary)
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  }

  function base64UrlToBytes(str) {
    if (!/^[A-Za-z0-9_-]*$/.test(str)) throw SyntaxError("Invalid base64url");
    const binary = atob(str.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    if (bytesToBase64Url(bytes) !== str)
      throw SyntaxError("Invalid trailing bits");
    return bytes;
  }

  // Bound the expanded data before parsing JSON, even for an untrusted link.
  async function deflateDecompressBounded(compressed, maxBytes) {
    let offset = 0;
    const input = new ReadableStream({
      pull(controller) {
        if (offset >= compressed.length) return controller.close();
        controller.enqueue(
          compressed.subarray(offset, offset + DECOMPRESS_FEED_BYTES),
        );
        offset += DECOMPRESS_FEED_BYTES;
      },
    });
    const reader = input
      .pipeThrough(new DecompressionStream("deflate"))
      .getReader();
    const bytes = new Uint8Array(maxBytes);
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) return bytes.subarray(0, total);
      if (total + value.length > maxBytes) {
        await reader.cancel();
        throw RangeError("Film too large");
      }
      bytes.set(value, total);
      total += value.length;
    }
  }

  async function encodeFilm(data) {
    if (!isJsonObject(data)) {
      throw new TypeError("Film data must be a top-level JSON object");
    }

    const json = JSON.stringify(data);
    if (typeof json !== "string" || json[0] !== "{") {
      throw new TypeError(
        "Film data must serialize to a top-level JSON object",
      );
    }

    const utf8 = new TextEncoder().encode(json);
    if (utf8.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new RangeError(
        "Serialized film exceeds " + MAX_DECOMPRESSED_BYTES + " byte limit",
      );
    }

    const stream = new Blob([utf8])
      .stream()
      .pipeThrough(new CompressionStream("deflate"));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    const token = VERSION_PREFIX + bytesToBase64Url(compressed);
    if (token.length > MAX_TOKEN_CHARS) {
      throw new RangeError(
        "Encoded token exceeds " + MAX_TOKEN_CHARS + " character limit",
      );
    }

    return token;
  }

  async function decodeFilm(token) {
    if (typeof token !== "string") {
      throw new TypeError("Token must be a string");
    }
    if (token.length === 0) {
      throw new SyntaxError("Token is empty");
    }
    if (token.length > MAX_TOKEN_CHARS) {
      throw new RangeError(
        "Token exceeds " + MAX_TOKEN_CHARS + " character limit",
      );
    }
    if (!token.startsWith(VERSION_PREFIX)) {
      throw new SyntaxError("Invalid or unsupported token version prefix");
    }

    const payload = token.slice(VERSION_PREFIX.length);
    if (payload.length === 0) {
      throw new SyntaxError("Token payload is empty");
    }

    const compressed = base64UrlToBytes(payload);
    const utf8 = await deflateDecompressBounded(
      compressed,
      MAX_DECOMPRESSED_BYTES,
    );

    const json = new TextDecoder("utf-8", { fatal: true }).decode(utf8);
    const data = JSON.parse(json);
    if (!isJsonObject(data)) {
      throw new TypeError("Decoded film data must be a top-level JSON object");
    }

    return data;
  }

  function packTones(levels) {
    if (!(levels instanceof Uint8Array)) {
      throw new TypeError("Tone levels must be a Uint8Array");
    }

    const len = levels.length;
    for (let i = 0; i < len; i++) {
      if (levels[i] > 15) {
        throw new RangeError("Tone value out of 0..15 range at index " + i);
      }
    }

    const byteLen = Math.ceil(len / 2);
    const packed = new Uint8Array(byteLen);
    for (let i = 0, j = 0; i < len; i += 2, j++) {
      const hi = levels[i];
      const lo = i + 1 < len ? levels[i + 1] : 0;
      packed[j] = (hi << 4) | lo;
    }

    return bytesToBase64Url(packed);
  }

  function unpackTones(str, length) {
    if (typeof str !== "string") {
      throw new TypeError("Packed tones must be a string");
    }
    if (!Number.isSafeInteger(length) || length < 0) {
      throw new RangeError("Tone length must be a non-negative safe integer");
    }

    const expectedBytes = Math.ceil(length / 2);
    const rem = expectedBytes % 3;
    const expectedChars =
      ((expectedBytes - rem) / 3) * 4 + (rem === 0 ? 0 : rem + 1);
    if (str.length !== expectedChars) {
      throw new RangeError("Packed tone string length does not match length");
    }

    const packed = base64UrlToBytes(str);
    if (length % 2 === 1 && (packed[expectedBytes - 1] & 0x0f) !== 0) {
      throw new SyntaxError("Non-zero padding nibble in packed tones");
    }

    const out = new Uint8Array(length);
    for (let i = 0, j = 0; j < packed.length; j++) {
      const b = packed[j];
      out[i++] = b >> 4;
      if (i < length) {
        out[i++] = b & 0x0f;
      }
    }

    return out;
  }

  global.encodeFilm = encodeFilm;
  global.decodeFilm = decodeFilm;
  global.packTones = packTones;
  global.unpackTones = unpackTones;
})(globalThis);
