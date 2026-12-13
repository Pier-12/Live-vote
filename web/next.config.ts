import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components et Partial Prefetching (activés par défaut par create-next-app) sont retirés :
  // toutes les pages dépendent de l'utilisateur connecté, donc elles sont dynamiques par nature.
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
