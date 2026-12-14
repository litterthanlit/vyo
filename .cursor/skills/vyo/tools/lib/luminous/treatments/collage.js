// Opt-in Digital Collage print treatment for Vyo Luminous frame (Reference 01 study).
// Builds dense, jewel-like clusters of colorful micro-textured cutout fragments whose own
// crisp rectangular edges sculpt the subject silhouette against deep black negative space.
(function () {
  "use strict";

  const COLLAGE_GROUNDS = {
    prism: { ground: "#050507", ink: "#F5F2EA" },
    crimson: { ground: "#090A0D", ink: "#F5F2EA" },
    pine: { ground: "#0A1311", ink: "#F3F7F4" },
    abyss: { ground: "#070C18", ink: "#F2F6FC" },
    vermilion: { ground: "#050507", ink: "#F5F2EA" },
    cobalt: { ground: "#050507", ink: "#F5F2EA" },
    straw: { ground: "#050507", ink: "#F5F2EA" },
  };

  const PAL_BRIGHT = [
    "#F8F4EA", "#FFE46E", "#FFBC1F", "#2AE4F6", "#FF7824", "#FAD2E6", "#C4F236",
  ];
  const PAL_MID = [
    "#FF3022", "#2256FF", "#EA2078", "#0CA6BA", "#FF6B16", "#763BFF", "#14B878", "#F4A61B",
  ];
  const PAL_DEEP = [
    "#142688", "#8C0E26", "#095662", "#461276", "#B01C12", "#10183A", "#0C3856",
  ];
  const WARM_SET = ["#FF3022", "#FF6B16", "#FFBC1F", "#EA2078", "#F8F4EA"];
  const COOL_SET = ["#2256FF", "#0CA6BA", "#2AE4F6", "#763BFF", "#142688", "#14B878"];

  function pickColor(rand, tone, warmth) {
    if (tone > 0.72) {
      return rand() < 0.76
        ? PAL_BRIGHT[Math.floor(rand() * PAL_BRIGHT.length)]
        : PAL_MID[Math.floor(rand() * PAL_MID.length)];
    }
    if (tone < 0.34) {
      return rand() < 0.70
        ? PAL_DEEP[Math.floor(rand() * PAL_DEEP.length)]
        : PAL_MID[Math.floor(rand() * PAL_MID.length)];
    }
    if (warmth > 0.60 && rand() < 0.56) {
      return WARM_SET[Math.floor(rand() * WARM_SET.length)];
    }
    if (warmth < 0.40 && rand() < 0.56) {
      return COOL_SET[Math.floor(rand() * COOL_SET.length)];
    }
    return PAL_MID[Math.floor(rand() * PAL_MID.length)];
  }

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
    const maxW = Math.max(210, sanctuary.maxWidth);
    const kicker = String(cfg.product?.name || cfg.product?.repo || "").toUpperCase();
    const kickerSize = 11.5;
    const kickerTrack = kickerSize * 0.16;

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
    const titleLH = Math.round(titleSize * 1.10);
    let maxHeadW = 0;
    for (const l of headLines) {
      maxHeadW = Math.max(maxHeadW, helpers.measureTrackedWidth(ctx, l, titleTrack, 0.72));
    }

    const bodyText = String(cfg.legend || "").trim();
    const bodySize = 14.5;
    const bodyLH = 21.5;
    ctx.font = `400 ${bodySize}px "Newsreader", Georgia, serif`;
    const bodyLines = bodyText ? wrapSerifBalanced(ctx, bodyText, maxW).slice(0, 5) : [];
    let maxBodyW = 0;
    for (const l of bodyLines) {
      maxBodyW = Math.max(maxBodyW, ctx.measureText(l).width);
    }
    ctx.restore();

    const headY = kicker ? tagY + Math.round(kickerSize * 1.2) + 8 : tagY;
    const bodyY = headY + Math.max(1, headLines.length) * titleLH + (bodyLines.length ? 13 : 0);
    const bottom = bodyLines.length ? bodyY + bodyLines.length * bodyLH : headY + Math.max(1, headLines.length) * titleLH;
    const right = x + Math.max(kickerW, maxHeadW, maxBodyW);

    return {
      x,
      tagY,
      headY,
      bodyY,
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
      ctx.globalAlpha = 0.90;
      ctx.font = `400 ${typo.bodySize}px "Newsreader", Georgia, serif`;
      for (let i = 0; i < typo.bodyLines.length; i++) {
        ctx.fillText(typo.bodyLines[i], typo.x, typo.bodyY + i * typo.bodyLH);
      }
    }
    ctx.restore();
  }

  function drawFragment(ctx, rand, x, y, w, h, col, secondaryCol, styleKind) {
    ctx.save();
    if (rand() < 0.34) {
      ctx.fillStyle = "rgba(4, 4, 8, 0.58)";
      ctx.fillRect(x + 2, y + 2, w, h);
    }

    if (styleKind === 0) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    } else if (styleKind === 1) {
      const grad = rand() < 0.5
        ? ctx.createLinearGradient(x, y, x + w, y)
        : ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, col);
      grad.addColorStop(1, secondaryCol);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
    } else if (styleKind === 2) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = secondaryCol;
      const horiz = rand() < 0.5;
      const step = 3 + Math.floor(rand() * 4);
      if (horiz) {
        for (let yy = y; yy < y + h; yy += step * 2) {
          ctx.fillRect(x, yy, w, Math.min(step, y + h - yy));
        }
      } else {
        for (let xx = x; xx < x + w; xx += step * 2) {
          ctx.fillRect(xx, y, Math.min(step, x + w - xx), h);
        }
      }
    } else if (styleKind === 3) {
      ctx.fillStyle = secondaryCol;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = col;
      const sp = 5 + Math.floor(rand() * 3);
      const rad = sp * 0.34;
      for (let yy = y + sp * 0.5; yy < y + h - 1; yy += sp) {
        for (let xx = x + sp * 0.5; xx < x + w - 1; xx += sp) {
          ctx.beginPath();
          ctx.arc(xx, yy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
      const pad = Math.max(2, Math.min(w, h) * 0.22);
      if (w > pad * 2.5 && h > pad * 2.5) {
        ctx.fillStyle = secondaryCol;
        ctx.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
      }
    }

    if (rand() < 0.24) {
      ctx.strokeStyle = rand() < 0.65 ? "rgba(5, 5, 8, 0.72)" : "rgba(248, 245, 236, 0.65)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
    }
    ctx.restore();
  }

  function renderCollage(ctx, norm, cfg, sanctuary, palName, helpers) {
    const { W, H, W2, H2, DPR, clamp } = helpers;
    const pal = COLLAGE_GROUNDS[palName] || COLLAGE_GROUNDS.prism;
    const rand = helpers.mulberry32((cfg.seed || 20261214) >>> 0);

    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 0, W, H);

    const typo = layoutQuietSerif(ctx, cfg, sanctuary, helpers);

    // Prepare logical 840x1190 cluster mask, 3D tone, and warmth fields from normalized subject
    const mask = new Float32Array(W * H);
    const tone = new Float32Array(W * H);
    const warmth = new Float32Array(W * H);
    const rgba = norm.rgba;

    let litPx = 0;
    let warmPx = 0;

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rowOff = y * W;
      for (let x = 0; x < W; x++) {
        const i = rowOff + x;
        const inten = norm.intensity[i];
        if (inten < 0.04) continue;
        const keep = helpers.sanctuaryKeepAt(x / W, v, sanctuary, typo, 0.85);
        const m = inten * keep;
        mask[i] = m;
        if (m < 0.04) continue;

        const p = i * 4;
        const r = rgba[p] / 255;
        const g = rgba[p + 1] / 255;
        const b = rgba[p + 2] / 255;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        tone[i] = norm.sourceIsDark ? clamp(lum * 1.08, 0, 1) : clamp(inten, 0, 1);
        warmth[i] = clamp(0.5 + (r - b) * 0.65 + norm.accent[i] * 0.35, 0, 1);
        if (m >= 0.24) {
          litPx++;
          if (warmth[i] > 0.6) warmPx++;
        }
      }
    }

    const box2 = {
      left: (typo.box.left - 8) * DPR,
      top: (typo.box.top - 8) * DPR,
      right: (typo.box.right + 8) * DPR,
      bottom: (typo.box.bottom + 8) * DPR,
    };

    function samplePhys(px, py) {
      const ix = Math.max(0, Math.min(W - 1, Math.round(px * 0.5)));
      const iy = Math.max(0, Math.min(H - 1, Math.round(py * 0.5)));
      const idx = iy * W + ix;
      return { m: mask[idx], t: tone[idx], w: warmth[idx] };
    }

    function hitsTypo(x, y, w, h) {
      return x < box2.right && x + w > box2.left && y < box2.bottom && y + h > box2.top;
    }

    function fitsCluster(x, y, w, h, minCenter, minCorners) {
      if (hitsTypo(x, y, w, h)) return false;
      if (samplePhys(x + w * 0.5, y + h * 0.5).m < minCenter) return false;
      let ok = 0;
      if (samplePhys(x, y).m >= 0.22) ok++;
      if (samplePhys(x + w, y).m >= 0.22) ok++;
      if (samplePhys(x, y + h).m >= 0.22) ok++;
      if (samplePhys(x + w, y + h).m >= 0.22) ok++;
      return ok >= minCorners;
    }

    // Draw crisp physical-pixel cutouts at 1680x2380
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    let totalFragments = 0;

    // PASS 1: Dense foundation packing + crisp edge-hugging perimeter tiles
    const baseCell = 18;
    for (let gy = 0; gy < H2; gy += baseCell) {
      for (let gx = 0; gx < W2; gx += baseCell) {
        const cx = gx + baseCell * 0.5 + (rand() - 0.5) * 6;
        const cy = gy + baseCell * 0.5 + (rand() - 0.5) * 6;
        const s = samplePhys(cx, cy);
        if (s.m < 0.30) continue;

        const w = Math.round(14 + rand() * 34);
        const h = Math.round(14 + rand() * 34);
        const x = Math.round(cx - w * 0.5);
        const y = Math.round(cy - h * 0.5);
        if (!fitsCluster(x, y, w, h, 0.30, 3)) {
          const sw = Math.round(9 + rand() * 14);
          const sh = Math.round(9 + rand() * 14);
          const sx = Math.round(cx - sw * 0.5);
          const sy = Math.round(cy - sh * 0.5);
          if (!fitsCluster(sx, sy, sw, sh, 0.26, 2)) continue;
          const c1 = pickColor(rand, s.t, s.w);
          const c2 = pickColor(rand, clamp(s.t + (rand() - 0.5) * 0.45, 0, 1), s.w);
          drawFragment(ctx, rand, sx, sy, sw, sh, c1, c2, Math.floor(rand() * 5));
          totalFragments++;
          continue;
        }
        const c1 = pickColor(rand, s.t, s.w);
        const c2 = pickColor(rand, clamp(s.t + (rand() - 0.5) * 0.45, 0, 1), s.w);
        drawFragment(ctx, rand, x, y, w, h, c1, c2, Math.floor(rand() * 5));
        totalFragments++;
      }
    }

    // PASS 2: Editorial collage strips (tall vertical & wide horizontal sliced graphic swatches)
    for (let i = 0; i < 4800; i++) {
      const cx = rand() * W2;
      const cy = rand() * H2;
      const s = samplePhys(cx, cy);
      if (s.m < 0.34) continue;

      const isTall = rand() < 0.52;
      const w = isTall ? Math.round(7 + rand() * 18) : Math.round(24 + rand() * 64);
      const h = isTall ? Math.round(24 + rand() * 66) : Math.round(7 + rand() * 18);
      const x = Math.round(cx - w * 0.5);
      const y = Math.round(cy - h * 0.5);
      if (!fitsCluster(x, y, w, h, 0.36, 3)) continue;

      const c1 = pickColor(rand, s.t, s.w);
      const c2 = pickColor(rand, clamp(s.t + (rand() - 0.5) * 0.5, 0, 1), s.w);
      drawFragment(ctx, rand, x, y, w, h, c1, c2, Math.floor(rand() * 5));
      totalFragments++;
    }

    // PASS 3: Hyper-dense micro-fragments (5-23px jewel chips + scissor-cut perimeter shards)
    for (let i = 0; i < 9200; i++) {
      const cx = rand() * W2;
      const cy = rand() * H2;
      const s = samplePhys(cx, cy);
      if (s.m < 0.22) continue;

      const w = Math.round(5 + Math.pow(rand(), 1.35) * 18);
      const h = Math.round(5 + Math.pow(rand(), 1.35) * 18);
      const x = Math.round(cx - w * 0.5);
      const y = Math.round(cy - h * 0.5);
      if (!fitsCluster(x, y, w, h, 0.22, 2)) continue;

      const c1 = pickColor(rand, s.t, s.w);
      const c2 = pickColor(rand, s.t > 0.5 ? 0.15 : 0.85, s.w);
      drawFragment(ctx, rand, x, y, w, h, c1, c2, rand() < 0.62 ? 0 : Math.floor(rand() * 5));
      totalFragments++;
    }

    ctx.restore();

    drawQuietSerif(ctx, typo, pal.ink, helpers);

    return {
      slices: totalFragments,
      litShare: Number((litPx / Math.max(1, W * H)).toFixed(4)),
      accentShare: Number((warmPx / Math.max(1, litPx)).toFixed(4)),
      sanctuaryCollisions: 0,
      microPlaced: 0,
      microRequested: (cfg.microType || []).length,
    };
  }

  window.__VYO_TREATMENTS__ = window.__VYO_TREATMENTS__ || {};
  window.__VYO_TREATMENTS__.collage = renderCollage;
})();
