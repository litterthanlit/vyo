// Browser module. What every moving Luminous poster shares: a fixed caption, the art area above it, and playback.
// A motion gives the stage paint(phase); the stage plays it, draws the still, and serves single frames to the exporter.
(function () {
  "use strict";

  const W = 840, H = 1190, ART_HEIGHT = 900;

  function caption(ctx, cfg, pal) {
    const wrap = window.__VYO_SERIF__.wrapSerifBalanced;
    function fit(text, font, max, min, width, count, ok = () => true) {
      for (let size = max; size >= min; size--) {
        ctx.font = font(size);
        const lines = wrap(ctx, text, width);
        if (lines.length <= count && lines.every(l => ctx.measureText(l).width <= width) && ok(lines, size)) {
          return { lines, size };
        }
      }
      throw new Error("The caption is too long. Shorten the product name, headline or legend.");
    }
    const serif = size => '400 ' + size + 'px Newsreader';
    ctx.fillStyle = pal.ink;
    const title = fit(cfg.product.name, serif, 128, 28, cfg.legend ? 455 : 730, 1);
    ctx.fillText(title.lines[0], 50, 1040);
    const headline = fit(cfg.headline, s => '600 ' + s + 'px "Inter Display"', 22, 16, 728, 2);
    headline.lines.forEach((line, i) => ctx.fillText(line, 55, 1112 + i * 27));
    if (cfg.legend) {
      const topOf = (lines, size) => 1070 - (lines.length - 1) * Math.round(size * 1.18) - 34;
      const body = fit(cfg.legend, serif, 23, 15, 258, 7, (lines, size) => topOf(lines, size) >= ART_HEIGHT + 8);
      const leading = Math.round(body.size * 1.18);
      const start = 1070 - (body.lines.length - 1) * leading;
      ctx.fillStyle = "#ff4026";
      ctx.fillRect(530, start - 34, 28, 4);
      ctx.fillStyle = pal.ink;
      body.lines.forEach((line, i) => ctx.fillText(line, 530, start + i * leading));
    }
  }

  function playback(canvas, frame, seconds) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let paused = reduced.matches, elapsed = 0, last = 0, id;
    function tick(now) {
      if (last && now - last < 1000 / 30 - 1) {
        id = requestAnimationFrame(tick);
        return;
      }
      if (last) elapsed += Math.min(100, now - last);
      last = now;
      frame(elapsed / (1000 * seconds));
      id = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(id);
      last = 0;
      if (!paused && !document.hidden) id = requestAnimationFrame(tick);
    }
    function toggle() { paused = !paused; sync(); }
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "button");
    canvas.setAttribute("aria-label", "Play or pause animation");
    canvas.onclick = toggle;
    canvas.onkeydown = e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
    };
    reduced.onchange = () => { paused = reduced.matches; sync(); };
    document.addEventListener("visibilitychange", sync);
    sync();
  }

  // The canvas holds the picture and every word on it, so say both to a screen reader.
  function describe(canvas, cfg) {
    const note = document.createElement("p");
    note.id = "about";
    note.hidden = true;
    note.textContent = [cfg.product.name, cfg.headline, cfg.subject.concept, cfg.legend].filter(Boolean)
      .map(s => s.replace(/[^.!?]$/, "$&.")).join(" ");
    canvas.after(note);
    canvas.setAttribute("aria-describedby", note.id);
  }

  /**
   * Put a motion on the sheet and play it. `sharp` redraws the poster at the pixels it is shown at, for motions made
   * of fine lines: a browser that scales a finished bitmap makes them shimmer. A batch page only ever draws the still.
   */
  function open(ctx, cfg, pal, paint, { sharp = false } = {}) {
    const canvas = ctx.canvas, live = !window.__VYO_LUMINOUS_DEFER__;
    let phase = 0;
    function frame(at) {
      phase = at;
      // A clip that ends inside a pixel leaves a faint seam above the caption.
      const foot = Math.round(ART_HEIGHT * canvas.height / H) * H / canvas.height;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, foot);
      ctx.clip();
      ctx.fillStyle = pal.ground;
      ctx.fillRect(0, 0, W, foot);
      paint(at % 1);
      ctx.restore();
    }
    function sheet(scale) {
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(H * scale);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.fillStyle = pal.ground;
      ctx.fillRect(0, 0, W, H);
      caption(ctx, cfg, pal);
      frame(phase);
    }
    const shown = () => sharp && live ? Math.min(4, Math.max(0.25, canvas.getBoundingClientRect().width * devicePixelRatio / W)) : 2;
    sheet(shown());
    if (!live) return;
    window.motionFrame = frame;
    if (sharp) {
      let wait;
      addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(() => sheet(shown()), 120); });
    }
    describe(canvas, cfg);
    playback(canvas, frame, cfg.motion.seconds);
  }

  window.__vyoStage = { ART_HEIGHT, open };
})();
