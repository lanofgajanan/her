// Record only the film canvas and the selected track. No camera or mic access.
async function recordFilm({
  canvas,
  drawFrame,
  duration,
  audioUrl,
  offset,
  signal,
  onProgress,
}) {
  if (!window.MediaRecorder || !canvas.captureStream)
    throw Error(
      "Video recording is unavailable in this browser. Create a link instead.",
    );

  const formats = [
    audioUrl
      ? "video/mp4;codecs=avc1.42E01F,mp4a.40.2"
      : "video/mp4;codecs=avc1.42E01F",
    audioUrl ? "video/webm;codecs=vp8,opus" : "video/webm;codecs=vp8",
    "video/mp4",
    "video/webm",
  ].filter((type) => MediaRecorder.isTypeSupported(type));
  const stream = canvas.captureStream(30);
  let audio, source, gain, recorder, frame;
  const chunks = [];
  try {
    if (audioUrl) {
      try {
        audio = new AudioContext();
        await audio.resume();
        const response = await fetch(audioUrl, { signal });
        const buffer = await audio.decodeAudioData(
          await response.arrayBuffer(),
        );
        signal.throwIfAborted();
        const destination = audio.createMediaStreamDestination();
        source = audio.createBufferSource();
        source.buffer = buffer;
        gain = audio.createGain();
        source.connect(gain).connect(destination);
        stream.addTrack(destination.stream.getAudioTracks()[0]);
      } catch {
        throw Error(
          "Couldn’t record the soundtrack. Try an MP3 or turn sound off.",
        );
      }
    }
    signal.throwIfAborted();
    drawFrame(0);
    for (const mimeType of formats) {
      try {
        recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 5000000,
        });
        recorder.start();
        break;
      } catch {
        recorder = null;
      }
    }
    if (!recorder)
      throw Error("Video recording is unavailable here. Try making a link.");
    return await new Promise((resolve, reject) => {
      const started = performance.now();
      const abort = () => reject(signal.reason);
      const visible = () => {
        if (document.hidden)
          reject(
            Error("Recording stopped. Keep this tab visible and try again."),
          );
      };
      signal.addEventListener("abort", abort, { once: true });
      document.addEventListener("visibilitychange", visible);
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () =>
        reject(Error("Recording failed. Try a shorter film or create a link."));
      recorder.onstop = () => {
        signal.removeEventListener("abort", abort);
        document.removeEventListener("visibilitychange", visible);
        if (!chunks.length)
          return reject(Error("No video was recorded. Try a link instead."));
        const type = recorder.mimeType.split(";")[0];
        resolve({
          blob: new Blob(chunks, { type }),
          extension: type === "video/mp4" ? "mp4" : "webm",
        });
      };
      visible();
      if (source) {
        const now = audio.currentTime;
        const end = now + Math.min(duration, source.buffer.duration - offset);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + 0.28);
        gain.gain.setValueAtTime(1, Math.max(now + 0.28, end - 1.3));
        gain.gain.linearRampToValueAtTime(0, Math.max(now + 0.3, end));
        source.start(now, offset, duration);
      }
      let last = -100;
      function tick(now) {
        try {
          const t = Math.min(duration, Math.max(0, (now - started) / 1000));
          if (now - last >= 30 || t === duration) {
            drawFrame(t);
            onProgress(t / duration);
            last = now;
          }
          if (t === duration) recorder.stop();
          else frame = requestAnimationFrame(tick);
        } catch (e) {
          reject(e);
        }
      }
      tick(started);
    });
  } finally {
    cancelAnimationFrame(frame);
    if (recorder?.state === "recording") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    if (audio) await audio.close();
  }
}
