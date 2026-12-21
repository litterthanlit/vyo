// The only place vyo runs git. It runs inside someone else's repo, whose config can name programs for git to start.
import { execFileSync } from "node:child_process";

const GUARDS = [
  "core.fsmonitor=false",
  "core.hooksPath=/dev/null",
  // Otherwise `git log` hands a signed commit to the repo's gpg.program.
  "log.showSignature=false",
  // A plain folder in a clone can be a bare repo carrying its own config.
  "safe.bareRepository=explicit",
];

export function gitOutput(dir, args) {
  return execFileSync("git", [...GUARDS.flatMap((g) => ["-c", g]), "-C", dir, ...args], {
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    // A missing object makes git fetch from a promisor remote. Only the variable beats the repo's own
    // protocol.*.allow, and "none" rather than "" because Windows drops empty variables.
    env: { ...process.env, GIT_ALLOW_PROTOCOL: "none" },
  });
}
