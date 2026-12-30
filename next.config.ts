import type { NextConfig } from "next";

// Cache Components är avstängt: vi använder den tidigare cachemodellen
// (revalidate på /menu, dynamiska adminsidor), som kräver färre Suspense-gränser.
const nextConfig: NextConfig = {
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
