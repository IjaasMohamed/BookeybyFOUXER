import type { NextConfig } from "next";

const config: NextConfig = {
  // The delivery protocol reserves AGENTS.md for the Tech Lead and the Commands section.
  agentRules: false,
  experimental: { agentUpgrade: false, inlineCss: true },
};
export default config;
