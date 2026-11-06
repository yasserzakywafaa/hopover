import { timingSafeEqual } from "crypto";

/**
 * Who may use the MCP connector. One key per person, set in `MCP_KEYS`:
 *   MCP_KEYS="yasser:<long random key>,partner:<long random key>"
 * Revoke someone by removing their entry (takes effect on the next deploy).
 * The person's name is saved on every post they write, so each change is traceable.
 */
export interface McpKey {
  name: string;
  key: string;
}

/** Shorter keys are ignored: they could be guessed. */
export const MIN_KEY_LENGTH = 32;

export const parseMcpKeys = (raw: string | undefined): McpKey[] =>
  (raw ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .flatMap((entry) => {
      const at = entry.indexOf(":");
      const name = entry.slice(0, at).trim();
      const key = entry.slice(at + 1).trim();
      if (at <= 0 || !/^[a-z0-9_-]{1,40}$/i.test(name) || key.length < MIN_KEY_LENGTH) {
        console.error(`❌ MCP_KEYS: ignored an entry (expected "name:key", key at least ${MIN_KEY_LENGTH} characters)`);
        return [];
      }
      return [{ name, key }];
    });

const sameKey = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The key's owner, or undefined. Compares every key in constant time. */
export const findMcpKey = (keys: McpKey[], provided: string | undefined): McpKey | undefined => {
  if (!provided) return undefined;
  let match: McpKey | undefined;
  for (const entry of keys) if (sameKey(entry.key, provided)) match = entry;
  return match;
};
