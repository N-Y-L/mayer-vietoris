// The typeset equations contain their own glyph paths (MathJax fontCache: "none").
async function downloadPNG(paper) {
  const padding = 24, gap = 14, scale = 2;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("PNG export is unavailable. Use Print / Save PDF.");

  const blocks = [];
  let width = 0, height = padding;
  function add(block) {
    blocks.push({ ...block, y: height });
    width = Math.max(width, block.width);
    height += block.height + gap;
  }

  for (const el of paper.querySelectorAll(".formula, .output-note, h2, h3")) {
    if (el.classList.contains("formula")) {
      const svg = el.querySelector("mjx-container > svg");
      const view = svg?.viewBox.baseVal;
      const w = svg?.getBoundingClientRect().width;
      if (!(w > 0 && view?.width > 0 && view.height > 0)) {
        throw new Error("The formula is still rendering. Try the PNG again after it appears.");
      }
      add({ svg, width: w, height: w * view.height / view.width });
      continue;
    }

    const size = el.matches("h2") ? 24 : el.matches("h3") ? 20 : 17;
    const font = (el.matches("h2, h3") ? "bold " : "") + size + 'px "Times New Roman", Times, serif';
    ctx.font = font;
    const text = el.textContent.trim();
    if (!text) continue;
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > 720) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    const leading = Math.ceil(size * 1.35);
    add({ lines, font, leading, width: Math.max(...lines.map(s => ctx.measureText(s).width)), height: leading * lines.length });
  }

  if (!blocks.some(b => b.svg)) throw new Error("Compile a sequence before saving its image.");
  const pixelsX = Math.ceil((width + padding * 2) * scale);
  const pixelsY = Math.ceil((height - gap + padding) * scale);
  if (pixelsX > 8192 || pixelsY > 8192 || pixelsX * pixelsY > 16000000) {
    throw new Error("This sequence is too large for one PNG. Use Print / Save PDF or omit the matrices.");
  }
  canvas.width = pixelsX;
  canvas.height = pixelsY;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, pixelsX, pixelsY);
  ctx.scale(scale, scale);
  ctx.fillStyle = "black";
  ctx.textBaseline = "top";

  for (const block of blocks) {
    if (!block.svg) {
      ctx.font = block.font;
      block.lines.forEach((s, i) => ctx.fillText(s, padding, block.y + i * block.leading));
      continue;
    }
    const clone = block.svg.cloneNode(true);
    // Rasterize the glyphs at output resolution before compositing.
    clone.removeAttribute("style");
    clone.setAttribute("width", String(block.width * scale));
    clone.setAttribute("height", String(block.height * scale));
    clone.setAttribute("color", "black");
    const xml = new XMLSerializer().serializeToString(clone);
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The formula image could not be rendered. Use Print / Save PDF."));
        image.src = url;
      });
      ctx.drawImage(image, padding, block.y, block.width, block.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("The browser could not create this PNG. Use Print / Save PDF.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(png);
  link.download = "mayer-vietoris.png";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
