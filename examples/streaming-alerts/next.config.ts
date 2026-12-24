import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// `next dev` serves its scripts only to localhost unless the host is listed here.
// Without the tunnel's host, the settings page and the overlay load but never run.
const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;

const nextConfig: NextConfig = {
  allowedDevOrigins: baseUrl ? [new URL(baseUrl).hostname] : [],
  // Request URLs hold the signed settings parameters and the overlay key.
  logging: { incomingRequests: false },
  transpilePackages: ["@fourthwall-examples/ui"],
  turbopack: { root },
};

export default nextConfig;
