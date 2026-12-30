import type { NextConfig } from "next";

const SERVER_EXTERNALS = new Set([
  "@mailshot/email-components",
  "@mailshot/sdk",
  "@mailshot/sdk/admin",
]);

const nextConfig: NextConfig = {
  transpilePackages: ["@mailshot/shared", "@mailshot/ai"],
  serverExternalPackages: [
    "@mailshot/sdk",
    "@mailshot/email-components",
    "@json-render/react-email",
    "@react-email/components",
    "@react-email/render",
    "esbuild",
  ],
  webpack(config, { isServer }) {
    if (isServer) {
      const existing = Array.isArray(config.externals)
        ? config.externals
        : config.externals
          ? [config.externals]
          : [];
      config.externals = [
        (data: { request?: string }, callback: (err?: Error | null, result?: string) => void) => {
          if (data.request && SERVER_EXTERNALS.has(data.request)) {
            return callback(null, `commonjs ${data.request}`);
          }
          return callback();
        },
        ...existing,
      ];
    }
    return config;
  },
};

export default nextConfig;
