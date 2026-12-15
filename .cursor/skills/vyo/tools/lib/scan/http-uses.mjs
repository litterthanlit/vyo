import { JS_EXT } from "./files.mjs";
import { matchSegs, normalizedSegments, normRoutePath, segSuffixMatch } from "./routes.mjs";
import { extname } from "./util.mjs";

// Where a "/path" literal is a link, a redirect or a server-side mount rather than a request.
const NAV_BEFORE = /(?:\bhref|\bto|\bnavigate|\bredirect|\bpush|\breplace|\bpermanentRedirect|\brevalidatePath|\bredirectTo|\bcallbackUrl|\bprefetch|\.use|\.register|\.mount|\.route)\s*[=:(]?\s*\{?\s*$/;
const ASSET_TAIL = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|map|woff2?|ttf|otf|mp[34]|webm|pdf|txt|xml|html|md|zip)$/i;
const TRPC_RE = /\b(?:api|trpc|client|utils|caller)\.(\w+)\.(\w+)\.(?:useQuery|useSuspenseQuery|useInfiniteQuery|useMutation|query|mutate|mutateAsync|fetch|prefetch|ensureData|invalidate|setData|useSubscription|subscribe)\b/g;

const node = () => ({ children: new Map(), endpoints: [] });

// Index paths from the right because either side may omit a mount prefix.
// Keep distinct facts at the same leaf (parameter names and package suffixes).
function indexEndpoints(endpoints) {
  const root = node();
  for (const { id, files } of endpoints) {
    const path = normRoutePath(id.slice("endpoint:".length));
    const segments = normalizedSegments(path);
    let branch = root;
    for (let i = segments.length - 1; i >= 0; i--) {
      const key = segments[i];
      if (!branch.children.has(key)) branch.children.set(key, node());
      branch = branch.children.get(key);
    }
    branch.endpoints.push({ id, files: new Set(files), path, segments });
  }
  return root;
}

// A shorter endpoint can end anywhere along the walk. Once the literal
// runs out, every longer endpoint below that branch is also a candidate.
function* candidates(root, segments) {
  const pending = [[root, segments.length]];
  while (pending.length) {
    const [branch, depth] = pending.pop();
    yield* branch.endpoints;
    const key = segments[depth - 1];
    if (depth <= 0 || key === "*") {
      for (const child of branch.children.values()) pending.push([child, depth - 1]);
    } else {
      const exact = branch.children.get(key);
      const wildcard = branch.children.get("*");
      if (exact) pending.push([exact, depth - 1]);
      if (wildcard) pending.push([wildcard, depth - 1]);
    }
  }
}

function requestPath(code, { value, pos }) {
  if (!value.startsWith("/") || value.startsWith("//") || /[\s<>]/.test(value)) return null;
  const path = value.replace(/\u0001/g, "[p]").split(/[?#]/, 1)[0];
  if (ASSET_TAIL.test(path) || NAV_BEFORE.test(code.slice(Math.max(0, pos - 40), pos))) return null;
  const normalized = normRoutePath(path);
  // A catch-all such as "/api/:path*" declares a pattern, not a request.
  return normalized.includes("[...") ? null : normalized;
}

function bestMatches(index, screens, file, path) {
  const segments = normalizedSegments(path);
  if (!segments.some((s) => s !== "*")) return [];
  const isScreen = screens.has(segments.join("/"));
  let best = Infinity;
  const ids = [];
  for (const endpoint of candidates(index, segments)) {
    if (endpoint.files.has(file) || (isScreen && endpoint.path !== path)) continue;
    const score = segSuffixMatch(segments, endpoint.segments);
    if (score === null || score > best) continue;
    if (score < best) {
      best = score;
      ids.length = 0;
    }
    ids.push(endpoint.id);
  }
  return ids;
}

export function detectHttpUses(sources, facts, add) {
  const endpoints = facts.filter((f) => f.kind === "endpoint");
  if (!endpoints.length) return;
  const index = indexEndpoints(endpoints);
  const screens = new Set(facts.filter((f) => f.kind === "screen").map((f) => matchSegs(f.id.slice("screen:".length)).join("/")));
  const trpcIds = new Set(endpoints.filter((e) => e.id.startsWith("endpoint:/trpc/")).map((e) => e.id));

  for (const [file, src] of sources) {
    if (!JS_EXT.has(extname(file))) continue;
    const paths = new Set();
    for (const literal of (src.strings ?? []).slice(0, 400)) {
      const path = requestPath(src.code, literal);
      if (path) paths.add(path);
    }
    for (const path of paths) {
      for (const id of bestMatches(index, screens, file, path)) add(file, id, "http");
    }
    if (!trpcIds.size) continue;
    for (const [, router, procedure] of src.code.matchAll(TRPC_RE)) {
      const id = `endpoint:/trpc/${router}.${procedure}`;
      if (trpcIds.has(id)) add(file, id, "http");
    }
  }
}
