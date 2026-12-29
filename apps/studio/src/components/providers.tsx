"use client";

import * as React from "react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={500} skipDelayDuration={300}>
        {children}
        <Toaster
          position="bottom-right"
          duration={4000}
          toastOptions={{
            classNames: {
              toast:
                "bg-surface-raised text-content-primary border border-border-subtle shadow-overlay rounded-xl text-sm",
              description: "text-content-secondary",
              actionButton: "bg-accent text-accent-foreground rounded-md font-medium",
              cancelButton: "bg-surface-sunken text-content-secondary rounded-md font-medium",
            },
          }}
        />
      </TooltipProvider>
    </ThemeProvider>
  );
}
