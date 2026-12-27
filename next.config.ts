import type { NextConfig } from "next";

export default {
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
