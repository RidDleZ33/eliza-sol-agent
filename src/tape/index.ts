// Market tape recorder entry point
// Usage: bun src/tape/index.ts

// Ops: daily tape.log rotation, keep 3 dated copies — same in-desk mechanism
// as the desk's swarm.log (src/utils/logrotate.ts; no cron on this box and
// tape.sh rotation was start-only + mv-into-live-handle). tape.log is a
// shell `>>` target, so copy-then-truncate is the safe method.
import { rotateAtStartIfOversized, startLogRotation } from "../utils/logrotate.ts";

{
  const logPath = `${process.cwd()}/tape.log`;
  rotateAtStartIfOversized(logPath); // legacy >1MB-at-start move, kept
  startLogRotation({ logPath });
}

import "./recorder";
