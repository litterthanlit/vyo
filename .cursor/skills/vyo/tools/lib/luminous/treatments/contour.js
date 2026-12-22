// Animated Contour's page. It works from the drawing's shapes, so it needs none of the refraction in luminous-page.js,
// and it reports the way that page does. The still Contour is drawn there.
(function () {
  "use strict";

  /** The lines the render left in the file, or the lines worked out here: that takes seconds, so a viewer should not wait for it. */
  async function drawingOf(cfg) {
    const stored = document.getElementById("drawing")?.textContent;
    return stored ? JSON.parse(stored) : window.__vyoContour.lines(cfg.subject.svg);
  }

  async function render(cfg) {
    window.__vyoLuminousDone = false;
    window.__vyoLuminousError = null;
    window.drawn = false;
    try {
      await window.fontsReady;
      const drawing = await drawingOf(cfg);
      if (!drawing.lines.length) throw new Error("The drawing left no lines. Draw broad, bright faces on black in subject.svg.");
      window.__vyoDrawing = drawing;
      document.documentElement.style.setProperty("--paper", cfg.ground.paper);
      const ctx = document.getElementById("luminous").getContext("2d");
      const pal = { ground: cfg.ground.paper, ink: cfg.ground.ink };
      window.__vyoStage.open(ctx, cfg, pal, window.__vyoContour.painter(ctx, drawing, cfg.motion.seconds), { sharp: true });
      window.__vyoLuminousMetrics = {
        style: cfg.style,
        palette: cfg.palette,
        theme: cfg.theme,
        litShare: drawing.litShare,
        accentShare: drawing.accentShare,
        faces: drawing.faces.length,
        lines: drawing.lines.length,
        sanctuaryCollisions: 0,
        microPlaced: 0,
        microRequested: 0,
      };
      window.drawn = true;
    } catch (e) {
      window.__vyoLuminousError = e.message;
      throw e;
    } finally {
      window.__vyoLuminousDone = true;
    }
  }

  window.__vyoRenderContour = render;
  if (!window.__VYO_LUMINOUS_DEFER__) render(window.__VYO_LUMINOUS__);
})();
