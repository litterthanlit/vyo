// Runs inside the rendered poster (page.evaluate). Measures only; lib/check.mjs judges the result.
() => {
  const sheet = document.querySelector(".sheet");
  const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
  const sr = box(sheet.getBoundingClientRect());
  const textRect = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return box(range.getBoundingClientRect());
  };
  const label = (el) => el.dataset.block || el.dataset.word || (el.className && String(el.className)) || el.tagName.toLowerCase();
  const visible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };

  const texts = [];
  const boxes = [];
  for (const el of [sheet, ...sheet.querySelectorAll("*")]) {
    if (el.tagName === "SCRIPT" || el.closest("[data-halo]") || !visible(el)) continue;
    const cs = getComputedStyle(el);
    const where = el.closest("[data-block], [data-region]");
    const tagged = !!el.closest("[data-hot]");
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    const name = where ? where.dataset.block || `region ${where.dataset.region}` : label(el);
    if (ownText) texts.push({ text: ownText.slice(0, 60), color: cs.color, hot: tagged, where: name });
    if (cs.backgroundColor !== "rgba(0, 0, 0, 0)") boxes.push({ color: cs.backgroundColor, hot: tagged, where: name });
  }

  const rows = [...sheet.querySelectorAll(".row")].map((el) => ({
    word: el.dataset.word,
    region: el.dataset.region,
    part: el.dataset.part,
    hot: el.dataset.hot !== undefined,
    text: el.textContent.replace(/\u00a0/g, " "),
    // A row set glyph by glyph in SVG has no box to overflow.
    scrollWidth: el instanceof SVGElement ? 0 : el.scrollWidth,
    clientWidth: el instanceof SVGElement ? 0 : el.clientWidth,
    opacity: Number(getComputedStyle(el).opacity),
    rect: box(el.getBoundingClientRect()),
  }));

  const dots = [...sheet.querySelectorAll(".dots")].map((el) => ({ word: el.dataset.word, region: el.dataset.region, hot: el.dataset.hot !== undefined, rect: box(el.getBoundingClientRect()) }));

  const blocks = [...sheet.querySelectorAll("[data-block]")].map((el) => {
    const cs = getComputedStyle(el);
    const rect = el.dataset.role === "mark" ? box(el.getBoundingClientRect()) : textRect(el);
    // A cover's display name has very large line padding. Check the visible ink
    // above and below its baseline, retaining the browser's actual horizontal layout.
    if (el.dataset.baseline !== undefined) {
      const probe = document.createElement("canvas").getContext("2d");
      probe.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const ink = probe.measureText(el.textContent);
      const baseline = sr.top + Number(el.dataset.baseline);
      rect.top = baseline - ink.actualBoundingBoxAscent;
      rect.bottom = baseline + ink.actualBoundingBoxDescent;
      // Classic Xerox and Spin intentionally crop the foot of the wordmark.
      if (el.dataset.bleed === "bottom" && rect.top < sr.bottom) rect.bottom = Math.min(rect.bottom, sr.bottom);
      rect.height = rect.bottom - rect.top;
    }
    const lh = parseFloat(cs.lineHeight) || rect.height || 1;
    return { name: el.dataset.block, role: el.dataset.role, text: (el.innerText ?? el.textContent).replace(/\s+/g, " ").trim(), rect, lines: Math.round(rect.height / lh), owner: el.dataset.owner || "figure" };
  });

  const figureHot = [...sheet.querySelectorAll("[data-hot]")]
    .filter((el) => !el.closest("[data-owner=render]"))
    .map((el) => el.dataset.word || el.textContent.replace(/ /g, " "));

  const faces = [...document.fonts].map((f) => ({ family: f.family.replace(/["']/g, ""), weight: String(f.weight), status: f.status }));

  const ctx = document.createElement("canvas").getContext("2d");
  const probe = (family) => {
    ctx.font = `700 40px ${family}, monospace`;
    const a = ctx.measureText("Hamburgefontsiv 0123").width;
    ctx.font = "700 40px monospace";
    return a !== ctx.measureText("Hamburgefontsiv 0123").width;
  };

  const hairline = sheet.querySelector("[data-footer]");
  const footerTop = hairline ? hairline.getBoundingClientRect().top : sr.bottom;
  const regions = (window.figure && window.figure.regions) || [];

  // A cover's canvas: the still it should show, the frame it shows, and the still's measurements.
  const cover = window.cover ? { still: window.cover.still, shown: window.coverShown, report: window.cover.report, stamp: window.cover.stamp ?? null } : null;
  // A plate's canvas: the still it should show, the frame it shows, its honest-encoding report, and the labels it
  // drew on the canvas, in sheet px like every other rect here.
  const at = (r) => box({ left: r.left + sr.left, top: r.top + sr.top, right: r.right + sr.left, bottom: r.bottom + sr.top, width: r.right - r.left, height: r.bottom - r.top });
  const plate = window.plate
    ? { still: window.plate.still, shown: window.plateShown, report: window.plate.report, labels: (window.plate.report?.labels ?? []).map((l) => ({ text: l.text, rect: at(l.rect), need: l.need, room: l.room, shown: l.shown })) }
    : null;
  // The layout's chrome cards (a macro plaque): solid panels that hide whatever the canvas draws under them.
  const cards = [...sheet.querySelectorAll("[data-card]")].map((el) => ({ name: el.dataset.card, rect: box(el.getBoundingClientRect()) }));
  // A tiles poster's SVG: every tile's square, where the art ends, the letters set as type, and the colours used.
  const squares = [...sheet.querySelectorAll("[data-tile] > rect")];
  const art = squares.length ? [...squares, ...sheet.querySelectorAll("svg > g > rect")].map((el) => box(el.getBoundingClientRect())) : [];
  const tiles = squares.length
    ? {
        tiles: squares.map((el, i) => ({ rect: art[i], fill: el.getAttribute("fill") })),
        artBottom: Math.max(...art.map((r) => r.bottom)),
        inkedLetters: sheet.querySelectorAll('svg > g[aria-hidden="true"] > text').length,
        fills: [...new Set([...sheet.querySelectorAll("[fill]")].map((el) => el.getAttribute("fill")))],
      }
    : {};
  const metrics = window.__vyoLuminousMetrics ?? null;
  const luminous = metrics && { ...metrics, copy: metrics.copy?.map((c) => ({ ...c, rect: at(c.rect) })) ?? null };

  return { sheet: sr, footerTop, texts, boxes, rows, dots, blocks, regions, figureHot, faces, inter: probe('"Inter Display"') || probe("Inter"), drawn: window.drawn === true, cards, cover, coverError: window.coverError ?? null, plate, plateError: window.plateError ?? null, luminous, luminousError: window.__vyoLuminousError ?? null, ...tiles };
}
