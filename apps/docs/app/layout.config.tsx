import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { MailshotLogo } from "@/components/brand-mark";

export const baseOptions: BaseLayoutProps = {
  nav: {
    title: <MailshotLogo size={24} />,
    transparentMode: "none",
  },
  themeSwitch: {
    enabled: false,
  },
  links: [
    {
      text: "Studio",
      url: "/#studio",
      active: "none",
    },
    {
      text: "Docs",
      url: "/docs",
      active: "nested-url",
    },
    {
      text: "GitHub",
      url: "https://github.com/mdwt/mailshot",
      external: true,
    },
  ],
  githubUrl: "https://github.com/mdwt/mailshot",
};
