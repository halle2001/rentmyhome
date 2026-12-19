// Photos and short videos for guide sections: shrink photos before upload, check videos, and show them.
import { esc } from "./util.js";
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;   // Supabase free plan upload limit
export const MAX_PER_SECTION = 10;
const MAX_SIDE = 1600;

/** A picked file as something to upload: photos are scaled to at most 1600 px and saved as JPEG. */
export async function prepare(file) {
  if (file.type.startsWith("video/")) {
    if (file.size > MAX_VIDEO_BYTES) throw Object.assign(new Error("too big"), { tooBig: true });
    const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
    const mime = file.type === "video/quicktime" || ext === "mov" ? "video/quicktime" : file.type === "video/webm" ? "video/webm" : "video/mp4";
    return { blob: file, type: "video", mime, ext: mime === "video/quicktime" ? "mov" : mime === "video/webm" ? "webm" : "mp4" };
  }
  if (!file.type.startsWith("image/")) throw Object.assign(new Error("not a photo or video"), { badType: true });
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (blob) return { blob, type: "image", mime: "image/jpeg", ext: "jpg" };
  } catch (e) { /* fall through: upload as it is */ }
  if (file.size > MAX_VIDEO_BYTES) throw Object.assign(new Error("too big"), { tooBig: true });
  const ext = { "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[file.type] || "jpg";
  return { blob: file, type: "image", mime: file.type || "image/jpeg", ext };
}

/** Markup for media; the address is filled in afterwards by hydrate() (signed links expire). */
export const mediaHtml = list => list?.length ? `<div class="media">${list.map(m => m.type === "video"
  ? `<video data-path="${esc(m.path)}" controls playsinline preload="metadata"></video>`
  : `<img data-path="${esc(m.path)}" alt="" loading="lazy">`).join("")}</div>` : "";

/** Fill in the addresses of all media on the page. `getUrls(paths)` returns {path: url}. */
export async function hydrate(getUrls, root = document) {
  const els = [...root.querySelectorAll("[data-path]:not([src])")];
  if (!els.length) return;
  let urls = {};
  try { urls = await getUrls([...new Set(els.map(e => e.dataset.path))]); } catch (e) { }
  els.forEach(e => { const u = urls[e.dataset.path]; if (u) e.src = u; else e.classList.add("missing"); });
}
