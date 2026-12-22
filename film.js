(() => {
  const studio = $("studio"),
    canvas = $("film"),
    form = $("letter");
  const viewer = document.documentElement.classList.contains("watching");
  const proposalId = herProposalCode;
  const audio = new Audio();
  const status = (message) => {
    const out = $("filmStatus");
    const empty = !out.textContent;
    out.textContent = message;
    if (empty && message && studio.open)
      out.scrollIntoView({ block: "nearest" });
  };
  let data,
    paint,
    layers = [],
    pictures = [],
    sourcePhoto,
    receivedAudio;
  let customizedEdges = false;
  let position = 0,
    frame,
    playing = false,
    recording,
    publishing,
    revision = 0;
  const fonts = Promise.all([
    document.fonts.load("40px Caveat"),
    document.fonts.load("40px Cormorant"),
  ]);

  function validate(d) {
    const string = (v, n) => typeof v === "string" && v.length <= n;
    if (
      !Object.hasOwn(filmFormats, d.ratio) ||
      typeof d.ratio !== "string" ||
      typeof d.sky !== "string" ||
      !Object.hasOwn(skies, d.sky) ||
      (d.edge !== undefined && !["round", "square"].includes(d.edge)) ||
      !Array.from($("font").options).some((o) => o.value === d.font) ||
      ![d.paper, d.ink, d.accent].every(
        (v) => string(v, 7) && /^#[\da-f]{6}$/i.test(v),
      ) ||
      ![d.stars, d.light, d.music].every((v) => typeof v === "boolean") ||
      ![15, 30, 60].includes(d.duration) ||
      !Number.isFinite(d.offset) ||
      d.offset < 0 ||
      d.offset > 86400 ||
      !string(d.to, 32) ||
      !string(d.from, 32) ||
      !string(d.note, 160) ||
      !string(d.question, 100) ||
      !d.question.trim() ||
      !Array.isArray(d.photos) ||
      d.photos.length < 1 ||
      d.photos.length > 6 ||
      !Array.isArray(d.cues) ||
      d.cues.length > 300 ||
      !d.cues.every(
        (item) =>
          Array.isArray(item) &&
          item.length === 2 &&
          Number.isFinite(item[0]) &&
          item[0] >= 0 &&
          item[0] <= d.duration &&
          string(item[1], 500),
      )
    )
      throw Error("Invalid film");
  }
  function showTime(t) {
    position = Math.min(data.duration, t);
    const caption = paint(position);
    if (canvas.getAttribute("aria-label") !== caption)
      canvas.setAttribute("aria-label", caption);
    $("scrub").value = position;
    $("filmTime").textContent = stamp(position) + " / " + stamp(data.duration);
  }
  function pause() {
    cancelAnimationFrame(frame);
    playing = false;
    audio.pause();
    icon($("preview"), "play", "Play film");
  }
  function play() {
    if (recording || publishing) return;
    if (playing) return pause();
    if (position >= data.duration) showTime(0);
    playing = true;
    $("answer").hidden = true;
    icon($("preview"), "pause", "Pause film");
    const start = performance.now() - position * 1000;
    if (data.music) {
      const src = viewer ? receivedAudio || demoUrl : audioUrl || demoUrl;
      if (audio.getAttribute("src") !== src) audio.src = src;
      audio.currentTime = data.offset + position;
      audio.volume = 0.95;
      audio.play().catch((e) => {
        if (e.name === "AbortError") return;
        if (!viewer) status("Playing without audio. Check the selected file.");
      });
    }
    function tick(now) {
      if (!playing) return;
      const t = Math.max(0, (now - start) / 1000);
      showTime(t);
      if (data.music)
        audio.volume = 0.95 * clampMotion((data.duration - t) / 1.3);
      if (position >= data.duration) {
        pause();
        if (viewer) {
          $("answer").hidden = false;
        }
      } else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  $("preview").onclick = play;
  $("scrub").oninput = () => {
    pause();
    showTime(+$("scrub").value);
    if (viewer) $("answer").hidden = position < data.duration;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  function collect() {
    const seconds = +$("length").value;
    $("offset").max = Math.max(0, duration() - seconds);
    const offset = +$("offset").value;
    $("startStamp").textContent = stamp(offset);
    $("songHint").textContent =
      audioUrl && $("music").checked
        ? "The selected part of your track will play in the shared film."
        : "";
    const cues = [];
    if ($("includeLyrics").checked) {
      for (const [i, line] of lines.entries()) {
        const at =
          (timed ? line.time : (duration() * i) / lines.length) - offset;
        if (at >= seconds) break;
        if (at <= 0) cues.length = 0;
        cues.push([Math.round(Math.max(0, at) * 1000) / 1000, line.text]);
      }
    }
    return {
      to: $("recipient").value.trim(),
      from: $("sender").value.trim(),
      note: $("note").value.trim(),
      question: $("question").value.trim(),
      duration: seconds,
      ratio: $("ratio").value,
      offset,
      music: $("music").checked,
      cues,
      photos: pictures.map((picture) => picture.tones),
      edge: $("filmEdge").value,
      light: document.body.classList.contains("lightPaper"),
      sky: selectedSky(),
      stars: $("stars").checked,
      paper: $("paper").value,
      ink: $("ink").value,
      accent: $("highlight").value,
      font: $("font").value,
    };
  }
  function edit(t = 0) {
    pause();
    revision++;
    $("linkResult").hidden = true;
    status("");
    data = collect();
    $("scrub").max = data.duration;
    paint = createFilmPainter(canvas, data, layers);
    showTime(t);
  }
  form.onsubmit = (e) => e.preventDefault();
  form.oninput = (e) => {
    if (e.target.id === "album") return;
    if (e.target.id === "filmEdge" || e.target.id === "filmSoftness") {
      customizedEdges = true;
      refreshStrip();
      return;
    }
    const end = ["question", "sender"].includes(e.target.id);
    edit(end ? +$("length").value : 0);
  };
  for (const id of ["question", "sender", "recipient", "note"]) {
    $(id).onfocus = () => {
      pause();
      showTime(id === "question" || id === "sender" ? data.duration : 0);
    };
  }

  function refreshStrip() {
    $("strip").replaceChildren();
    $("photoCount").textContent = pictures.length + " / 6";
    const edge = $("filmEdge").value;
    const softness = +$("filmSoftness").value / 100;
    layers = pictures.map((p, i) => {
      p.tones = filmPortrait(p.samples, edge, softness);
      const layer = portraitLayer(
        p.tones,
        document.body.classList.contains("lightPaper"),
      );
      const b = document.createElement("button");
      b.type = "button";
      if (pictures.length > 1) {
        icon(b, "close", "Remove portrait " + (i + 1));
        b.onclick = () => {
          pictures.splice(i, 1);
          refreshStrip();
        };
      } else {
        b.setAttribute("aria-label", "Replace portrait");
        b.onclick = () => choose(true);
      }
      const thumbnail = document.createElement("canvas");
      thumbnail.width = thumbnail.height = 110;
      const ctx = thumbnail.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = $("paper").value;
      ctx.fillRect(0, 0, 110, 110);
      ctx.drawImage(layer, 0, 0, 110, 110);
      b.append(thumbnail);
      $("strip").append(b);
      return layer;
    });
    if (pictures.length < 6) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "addPhoto";
      if (pictures.length < 4) add.textContent = "Add photos";
      icon(add, "plus", "Add photos");
      add.onclick = () => choose(false);
      $("strip").append(add);
    }
    edit();
  }
  let replace = false;
  function preparePicture(image, frame, includePhoto) {
    const samples = filmPortraitSamples(image, frame);
    if (!includePhoto) return { samples };
    const resized = document.createElement("canvas");
    resized.width = resized.height = Math.min(1024, Math.max(1, Math.ceil(frame.side)));
    const context = resized.getContext("2d", { alpha: false });
    context.imageSmoothingQuality = "high";
    context.drawImage(image, frame.x, frame.y, frame.side, frame.side, 0, 0, resized.width, resized.height);
    const photo = new Promise((resolve) => resized.toBlob(resolve, "image/jpeg", 0.82));
    return { samples, photo };
  }

  function choose(single) {
    replace = single;
    $("album").multiple = !single;
    $("album").click();
  }
  $("album").onchange = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    // Never include the demo alongside someone's own uploads by accident.
    const keep =
      replace || (!imageUrl && pictures.includes(sourcePhoto))
        ? []
        : pictures.slice();
    const limit = 6 - keep.length;
    const added = [];
    const currentRevision = ++revision;
    $("linkResult").hidden = true;
    pause();
    form.inert = $("delivery").inert = true;
    status("Preparing portraits…");
    for (const file of files.slice(0, limit)) {
      const image = new Image();
      image.src = URL.createObjectURL(file);
      try {
        await image.decode();
        const side = Math.min(image.naturalWidth, image.naturalHeight);
        added.push(
          preparePicture(image, {
            side,
            x: (image.naturalWidth - side) / 2,
            y: (image.naturalHeight - side) / 2,
          }, true),
        );
      } catch {
        // Leave the previous draft intact if no image can be read.
      } finally {
        URL.revokeObjectURL(image.src);
      }
    }
    form.inert = $("delivery").inert = false;
    if (!studio.open || currentRevision !== revision || recording) return;
    if (added.length) {
      pictures = keep.concat(added);
      refreshStrip();
    }
    if (files.length > limit) status("A film holds up to six portraits.");
    else if (added.length < files.length)
      status("Some photos couldn’t be read. Try JPEG or PNG.");
  };

  async function openStudio() {
    const entry = $("proposalEntryStatus");
    entry.hidden = true;
    $("propose").disabled = $("filmExport").disabled = true;
    try {
      if (!window.herProposals) throw Error("Open gajanan.dev/her/ to create a proposal.");
      await window.herProposals.requireUser();
    } catch (error) {
      entry.textContent = error.message;
      entry.hidden = false;
      if (modal.open) modal.close();
      return;
    } finally {
      $("propose").disabled = $("filmExport").disabled = false;
    }
    modal.close();
    song.pause();
    await fonts;
    if (!photo.naturalWidth) await photo.decode();
    const next = preparePicture(photo, cropFrame(), Boolean(imageUrl));
    if (!pictures.length) pictures.push(next);
    else if (pictures.includes(sourcePhoto))
      pictures[pictures.indexOf(sourcePhoto)] = next;
    // The editor photo may have been deliberately removed from the film.
    // Never overwrite an independently added portrait on reopening the draft.
    sourcePhoto = next;
    if (!customizedEdges) {
      $("filmEdge").value = $("shape").value;
      $("filmSoftness").value = $("softness").value;
    }
    $("soundtrack").textContent = $("title").textContent;
    refreshStrip();
    studio.showModal();
    $("editor").scrollTop = 0;
  }
  $("propose").onclick = $("filmExport").onclick = openStudio;
  $("exitStudio").onclick = () => studio.close();
  studio.onclose = () => {
    pause();
    revision++;
    recording?.abort();
    publishing?.abort();
    motionFrame(performance.now());
  };
  studio.oncancel = (e) => {
    if (viewer || recording || publishing) e.preventDefault();
    recording?.abort();
    publishing?.abort();
  };
  function validLetter() {
    for (const [field, value, message] of [
      ["recipient", data.to, "Enter who the proposal is for."],
      ["sender", data.from, "Enter who the proposal is from."],
      ["question", data.question, "Write a question or a final message first."],
    ]) {
      if (!value) {
        $(field).focus();
        status(message);
        return false;
      }
    }
    return true;
  }
  $("createLink").onclick = async () => {
    if (!validLetter() || publishing || recording) return;
    const input = $("proposalPassword");
    if (input.value.length < 8 || !input.value.trim()) {
      input.focus();
      return status("Choose a password of at least 8 characters.");
    }
    pause();
    const password = input.value;
    const upload = new AbortController();
    publishing = upload;
    input.disabled = true;
    form.inert = $("delivery").inert = $("proposalAccount").inert = true;
    $("linkResult").hidden = true;
    status("Publishing your proposal…");
    const { intro, ending } = filmTiming(data);
    const first = Math.max(
      0,
      data.cues.findLastIndex(([at]) => at <= intro),
    );
    const cues = data.cues.slice(first).filter(([at]) => at < ending);
    const shared = { ...data, cues };
    try {
      validate(shared);
      const photos = await Promise.all(pictures.filter((picture) => picture.photo).map((picture) => picture.photo));
      if (photos.some((photo) => !photo)) throw Error("Couldn’t compress one of your photos. Try another image.");
      const audio = shared.music && audioUrl ? await fetch(audioUrl, { signal: upload.signal }).then((r) => r.blob()) : null;
      const { url, expiresAt } = await window.herProposals.publish({
        film: shared, password, photos, audio, signal: upload.signal,
      });
      if (upload.signal.aborted) return;
      input.value = "";
      $("filmUrl").value = url;
      $("linkResult").hidden = false;
      $("shareLink").hidden = !navigator.share;
      $("linkHint").textContent = `Share the password separately. Save the video before ${expiryDate(expiresAt)}.`;
      status("Proposal published.");
      $("linkResult").scrollIntoView({ block: "nearest" });
      $("copyLink").focus({ preventScroll: true });
    } catch (error) {
      status(upload.signal.aborted ? "Upload canceled. Check My proposals if publishing had already finished." : error.message);
    } finally {
      publishing = undefined;
      input.disabled = false;
      form.inert = $("delivery").inert = $("proposalAccount").inert = false;
    }
  };

  const expiryDate = (date) => new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

  async function showLibrary() {
    const list = $("proposalList");
    list.replaceChildren();
    $("proposalLibrary").hidden = false;
    status("Loading proposals…");
    try {
      const entries = await window.herProposals.list();
      if (!entries.length) {
        const item = document.createElement("li");
        item.textContent = "You haven’t published any active proposals.";
        list.append(item);
      }
      for (const entry of entries) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = entry.url;
        link.textContent = entry.to ? "For " + entry.to : "Open proposal";
        const expiry = document.createElement("small");
        expiry.textContent = `Expires ${expiryDate(entry.expiresAt)}`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Delete";
        remove.setAttribute("aria-label", "Delete proposal " + link.textContent);
        remove.onclick = async () => {
          if (!confirm("Delete this proposal and its media? The link will stop working.")) return;
          remove.disabled = true;
          try {
            await window.herProposals.remove(entry.id);
            await showLibrary();
          } catch (error) {
            status(error.message);
            remove.disabled = false;
          }
        };
        item.append(link, expiry, remove);
        list.append(item);
      }
      status("");
      $("proposalLibrary").scrollIntoView({ block: "nearest" });
    } catch (error) {
      status(error.message);
    }
  }

  $("myProposals").onclick = showLibrary;
  $("proposalSignOut").onclick = async () => {
    try {
      await window.herProposals.signOut();
      $("proposalList").replaceChildren();
      $("proposalLibrary").hidden = $("linkResult").hidden = true;
      $("proposalPassword").value = "";
      studio.close();
    } catch (error) {
      status(error.message);
    }
  };
  $("filmUrl").onclick = (e) => e.target.select();
  async function copyText(input, report) {
    if (!input.value.trim()) return input.focus();
    try {
      await navigator.clipboard.writeText(input.value);
      report("Copied. Paste it into your message.");
    } catch {
      input.select();
      report("Select Copy to copy the highlighted text.");
    }
  }
  async function share(payload, report) {
    try {
      await navigator.share(payload);
    } catch (e) {
      if (e.name !== "AbortError")
        report("Sharing unavailable. Use Copy instead.");
    }
  }
  $("copyLink").onclick = () => copyText($("filmUrl"), status);
  $("shareLink").onclick = () => share({ url: $("filmUrl").value }, status);
  $("cancelVideo").onclick = () => recording?.abort();
  $("makeVideo").onclick = async () => {
    if (!validLetter() || recording || publishing) return;
    pause();
    revision++;
    recording = new AbortController();
    $("linkResult").hidden = $("delivery").hidden = true;
    $("cancelVideo").hidden = false;
    form.inert = $("transport").inert = true;
    $("cancelVideo").focus();
    status("Preparing your film…");
    try {
      const { blob, extension } = await recordFilm({
        canvas,
        drawFrame: showTime,
        duration: data.duration,
        audioUrl: data.music ? audioUrl || demoUrl : null,
        offset: data.offset,
        signal: recording.signal,
        onProgress: (f) =>
          status(
            "Recording " + Math.round(f * 100) + "% · Keep this tab open.",
          ),
      });
      if (!recording.signal.aborted) {
        download(blob, "her." + extension);
        status("Your film is ready. Check your downloads.");
      }
    } catch (e) {
      status(
        recording.signal.aborted
          ? "Recording canceled."
          : e.message || "Recording failed. Try a link instead.",
      );
    } finally {
      recording = null;
      form.inert = $("transport").inert = false;
      $("cancelVideo").hidden = true;
      $("delivery").hidden = false;
      $("makeVideo").focus();
    }
  };

  const reportReply = (text) => ($("replyHint").textContent = text);
  $("copyReply").onclick = () => copyText($("reply"), reportReply);
  $("sendReply").onclick = () => {
    const text = $("reply").value.trim();
    if (!text) return $("reply").focus();
    share({ text }, reportReply);
  };
  $("watch").onclick = $("replay").onclick = () => {
    $("invitation").hidden = true;
    showTime(0);
    play();
    $("preview").focus();
  };
  $("moreProposal").onclick = () => {
    $("moreProposalNotice").hidden = false;
    $("moreProposal").setAttribute("aria-expanded", "true");
  };
  $("saveReceived").onclick = async () => {
    if (!data || recording) return;
    pause();
    const previous = position;
    const button = $("saveReceived");
    const report = $("receivedStatus");
    recording = new AbortController();
    $("transport").inert = $("replay").disabled = true;
    button.textContent = "Cancel recording";
    const start = button.onclick;
    button.onclick = () => recording?.abort();
    report.textContent = "Preparing your video…";
    try {
      const { blob, extension } = await recordFilm({
        canvas,
        drawFrame: showTime,
        duration: data.duration,
        audioUrl: data.music ? receivedAudio || demoUrl : null,
        offset: data.offset,
        signal: recording.signal,
        onProgress(fraction) {
          report.textContent = `Recording ${Math.round(fraction * 100)}% · Keep this tab open.`;
        },
      });
      if (!recording.signal.aborted) {
        download(blob, "her." + extension);
        report.textContent = "Your film is ready. Check your downloads.";
      }
    } catch (error) {
      report.textContent = recording.signal.aborted ? "Recording canceled." : error.message;
    } finally {
      recording = null;
      showTime(previous);
      $("transport").inert = $("replay").disabled = false;
      button.textContent = "Save video";
      button.onclick = start;
    }
  };

  async function loadGift(film, audio = null, expiry = null) {
    validate(film);
    await fonts;
    const portraits = film.photos.map((p) => portraitLayer(p, film.light));
    const render = createFilmPainter(canvas, film, portraits);
    data = film;
    receivedAudio = audio;
    layers = portraits;
    paint = render;
    $("scrub").max = data.duration;
    $("address").textContent = data.to ? "For " + data.to : "For you";
    const labels = [];
    if (data.from) labels.push("From " + data.from);
    if (expiry) labels.push("Save the video before " + expiryDate(expiry));
    $("watchHint").textContent = labels.join(" · ");
    $("watch").hidden = false;
    $("sendReply").hidden = !navigator.share;
    if (!navigator.share) reportReply("Copy your reply and send it in your chat.");
    $("watch").focus();
  }

  async function openGift() {
    $("invitation").hidden = false;
    $("watch").hidden = true;
    $("address").textContent = "Opening your film…";
    studio.showModal();
    if (proposalId) {
      const gate = $("unlockProposal");
      $("address").textContent = "A proposal for you";
      if (!window.herProposals) {
        $("watchHint").textContent = "Couldn’t load the proposal page. Reload to try again.";
        return;
      }
      gate.hidden = false;
      $("viewPassword").focus();
      gate.onsubmit = async (event) => {
        event.preventDefault();
        const button = $("unlockButton");
        const field = $("viewPassword");
        button.disabled = true;
        $("watchHint").textContent = "Opening your film…";
        try {
          const gift = await window.herProposals.unlock(proposalId, field.value);
          await loadGift(gift.film, gift.audioUrl, gift.expiresAt);
          field.value = "";
          gate.hidden = true;
        } catch (error) {
          $("watchHint").textContent = error.message;
          field.focus();
          field.select();
        } finally {
          button.disabled = false;
        }
      };
      return;
    }
    try {
      await loadGift(await decodeFilm(location.hash.slice(6)));
    } catch {
      $("address").textContent = "This film couldn’t open";
      $("watchHint").textContent =
        "Try the full link in a recent browser, or ask for the video.";
    }
  }
  if (viewer) openGift();
  window.addEventListener("hashchange", () => {
    if (viewer || location.hash.startsWith("#film=")) location.reload();
  });
})();
