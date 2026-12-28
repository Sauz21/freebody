import { describe, expect, test, vi } from "vitest";
import { checkUsage, chooseCounter, limitFrom, memoryCounter, network, redisCounter, visitorId } from "../lib/usage-limit.ts";

const from = (ip: string) => new Headers({ "x-forwarded-for": ip });
const env = { DAILY_LIMIT_PER_VISITOR: "3", DAILY_LIMIT_TOTAL: "5" };

describe("limits", () => {
  test("a visitor is stopped after their own limit, and others are not", async () => {
    const c = memoryCounter();
    for (let i = 0; i < 3; i++) expect((await checkUsage(c, from("1.1.1.1"), env)).ok).toBe(true);
    expect(await checkUsage(c, from("1.1.1.1"), env)).toMatchObject({ ok: false, status: 429, reason: expect.stringContaining("limit of 3") });
    expect((await checkUsage(c, from("2.2.2.2"), env)).ok).toBe(true);
  });
  test("the site limit holds across visitors", async () => {
    const c = memoryCounter();
    for (let i = 0; i < 5; i++) expect((await checkUsage(c, from(`3.3.3.${i}`), env)).ok).toBe(true);
    expect(await checkUsage(c, from("4.4.4.4"), env)).toMatchObject({ ok: false, status: 429, reason: expect.stringContaining("This site") });
  });
  test("a blocked visitor hammering the site can't use up everyone's allowance", async () => {
    const c = memoryCounter();
    for (let i = 0; i < 50; i++) await checkUsage(c, from("1.1.1.1"), env);
    expect((await checkUsage(c, from("2.2.2.2"), env)).ok).toBe(true);
  });
  test("requests arriving together can't slip past the limit", async () => {
    const c = memoryCounter();
    const all = await Promise.all(Array.from({ length: 40 }, (_, i) => checkUsage(c, from(`5.5.5.${i}`), env)));
    expect(all.filter((r) => r.ok)).toHaveLength(5);
  });
  test("a new day starts fresh", async () => {
    const c = memoryCounter();
    for (let i = 0; i < 4; i++) await checkUsage(c, from("1.1.1.1"), env, new Date("2027-01-01T23:59:00Z"));
    expect((await checkUsage(c, from("1.1.1.1"), env, new Date("2027-01-02T00:01:00Z"))).ok).toBe(true);
  });
  test("a limit of zero switches reading off, and a typo keeps the default", async () => {
    expect((await checkUsage(memoryCounter(), from("1.1.1.1"), { DAILY_LIMIT_TOTAL: "0" })).ok).toBe(false);
    for (const bad of [undefined, "", "lots", "-1", "1e9", "Infinity"]) expect(limitFrom(bad, 100)).toBe(100);
  });
});

describe("refuses when it can't count", () => {
  test("on Vercel without Redis", async () => {
    expect(chooseCounter({ VERCEL: "1" })).toBeNull();
    expect(await checkUsage(null, from("1.1.1.1"), env)).toMatchObject({ ok: false, status: 503 });
    expect(chooseCounter({ VERCEL: "1", KV_REST_API_URL: "https://x", KV_REST_API_TOKEN: "t" })).not.toBeNull();
    expect(chooseCounter({})).not.toBeNull();
  });
  test("when Redis is down, rejects the token, or answers with nonsense", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const replies: (typeof fetch)[] = [
      async () => { throw new TypeError("fetch failed"); },
      async () => new Response(JSON.stringify({ error: "WRONGPASS" }), { status: 401 }),
      async () => new Response(JSON.stringify([{ error: "ERR" }])),
    ];
    for (const send of replies) expect(await checkUsage(redisCounter("https://x", "t", send), from("1.1.1.1"), env)).toMatchObject({ ok: false, status: 503 });
    expect(quiet).toHaveBeenCalledTimes(3);
    quiet.mockRestore();
  });
});

test("Redis is asked to count and expire in one step", async () => {
  const send = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify([{ result: 7 }, { result: 1 }])));
  expect(await redisCounter("https://x/", "secret", send as unknown as typeof fetch).bump("k", 60)).toBe(7);
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://x/multi-exec");
  expect(init?.headers).toMatchObject({ Authorization: "Bearer secret" });
  expect(JSON.parse(String(init?.body))).toEqual([["INCR", "k"], ["EXPIRE", "k", "60"]]);
});

describe("visitors", () => {
  test("one IPv6 connection is one visitor", () => {
    expect(network("2001:db8:1:2:aaaa::1")).toBe(network("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee"));
    expect(network("2001:db8:1:2::1")).not.toBe(network("2001:db8:1:3::1"));
    expect(network("::ffff:1.2.3.4")).toBe("1.2.3.4");
    expect(network("")).toBe("unknown");
  });
  test("ids hide the address and change daily", () => {
    const a = visitorId(from("1.2.3.4"), "2027-01-01", "s"), b = visitorId(from("1.2.3.4"), "2027-01-02", "s");
    expect(a).not.toContain("1.2.3.4");
    expect(a).not.toBe(b);
    expect(a).toBe(visitorId(from("1.2.3.4, 9.9.9.9"), "2027-01-01", "s"));
  });
});
