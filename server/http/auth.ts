import { createHash, timingSafeEqual } from "node:crypto";

const LOCAL_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function tokenMatches(token: string | undefined, expected: string | undefined): boolean {
  if (!token || !expected) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(token), digest(expected));
}

/**
 * The Pi's own browser needs no token. The host name is checked too, because a
 * website can point its own domain at 127.0.0.1 and ride on a local browser.
 */
export function isAllowed(
  req: { ip: string; host: string; token?: string | undefined },
  expected: string | undefined,
): boolean {
  const local = LOCAL_ADDRESSES.has(req.ip) && LOCAL_NAMES.has(req.host.replace(/:\d+$/, "").toLowerCase());
  return local || tokenMatches(req.token, expected);
}
