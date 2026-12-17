// Shared by the opt-in prints. Measure all copy before reserving space for the drawing.
(function () {
  "use strict";

  function wrapSerifBalanced(ctx, text, maxWidth) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    for (const word of words) {
      const last = lines.length - 1;
      if (last >= 0 && ctx.measureText(`${lines[last]} ${word}`).width <= maxWidth) {
        lines[last] += ` ${word}`;
      } else {
        lines.push(word);
      }
    }
    // Avoid a tiny single-word orphan on the final line when pulling one word from the prior line fits cleanly.
    if (lines.length >= 2) {
      const lastWords = lines[lines.length - 1].split(" ");
      const prevWords = lines[lines.length - 2].split(" ");
      if (lastWords.length === 1 && lastWords[0].length <= 8 && prevWords.length >= 3) {
        const moved = prevWords.pop();
        const candidateLast = `${moved} ${lastWords[0]}`;
        if (ctx.measureText(candidateLast).width <= maxWidth) {
          lines[lines.length - 2] = prevWords.join(" ");
          lines[lines.length - 1] = candidateLast;
        }
      }
    }
    return lines;
  }

  function layoutQuietSerif(ctx, cfg, sanctuary, helpers) {
    const x = sanctuary.typoX;
    const tagY = sanctuary.typoY;
    const maxW = sanctuary.custom ? sanctuary.w - 24 : sanctuary.maxWidth;
    const kicker = String(cfg.product?.name || cfg.product?.repo || "").toUpperCase();
    const kickerSize = 11.5;
    const collage = cfg.style === "collage";
    const kickerTrack = kickerSize * (collage ? 0.16 : 0.15);

    const headlineText = String(cfg.headline || "").trim();
    let titleSize = sanctuary.custom && cfg.subject?.sanctuary?.headlineSize
      ? cfg.subject.sanctuary.headlineSize
      : headlineText.length <= 26
        ? 36
        : 31;

    ctx.save();
    ctx.font = `400 ${kickerSize}px "Newsreader", Georgia, serif`;
    const kickerW = kicker ? helpers.measureTrackedWidth(ctx, kicker, kickerTrack, 0.72) : 0;

    let titleTrack = -titleSize * 0.015;
    ctx.font = `400 ${titleSize}px "Newsreader", Georgia, serif`;
    let headLines = helpers.wrapTrackedLines(ctx, headlineText, maxW, titleTrack, 0.72);
    while (headLines.length > 4 && titleSize > 24) {
      titleSize -= 2;
      titleTrack = -titleSize * 0.015;
      ctx.font = `400 ${titleSize}px "Newsreader", Georgia, serif`;
      headLines = helpers.wrapTrackedLines(ctx, headlineText, maxW, titleTrack, 0.72);
    }
    const titleLH = Math.round(titleSize * (collage ? 1.10 : 1.12));
    let maxHeadW = 0;
    for (const l of headLines) {
      maxHeadW = Math.max(maxHeadW, helpers.measureTrackedWidth(ctx, l, titleTrack, 0.72));
    }

    const bodyText = String(cfg.legend || "").trim();
    const bodySize = 14.5;
    const bodyLH = 21.5;
    ctx.font = `400 ${bodySize}px "Newsreader", Georgia, serif`;
    const bodyLines = bodyText ? wrapSerifBalanced(ctx, bodyText, maxW) : [];
    let maxBodyW = 0;
    for (const l of bodyLines) {
      maxBodyW = Math.max(maxBodyW, ctx.measureText(l).width);
    }
    ctx.restore();

    const headY = kicker ? tagY + Math.round(kickerSize * 1.2) + 8 : tagY;
    const bodyY = headY + Math.max(1, headLines.length) * titleLH + (bodyLines.length ? 13 : 0);
    const bottom = bodyLines.length ? bodyY + bodyLines.length * bodyLH : headY + Math.max(1, headLines.length) * titleLH;
    const right = x + Math.max(kickerW, maxHeadW, maxBodyW);

    const rightEdge = Math.min(helpers.W, x + maxW);
    const bottomEdge = sanctuary.custom ? Math.min(helpers.H, sanctuary.y + sanctuary.h - 12) : helpers.H;
    if (right > rightEdge || bottom > bottomEdge) {
      throw new Error("Poster copy exceeds the available space. Enlarge or move subject.sanctuary, or shorten the headline or legend.");
    }

    return {
      x,
      tagY,
      headY,
      bodyY,
      bodyAlpha: collage ? 0.90 : 0.88,
      kicker,
      kickerSize,
      kickerTrack,
      titleSize,
      titleLH,
      titleTrack,
      bodySize,
      bodyLH,
      headLines,
      bodyLines,
      box: { left: x - 6, top: tagY - 6, right: right + 6, bottom: bottom + 6 },
    };
  }

  function drawQuietSerif(ctx, typo, inkHex, helpers) {
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = inkHex;

    if (typo.kicker) {
      ctx.globalAlpha = 0.72;
      ctx.font = `400 ${typo.kickerSize}px "Newsreader", Georgia, serif`;
      helpers.drawTrackedText(ctx, typo.kicker, typo.x, typo.tagY, typo.kickerTrack, 0.72);
    }

    ctx.globalAlpha = 1.0;
    ctx.font = `400 ${typo.titleSize}px "Newsreader", Georgia, serif`;
    for (let i = 0; i < typo.headLines.length; i++) {
      helpers.drawTrackedText(ctx, typo.headLines[i], typo.x, typo.headY + i * typo.titleLH, typo.titleTrack, 0.72);
    }

    if (typo.bodyLines.length) {
      ctx.globalAlpha = typo.bodyAlpha;
      ctx.font = `400 ${typo.bodySize}px "Newsreader", Georgia, serif`;
      for (let i = 0; i < typo.bodyLines.length; i++) {
        ctx.fillText(typo.bodyLines[i], typo.x, typo.bodyY + i * typo.bodyLH);
      }
    }
    ctx.restore();
  }

  window.__VYO_SERIF__ = { layoutQuietSerif, drawQuietSerif, wrapSerifBalanced };
})();
