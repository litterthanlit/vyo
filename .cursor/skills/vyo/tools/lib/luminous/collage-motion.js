// Browser module. Build a deterministic sheet of cutouts once, then move them by phase.
// The same frame function drives playback, the still and frame-by-frame export.
(function () {
  "use strict";

  const ART_HEIGHT = 900;
  const MAX_PIECES = 8400;
  const prism = ["#ff1061", "#ff622d", "#ffd44b", "#1dddc3", "#bbff42", "#406aff", "#cc47ff", "#fff5dc"];
  const warm = ["#a00838", "#ef1644", "#ff3923", "#ff6924", "#ffbc52"];
  const ramp = ["#12103d", "#201460", "#2c1ca1", "#233bdd", "#176dff", "#18b1f5", "#5cece9", "#cefff5", "#f7ffec"];
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x ** 3 * (10 + x * (6 * x - 15));

  // Pack variable-size sprites into bounded pages. The one-pixel gutters keep
  // adjacent chips out of the texture when a chip stretches during flight.
  function atlasWriter(drawFragment, rand) {
    const size = 2048;
    let pen, x = 1, y = size, row = 0;
    return (w, h, color, detail, kind) => {
      if (x + w + 3 > size) {
        x = 1;
        y += row + 4;
        row = 0;
      }
      if (y + h + 3 > size) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        pen = canvas.getContext("2d");
        x = y = 1;
        row = 0;
      }
      drawFragment(pen, rand, x, y, w, h, color, detail, kind);
      if (w > 48 && h > 28) {
        pen.fillStyle = rand() < 0.5 ? "#07081cce" : "#f6fff4ce";
        for (let j = 6; j < h - 4; j += 5) {
          for (let i = 5; i < w - 10;) {
            const len = Math.min(w - i - 3, 3 + rand() * 15);
            pen.fillRect(x + i, y + j, len, 1.5);
            i += len + 3;
            if (rand() < 0.18) break;
          }
        }
      }
      const sprite = { page: pen.canvas, sx: x, sy: y, w, h };
      x += w + 4;
      row = Math.max(row, h);
      return sprite;
    };
  }

  function cutouts(norm, cfg, helpers, drawFragment) {
    const { W, H, mulberry32, clamp } = helpers;
    const rand = mulberry32(cfg.seed >>> 0);
    const pick = list => list[Math.floor(rand() * list.length)];
    const stamp = atlasWriter(drawFragment, rand);
    const { intensity, accent } = norm;
    let lit = 0, red = 0, bottom = 0, top = H, left = W, right = 0;
    for (let i = 0; i < intensity.length; i++) {
      if (intensity[i] < 0.12) continue;
      lit++;
      if (accent[i] > 0.4) red++;
      const x = i % W, y = Math.floor(i / W);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    if (!lit) throw new Error("Collage needs a visible subject. Draw a light object on black.");
    const scale = Math.min(1, 796 / (right - left + 1), 796 / (bottom - top + 1));
    const pieces = [], highlights = [];
    // Stratify the samples so narrow creases keep their color even on large drawings.
    const spacing = Math.max(5, Math.sqrt(lit / (MAX_PIECES * 0.44)));
    for (const layer of ["base", "strip", "chip"]) {
      const step = spacing * (layer === "strip" ? 2.45 : 1);
      for (let j = top; j <= bottom; j += step) {
        for (let i = left; i <= right; i += step) {
          const x = Math.floor(i + rand() * step), y = Math.floor(j + rand() * step);
          if (x >= W || y >= H) continue;
          const index = y * W + x;
          if (intensity[index] < 0.12 || pieces.length + highlights.length >= MAX_PIECES) continue;
          const hot = accent[index] > 0.4;
          const chip = layer === "chip";
          const spread = Math.max(0.65, step * scale / 8);
          let w = chip ? 1 + rand() * 6 : (1.1 + rand() * 1.9) * step * scale;
          let h = chip ? 1 + rand() * 5 : (1.1 + rand() * 1.7) * step * scale;
          if (layer === "strip") { w *= 1.25; h *= 0.44; }
          if (rand() < 0.35) [w, h] = [h, w];
          // Taper at edges and across ink changes to protect negative space.
          const radius = Math.ceil(8 * spread / scale);
          if (x < radius || x >= W - radius || y < radius || y >= H - radius ||
              [index - radius, index + radius, index - W * radius, index + W * radius]
                .some(k => intensity[k] < 0.12 || (!hot && accent[k] > 0.4))) {
            w *= 0.51;
            h *= 0.51;
          }
          const level = Math.floor(intensity[index] * 9 - 1 + (rand() - 0.5) * 3);
          const color = hot ? pick(warm) : rand() < (chip ? 0.34 : 0.065) ? pick(prism) : ramp[clamp(level, 0, 8)];
          const detail = hot ? pick(warm) : pick(rand() < 0.12 ? prism : ramp);
          const sprite = stamp(Math.max(2, Math.round(2*w)), Math.max(2, Math.round(2*h)), color, detail,
            chip ? 0 : pick([0, 0, 0, 1, 1, 2, 3, 4]));
          (hot ? highlights : pieces).push({
            ...sprite, x: W/2 + scale * (x - (left + right)/2), y: 440 + scale * (y - (top + bottom)/2),
            hot, chip, delay: rand(), drift: rand(),
          });
        }
      }
    }
    // Lay the signal on top so a narrow crease survives overlapping cutouts.
    pieces.push(...highlights);
    if (!pieces.length) throw new Error("Collage needs broader shapes. Enlarge the subject and draw solid faces.");
    if (cfg.motion.effect === "join") prepareJoin(pieces);
    return { pieces, litShare: lit / (W * H), accentShare: red / lit };
  }

  // Split across the long axis of the drawing. Compute the principal direction
  // once so two diagonal links separate without tearing across their ends.
  function prepareJoin(pieces) {
    let xx = 0, yy = 0, xy = 0;
    for (const p of pieces) {
      const x = p.x - 420, y = p.y - 440;
      xx += x * x;
      yy += y * y;
      xy += x * y;
    }
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (const p of pieces) {
      const offset = (p.x - 420) * dx + (p.y - 440) * dy;
      const distance = Math.abs(offset);
      p.seam = p.hot ? 1 : 1 - ease((distance - 140) / 85);
      const shift = Math.sign(offset) * Math.max(0, 1 - distance / 420) * (86 + p.delay * 16);
      p.moveX = dx * shift;
      p.moveY = dy * shift;
    }
  }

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
      throw new Error("Collage caption is too long. Shorten the product name, headline or legend.");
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

  // Every effect starts and ends on the complete print. Only the red channel
  // carries the signal. Non-red surfaces keep their own tonal hierarchy.
  function paint(ctx, pieces, effect, phase) {
    const t = phase * 8;
    const pulse = (t - 0.45) / 5.8;
    const lift = effect === "flight" ? 9 * Math.sin(phase * 2 * Math.PI) : 0;
    for (const p of pieces) {
      const { delay, drift, hot } = p;
      let x = p.x, y = p.y, alpha = 1, sx = 1, sy = 1;
      const along = (y + 840 - x) / 1740;
      let light = 0;
      if (effect === "flight") {
        const out = t < 2.86;
        const d = out ? Math.max(0, (t - 1.23 - 0.24 * along - 0.08 * delay) / 1.53) ** 3
          : 1 - ease((t - 1.98 - 0.83 * along - 0.59 * delay - (hot ? 0.45 : 0)) / 2.15);
        const travel = d * (1020 + drift * 225);
        x += travel * (out ? 0.88 : -0.91);
        y += lift + travel * (out ? -0.88 : 0.54 + delay * 0.36);
        if (!out) alpha = ease((t - 2.86) / 0.2) * (1 - ease((d - 0.58) / 0.4));
        const energy = Math.min(1, d * 5);
        sx += energy * (p.chip ? 7 : 1.6);
        sy -= energy * 0.55;
        if (p.chip) {
          const trail = delay ** 7 * along * along;
          x -= trail * 193;
          y += trail * 113;
        }
        if (hot) light = Math.min(1, t * 8) * Math.exp(-(((along - 1.25 + t * 1.25) / 0.16) ** 2));
      } else if (effect === "dissolve") {
        const start = 1 + (1 - y / ART_HEIGHT) * 2.65 + delay * 0.54;
        const d = ease((t - start) / 1.1);
        const back = ease((t - 4.17 - y / ART_HEIGHT - delay * 0.43) / 1.35);
        alpha = (1 - d) + back;
        x += (drift - 0.5) * 235 * d * (1 - back);
        y += 180 * d * d * (1 - back);
        sx = sy = alpha;
        if (hot) light = Math.sin(d * Math.PI);
      } else if (effect === "join") {
        const open = ease((t - 0.55 - delay * 0.27) / 1.75) - ease((t - 3.42 - delay * 0.42) / 1.68);
        alpha = 1 - open * p.seam;
        x += open * p.moveX;
        y += open * p.moveY;
        if (hot) light = Math.exp(-(((t - 5.43 - y / ART_HEIGHT) / 0.36) ** 2));
      } else {
        const distance = y / ART_HEIGHT - (1.17 - pulse * 1.34);
        const wave = Math.exp(-((distance / 0.085) ** 2));
        if (hot) {
          light = wave;
          sx += wave * 0.7;
          sy += wave * 1.3;
        } else {
          x += wave * (drift - 0.5) * 17;
          alpha -= wave * 0.32;
        }
      }
      if (alpha <= 0 || x < -90 || x > 930 || y < -90 || y > ART_HEIGHT + 45) continue;
      const w = p.w * sx / 2, h = p.h * sy / 2;
      ctx.globalAlpha = alpha;
      ctx.drawImage(p.page, p.sx, p.sy, p.w, p.h, x - w/2, y - h/2, w, h);
      if (light > 0.01) {
        ctx.globalAlpha = alpha * light * 0.78;
        ctx.fillStyle = "#fff4bc";
        ctx.fillRect(x - w/2, y - h/2, w, h);
      }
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

  window.__vyoMovingCollage = (ctx, norm, cfg, pal, helpers, drawFragment) => {
    const { pieces, litShare, accentShare } = cutouts(norm, cfg, helpers, drawFragment);
    const { W, H } = helpers;
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 0, W, H);
    caption(ctx, cfg, pal);
    function frame(phase) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, ART_HEIGHT);
      ctx.clip();
      ctx.fillStyle = pal.ground;
      ctx.fillRect(0, 0, W, ART_HEIGHT);
      paint(ctx, pieces, cfg.motion.effect, phase % 1);
      ctx.restore();
    }
    frame(0);
    if (!window.__VYO_LUMINOUS_DEFER__) {
      window.collageFrame = frame;
      playback(ctx.canvas, frame, cfg.motion.seconds);
    }
    return { slices: pieces.length, litShare, accentShare, sanctuaryCollisions: 0, microPlaced: 0, microRequested: 0 };
  };
})();
