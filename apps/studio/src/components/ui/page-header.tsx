import * as React from "react";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "@/components/ui/tooltip";

export interface PageHeaderProps {
  title: string;
  /** Optional contextual explanation shown in a quiet info tooltip next to the heading. */
  info?: string;
  /** Optional compact metadata badge or breadcrumb directly above or beside the title. */
  badge?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, info, badge, action, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 pb-4 hairline-b sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="truncate text-xl font-semibold tracking-tight text-balance text-content-primary sm:text-2xl">
          {title}
        </h1>
        {info && <InfoTooltip content={info} label={`About ${title}`} />}
        {badge}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}
