import { createHmac } from "node:crypto";

/**
 * Keeps a public link from running up the API bill. Two daily caps: one per visitor, one for the whole site.
 * Counts live in Redis when it is configured, otherwise in this process's memory.
 */

export interface Counter {
  /** Add one to a key that expires after ttlSeconds, and return the new total. */
  bump(key: string, ttlSeconds: number): Promise<number>;
}

export function memoryCounter(now: () => number = Date.now): Counter {
  const counts = new Map<string, { n: number; until: number }>();
  return {
    async bump(key, ttlSeconds) {
      const t = now();
      if (counts.size > 5000) for (const [k, v] of counts) if (v.until <= t) counts.delete(k);
      const old = counts.get(key);
      const entry = old && old.until > t ? old : { n: 0, until: t + ttlSeconds * 1000 };
      entry.n++;
      counts.set(key, entry);
      return entry.n;
    },
  };
}

/** Upstash Redis over its REST API, so it works from serverless functions without a client library. */
export function redisCounter(url: string, token: string, send: typeof fetch = fetch): Counter {
  return {
    async bump(key, ttlSeconds) {
      const res = await send(`${url.replace(/\/$/, "")}/multi-exec`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, String(ttlSeconds)]]),
        signal: AbortSignal.timeout(3000),
        cache: "no-store",
      });
      const out: unknown = res.ok ? await res.json() : null;
      const n = Array.isArray(out) ? (out[0] as { result?: unknown })?.result : undefined;
      if (typeof n !== "number") throw new Error(`Usage counter failed (${res.status})`);
      return n;
    },
  };
}

type Env = Record<string, string | undefined>;

/**
 * Pick where to count. Returns null when nothing here can count reliably: on Vercel each request may run in
 * a fresh process, so memory would forget, and the site must not spend money it can't keep track of.
 */
export function chooseCounter(env: Env): Counter | null {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) return redisCounter(url, token);
  return env.VERCEL ? null : memoryCounter();
}

/** A whole number from the environment. Anything malformed falls back, so a typo can't remove the cap. */
export function limitFrom(value: string | undefined, fallback: number): number {
  return value !== undefined && /^\d+$/.test(value.trim()) ? Number(value) : fallback;
}

/** A visitor id that can't be turned back into an address, and that changes every day. */
export function visitorId(headers: Headers, day: string, secret: string): string {
  const ip = (headers.get("x-forwarded-for")?.split(",")[0] ?? headers.get("x-real-ip") ?? "").trim().toLowerCase();
  return createHmac("sha256", secret).update(`${day}|${network(ip)}`).digest("hex").slice(0, 24);
}

/** One home connection can use billions of IPv6 addresses, so count its /64 block as one visitor. */
export function network(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip.replace(/^::ffff:/, "") || "unknown";
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}

export type Verdict = { ok: true } | { ok: false; status: number; reason: string };

export async function checkUsage(counter: Counter | null, headers: Headers, env: Env, now = new Date()): Promise<Verdict> {
  const unavailable: Verdict = { ok: false, status: 503, reason: "Reading your own problems is switched off right now. The examples still work." };
  if (!counter) return unavailable;
  const perVisitor = limitFrom(env.DAILY_LIMIT_PER_VISITOR, 10);
  const perSite = limitFrom(env.DAILY_LIMIT_TOTAL, 100);
  const day = now.toISOString().slice(0, 10);
  const ttl = 2 * 24 * 60 * 60;
  try {
    // Visitor first, so someone already over their own limit can't use up everyone else's.
    const visitor = visitorId(headers, day, env.ANTHROPIC_API_KEY ?? "");
    if ((await counter.bump(`freebody:${day}:v:${visitor}`, ttl)) > perVisitor)
      return { ok: false, status: 429, reason: `You've reached today's limit of ${perVisitor} problems. It resets at midnight UTC, and the examples still work.` };
    if ((await counter.bump(`freebody:${day}:total`, ttl)) > perSite)
      return { ok: false, status: 429, reason: "This site has reached its limit for today. It resets at midnight UTC, and the examples still work." };
    return { ok: true };
  } catch (e) {
    console.error("Usage check failed, so the request was refused:", (e as Error).message);
    return unavailable;
  }
}
