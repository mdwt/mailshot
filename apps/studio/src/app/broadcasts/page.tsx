import * as React from "react";
import type { Metadata } from "next";
import { BroadcastsClient } from "@/components/broadcasts/broadcasts-client";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = {
  title: "Broadcasts",
};

function BroadcastsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between pb-4 hairline-b">
        <Skeleton className="h-7 w-36" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
      <div className="rounded-xl bg-surface-sunken/70 p-5">
        <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}

export default function BroadcastsPage() {
  return (
    <React.Suspense fallback={<BroadcastsFallback />}>
      <BroadcastsClient />
    </React.Suspense>
  );
}
