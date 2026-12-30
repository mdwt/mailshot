import type { ReactNode } from "react";
import { SiteHeader } from "@/components/home/site-header";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-white text-zinc-900">
      <SiteHeader />
      {children}
    </div>
  );
}
