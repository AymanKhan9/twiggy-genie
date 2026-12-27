import type { NextConfig } from "next";

export default {
  outputFileTracingIncludes: {
    "/api/chat": ["./harness/worker.mjs", "./harness/*/run.mjs", "./harness/*/package*.json"],
    "/api/codex-session": ["./harness/worker.mjs", "./harness/codex/run.mjs", "./harness/codex/package*.json"],
  },
  devIndicators: false, agentRules: false, experimental: { agentUpgrade: false },
  async headers() {
    return [{
      source: "/oauth/authorize",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }];
  },
} satisfies NextConfig;
