import type { NextConfig } from "next";

/*
 * Product photos are served from the Supabase project's public Storage bucket, so next/image needs
 * its address. It comes from SUPABASE_URL, which the build reads. When that is a machine on this
 * computer (the local Supabase stack, and so local development and CI), Next's image optimiser must
 * also be allowed to fetch from a local address; a hosted project is never local.
 */
function photoImages(): NextConfig["images"] {
  const raw = process.env.SUPABASE_URL;
  if (!raw) return undefined;
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  return {
    remotePatterns: [
      {
        protocol: url.protocol === "http:" ? "http" : "https",
        hostname: url.hostname,
        port: url.port,
        pathname: "/storage/v1/object/public/product-photos/**",
        search: "",
      },
    ],
    ...(local ? { dangerouslyAllowLocalIP: true } : {}),
  };
}

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: photoImages(),
  async redirects() {
    // Product pages moved from /cakes/[slug] to /shop/[slug] when the catalogue grew beyond cakes.
    return [{ source: "/cakes/:slug", destination: "/shop/:slug", permanent: true }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
