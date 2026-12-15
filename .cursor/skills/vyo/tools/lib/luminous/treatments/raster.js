// Opt-in Raster print treatment for Vyo Luminous frame (Reference 06 · Poor Charlie's Almanack).
// Samples normalized continuous tone onto 93 evenly spaced vertical strokes (18px physical pitch @ 1680x2380
// = exact 3.0px @ 280px thumbnail for zero moire) with unprinted paper highlights and quiet Newsreader serif type.
(function () {
  "use strict";

  const RASTER_PALETTES = {
    straw: { paper: "#EFE2BE", ink: "#152347", grainLight: [255, 250, 235], grainDark: [74, 62, 38], grainStrength: 0.011 },
    cobalt: { paper: "#F1ECE2", ink: "#152E7A", grainLight: [255, 252, 245], grainDark: [55, 62, 78], grainStrength: 0.011 },
    vermilion: { paper: "#F4EFE4", ink: "#8C1B22", grainLight: [255, 252, 245], grainDark: [78, 52, 48], grainStrength: 0.011 },
    crimson: { paper: "#0C0D12", ink: "#EFE5D2", grainLight: [255, 250, 240], grainDark: [0, 0, 0], grainStrength: 0.008 },
    pine: { paper: "#0A1311", ink: "#E6E4D2", grainLight: [240, 250, 244], grainDark: [0, 0, 0], grainStrength: 0.008 },
    abyss: { paper: "#070C18", ink: "#D8E8FA", grainLight: [230, 242, 255], grainDark: [0, 0, 0], grainStrength: 0.008 },
    prism: { paper: "#050507", ink: "#F5F2EA", grainLight: [255, 250, 240], grainDark: [0, 0, 0], grainStrength: 0.008 },
  };

  function makeGaussianWeights(radius, sigma) {
    const weights = new Float32Array(radius * 2 + 1);
    let sum = 0;
    for (let i = -radius; i <= radius; i++) {
      const w = Math.exp(-(i * i) / (2 * sigma * sigma));
      weights[i + radius] = w;
      sum += w;
    }
    for (let i = 0; i < weights.length; i++) weights[i] /= sum;
    return weights;
  }

  const { layoutQuietSerif, drawQuietSerif } = window.__VYO_SERIF__;

  function renderPaperGrain(ctx, pal, seed, helpers) {
    if (!pal.grainStrength || pal.grainStrength <= 0) return;
    const tw = 240;
    const th = 240;
    const tile = document.createElement("canvas");
    tile.width = tw;
    tile.height = th;
    const tctx = tile.getContext("2d");
    const img = tctx.createImageData(tw, th);
    const data = img.data;
    const rand = helpers.mulberry32((seed || 20261214) >>> 0);
    const [lr, lg, lb] = pal.grainLight;
    const [dr, dg, db] = pal.grainDark;

    for (let y = 0; y < th; y++) {
      const rowBias = (rand() - 0.5) * 0.25;
      for (let x = 0; x < tw; x++) {
        const idx = (y * tw + x) * 4;
        const n = (rand() - 0.5 + rowBias) * pal.grainStrength * 255;
        if (n >= 0) {
          data[idx] = lr;
          data[idx + 1] = lg;
          data[idx + 2] = lb;
          data[idx + 3] = Math.min(255, Math.round(n));
        } else {
          data[idx] = dr;
          data[idx + 1] = dg;
          data[idx + 2] = db;
          data[idx + 3] = Math.min(255, Math.round(-n * 0.85));
        }
      }
    }
    tctx.putImageData(img, 0, 0);
    const pat = ctx.createPattern(tile, "repeat");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, helpers.W2, helpers.H2);
    ctx.restore();
  }

  function renderRaster(ctx, norm, cfg, sanctuary, palName, helpers) {
    const { W, H } = helpers;
    const pal = RASTER_PALETTES[palName] || RASTER_PALETTES.straw;

    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, W, H);

    const typo = layoutQuietSerif(ctx, cfg, sanctuary, helpers);

    // 9 logical px = 18 physical px @ 1680x2380 (93 columns = exact 3.0px @ 280px thumbnail -> zero moire)
    const pitch = 9;
    const maxFill = 0.86;
    const minTone = 0.022;
    const minStroke = 0.425; // 0.85 physical px
    const gamma = 0.92;

    const hRadius = 5;
    const hWeights = makeGaussianWeights(hRadius, pitch * 0.34);
    const vRadius = 2;
    const vWeights = makeGaussianWeights(vRadius, 1.35);

    const count = Math.floor(W / pitch); // 93 columns
    const startX = (W - count * pitch) * 0.5 + pitch * 0.5; // 6.0 logical px = 12.0 physical px
    const rows = H;

    const field = norm.intensity;
    const rawTone = new Float32Array(rows);
    const halfW = new Float32Array(rows);

    let litSamples = 0;
    let accentSamples = 0;
    let sanctuaryCollisions = 0;
    const totalSamples = count * rows;

    ctx.save();
    ctx.fillStyle = pal.ink;

    for (let c = 0; c < count; c++) {
      const cx = startX + c * pitch;
      const cxi = Math.round(cx);
      const u = cx / W;

      for (let y = 0; y < rows; y++) {
        const rowOff = y * W;
        let acc = 0;
        let wsum = 0;
        for (let dx = -hRadius; dx <= hRadius; dx++) {
          const sx = cxi + dx;
          if (sx < 0 || sx >= W) continue;
          const wt = hWeights[dx + hRadius];
          acc += field[rowOff + sx] * wt;
          wsum += wt;
        }
        const keep = helpers.sanctuaryKeepAt(u, y / H, sanctuary, typo, 0.85);
        rawTone[y] = (wsum > 0 ? acc / wsum : 0) * keep;
      }

      for (let y = 0; y < rows; y++) {
        let acc = 0;
        let wsum = 0;
        for (let dr = -vRadius; dr <= vRadius; dr++) {
          const sy = y + dr;
          if (sy < 0 || sy >= rows) continue;
          const wt = vWeights[dr + vRadius];
          acc += rawTone[sy] * wt;
          wsum += wt;
        }
        const tone = wsum > 0 ? acc / wsum : 0;
        let widthPx = 0;
        if (tone > minTone) {
          const tNorm = Math.min(1, (tone - minTone) / (1 - minTone));
          const mapped = Math.pow(tNorm, gamma);
          const stroke = mapped * (pitch * maxFill);
          if (stroke >= minStroke) {
            widthPx = stroke;
            litSamples++;
            if (norm.accent[y * W + Math.min(W - 1, Math.max(0, cxi))] > 0.25) accentSamples++;
          } else if (stroke > 0.175) {
            widthPx = stroke;
          }
        }
        const hw = widthPx * 0.5;
        halfW[y] = hw;

        if (hw > 0.25 && cx + hw > typo.box.left && cx - hw < typo.box.right && y > typo.box.top && y < typo.box.bottom) {
          sanctuaryCollisions++;
        }
      }

      // Emit contiguous subpixel-smooth vertical ribbons (no synthetic picket-tip spikes)
      let y = 0;
      while (y < rows) {
        while (y < rows && halfW[y] <= 0.01) y++;
        if (y >= rows) break;
        const segStart = y;
        while (y < rows && halfW[y] > 0.01) y++;
        const segEnd = y - 1;
        if (segEnd === segStart && halfW[segStart] < 0.35) continue;

        ctx.beginPath();
        ctx.moveTo(cx - halfW[segStart], segStart);
        for (let i = segStart; i <= segEnd; i++) ctx.lineTo(cx - halfW[i], i);
        for (let i = segEnd; i >= segStart; i--) ctx.lineTo(cx + halfW[i], i);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    renderPaperGrain(ctx, pal, cfg.seed, helpers);
    drawQuietSerif(ctx, typo, pal.ink, helpers);

    return {
      slices: count,
      litShare: Number((litSamples / Math.max(1, totalSamples)).toFixed(4)),
      accentShare: Number((accentSamples / Math.max(1, litSamples)).toFixed(4)),
      sanctuaryCollisions,
      microPlaced: 0,
      microRequested: (cfg.microType || []).length,
    };
  }

  window.__VYO_TREATMENTS__ = window.__VYO_TREATMENTS__ || {};
  window.__VYO_TREATMENTS__.raster = renderRaster;
})();
