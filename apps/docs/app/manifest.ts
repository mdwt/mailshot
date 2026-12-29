import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mailshot",
    short_name: "Mailshot",
    description:
      "Open-source serverless email platform on AWS with an AI email design studio, 56 React Email blocks, visual Step Functions workflows, scheduled broadcasts, and MCP.",
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
