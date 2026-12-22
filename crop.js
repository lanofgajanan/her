// All crop coordinates are in original photo pixels. The editor and ASCII
// sampler share this rectangle, including padding on very wide/tall photos.
const crop = $("crop");
function cropFrame() {
  const { naturalWidth: w, naturalHeight: h } = photo;
  const side = (Math.max(w, h) * Number($("area").value)) / 100;
  function start(size, id) {
    const center = (size * Number($(id).value)) / 100;
    return Math.min(size - side / 2, Math.max(side / 2, center)) - side / 2;
  }
  return {
    side,
    x: side >= w ? (w - side) / 2 : start(w, "x"),
    y: side >= h ? (h - side) / 2 : start(h, "y"),
  };
}
function cropView() {
  const w = photo.naturalWidth,
    h = photo.naturalHeight;
  const scale = Math.min((crop.width - 24) / w, (crop.height - 24) / h);
  return {
    scale,
    x: (crop.width - w * scale) / 2,
    y: (crop.height - h * scale) / 2,
  };
}
function paintCrop(frame) {
  const c = crop.getContext("2d"),
    view = cropView();
  const side = frame.side * view.scale;
  const x = view.x + frame.x * view.scale,
    y = view.y + frame.y * view.scale;
  c.clearRect(0, 0, crop.width, crop.height);
  c.drawImage(
    photo,
    view.x,
    view.y,
    photo.naturalWidth * view.scale,
    photo.naturalHeight * view.scale,
  );
  const path = new Path2D();
  if ($("shape").value === "square") path.roundRect(x, y, side, side, side * 0.16);
  else path.arc(x + side / 2, y + side / 2, side / 2, 0, 2 * Math.PI);
  const mask = new Path2D(path);
  mask.rect(0, 0, crop.width, crop.height);
  c.fillStyle = "#080809bc";
  c.fill(mask, "evenodd");
  c.strokeStyle = uiAccent;
  c.lineWidth = 3;
  c.stroke(path);
  const handle = grip(frame);
  c.beginPath();
  c.arc(
    view.x + handle.x * view.scale,
    view.y + handle.y * view.scale,
    11,
    0,
    2 * Math.PI,
  );
  c.fillStyle = uiAccent;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = "#111c31";
  c.stroke();
  $("areaValue").textContent = Number($("area").value) + "%";
}
function resetCrop() {
  document
    .querySelectorAll("#photo input[type=range]")
    .forEach((s) => (s.value = s.defaultValue));
  const ratio =
    Math.min(photo.width, photo.height) / Math.max(photo.width, photo.height);
  $("area").min = Math.min(5, ratio * 20);
  $("area").value = 100 * ratio;
  rasterize();
}
$("fit").onclick = () => {
  $("area").value = 100;
  $("shape").value = "square";
  $("softness").value = 14;
  $("x").value = $("y").value = 50;
  rasterize();
};
$("fill").onclick = () => {
  $("area").value =
    (100 * Math.min(photo.width, photo.height)) /
    Math.max(photo.width, photo.height);
  $("x").value = $("y").value = 50;
  rasterize();
};
$("reset").onclick = () => {
  $("shape").value = "round";
  resetCrop();
};
let cropRefresh = 0;
function refreshCrop() {
  cancelAnimationFrame(cropRefresh);
  cropRefresh = requestAnimationFrame(rasterize);
}
document
  .querySelectorAll("#photo input[type=range],#shape")
  .forEach((s) => (s.oninput = refreshCrop));
function point(e) {
  const view = cropView(),
    r = crop.getBoundingClientRect();
  return {
    x: (((e.clientX - r.left) * crop.width) / r.width - view.x) / view.scale,
    y: (((e.clientY - r.top) * crop.height) / r.height - view.y) / view.scale,
  };
}
function grip(f) {
  const r = f.side / 2;
  // Put the grip on the long axis, even for letterboxed images.
  return photo.width >= photo.height
    ? { x: f.x + f.side, y: f.y + r }
    : { x: f.x + r, y: f.y + f.side };
}
let grab;
crop.onpointerdown = (e) => {
  if (!photo.naturalWidth) return;
  const pos = point(e),
    f = cropFrame();
  const x = pos.x - f.x - f.side / 2,
    y = pos.y - f.y - f.side / 2;
  grab =
    Math.max(Math.abs(x), Math.abs(y)) < f.side / 2 ? { x, y } : { x: 0, y: 0 };
  const handle = grip(f);
  const px = (cropView().scale * crop.clientWidth) / crop.width;
  if (Math.hypot(pos.x - handle.x, pos.y - handle.y) * px < 14) {
    grab = { resize: true, x: f.x + f.side / 2, y: f.y + f.side / 2 };
  }
  crop.setPointerCapture(e.pointerId);
  crop.onpointermove(e);
};
crop.onpointermove = (e) => {
  if (!crop.hasPointerCapture(e.pointerId)) return;
  const pos = point(e);
  if (grab.resize) {
    const r = photo.width >= photo.height ? pos.x - grab.x : pos.y - grab.y;
    $("area").value = (200 * r) / Math.max(photo.width, photo.height);
    $("x").value = (100 * grab.x) / photo.width;
    $("y").value = (100 * grab.y) / photo.height;
    refreshCrop();
    return;
  }
  $("x").value = (100 * (pos.x - grab.x)) / photo.width;
  $("y").value = (100 * (pos.y - grab.y)) / photo.height;
  refreshCrop();
};
