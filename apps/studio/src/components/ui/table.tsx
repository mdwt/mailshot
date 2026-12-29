import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Responsive table wrapper matching StudioShell's horizontal page padding
 * (px-4 sm:px-6 lg:px-8). Tables sit directly on the page canvas with
 * horizontal row dividers only — never wrapped in cards or outer borders.
 */
export function TableContainer({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("-mx-4 -my-2 overflow-x-auto whitespace-nowrap sm:-mx-6 lg:-mx-8", className)}
    >
      <div className="inline-block min-w-full px-4 py-2 align-middle sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  );
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn("w-full border-collapse text-left text-sm", className)} {...props} />;
}

export function TableHead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("hairline-b", className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-border-subtle", className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn(className)} {...props} />;
}

export function TableHeaderCell({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        "py-2.5 pr-4 text-xs font-medium whitespace-nowrap text-content-tertiary first:pl-0 last:pr-0",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        "py-3 pr-4 text-base text-content-primary first:pl-0 last:pr-0 sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}
