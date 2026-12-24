import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const nextConfig: NextConfig = {
  transpilePackages: ["@fourthwall-examples/ui"],
  turbopack: { root },
  // In development, Next.js prints request URLs. Here they carry the authorization code and the public token.
  logging: { incomingRequests: false },
};

export default nextConfig;
