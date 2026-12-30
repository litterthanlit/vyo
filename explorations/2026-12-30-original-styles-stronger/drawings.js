// The two drawings, as clean closed faces. Each face knows, for any point on the sheet, two numbers:
//   t  0 at the lit edge of the face, 1 where the light has died
//   r  0 at the nose (or bow), 1 at the far end
// Every style lights the same faces from t and r, so nothing is ever drawn outside an outline.
(function () {
  const P = (pts) => "M" + pts.map((p) => p.join(" ")).join("L") + "Z";

  // Hypher: the folded glider. Nose T top right; wing, inner fold, red fold, then open air, then the keel wing.
  const T = [796, 44], A = [30, 402], B = [334, 516], C = [382, 700], D = [474, 812], K = [530, 884], E = [812, 1146];
  const tri = (id, ink, a, b, extra) => ({
    id, ink, d: P([T, a, b]), tri: [T, a, b],
    at(x, y) {
      const den = (a[0] - T[0]) * (b[1] - T[1]) - (b[0] - T[0]) * (a[1] - T[1]);
      const la = ((x - T[0]) * (b[1] - T[1]) - (b[0] - T[0]) * (y - T[1])) / den;
      const lb = ((a[0] - T[0]) * (y - T[1]) - (x - T[0]) * (a[1] - T[1])) / den;
      const r = la + lb;
      return [r > 1e-4 ? lb / r : 0, r];
    }, ...extra,
  });
  const hypher = {
    faces: [tri("wing", "ice", A, B), tri("inner", "deep", B, C), tri("keel", "violet", K, E), tri("fold", "red", C, D)],
  };

  // Redis: the key, bow top left and bit bottom right, so the words keep the same pocket as the glider's.
  // Drawn upright in local units (from collage/redis.json), then mirrored, turned and enlarged.
  const S = 1.22, PHI = (-28 * Math.PI) / 180, OX = 306, OY = 318, LX = 420, LY = 228;
  const cos = Math.cos(PHI), sin = Math.sin(PHI);
  const fwd = (x, y) => { const u = -(x - LX) * S, v = (y - LY) * S; return [OX + u * cos - v * sin, OY + u * sin + v * cos]; };
  const inv = (x, y) => { const p = x - OX, q = y - OY; const u = p * cos + q * sin, v = -p * sin + q * cos; return [LX - u / S, LY + v / S]; };
  const m = [-S * cos, -S * sin, -S * sin, S * cos];
  const matrix = [m[0], m[1], m[2], m[3], OX - m[0] * LX - m[2] * LY, OY - m[1] * LX - m[3] * LY];
  const loc = (id, ink, d, f, extra) => ({ id, ink, d, matrix, at: (x, y) => f(...inv(x, y)), ...extra });
  const SEAM = 2.02;
  const redis = {
    faces: [
      loc("bow", "ice", "M420 6a222 222 0 1 1 0 444 222 222 0 1 1 0-444M420 66a93 93 0 1 0 0 186 93 93 0 1 0 0-186",
        (x, y) => { let a = (Math.atan2(y - LY, x - LX) - SEAM) / (2 * Math.PI); a -= Math.floor(a); return [a, Math.hypot(x - LX, y - LY) / 222]; }, { ring: true, under: ["collar"] }),
      loc("blade", "ice", "M357 470H424V889L419 895L357 838V793H252V712H357V647H222V553H357Z", (x, y) => [Math.min(1, Math.max(0, (424 - x) / 202)), (y - 470) / 425], { blade: true, under: ["collar"] }),
      loc("edge", "violet", "M424 470H483V838L424 889Z", (x, y) => [Math.min(1, Math.max(0, (483 - x) / 59)), (y - 470) / 425], { under: ["collar"] }),
      loc("collar", "red", "M300 384H540V474H300Z", (x, y) => [Math.min(1, Math.max(0, (540 - x) / 240)), (y - 384) / 90]),
    ],
  };
  window.DRAWINGS = { hypher, redis };
})();
