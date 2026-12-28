import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname);

const config: NextConfig = {
  // Pin the root so Next doesn't pick up a stray lockfile from a parent folder.
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default config;
