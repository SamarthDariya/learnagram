import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build so the same app runs in a Docker container on AWS.
  // See CLAUDE.md → Portability rules.
  output: "standalone",
};

export default nextConfig;
