import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@mailshot/shared", "@mailshot/sdk", "@mailshot/ai"],
  serverExternalPackages: [
    "@aws-sdk/*",
    "esbuild",
    "@mailshot/email-components",
    "@json-render/react-email",
    "@react-email/components",
    "@react-email/render",
  ],
};

export default nextConfig;
