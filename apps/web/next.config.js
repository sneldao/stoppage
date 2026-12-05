/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@stoppage/sdk", "@stoppage/txline", "@stoppage/quant"],
  // Next 16 builds with Turbopack by default. resolveAlias mirrors the
  // webpack fallback below: @anchor-lang/core's browser build references
  // node builtins in dead code paths (ANCHOR_WALLET file loading) —
  // @pm-amm/sdk pulls anchor into the client bundle for the /pmamm
  // trade panel.
  turbopack: {
    resolveAlias: {
      fs: { browser: "./empty-module.js" },
      path: { browser: "./empty-module.js" },
      os: { browser: "./empty-module.js" },
    },
  },
  webpack: (config) => {
    // wallet-adapter pulls in optional node deps that don't exist in the browser
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      os: false,
    };
    return config;
  },
};

module.exports = nextConfig;
