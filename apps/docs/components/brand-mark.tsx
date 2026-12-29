import { useId } from "react";

interface MailshotMarkProps {
  className?: string;
  size?: number;
}

export function MailshotMark({ className, size = 24 }: MailshotMarkProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const bgId = `ms-bg-${id}`;
  const sheenId = `ms-sheen-${id}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={sheenId} x1="32" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#2563EB" />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${sheenId})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="15.5" stroke="#FFFFFF" strokeOpacity="0.2" />
      <path
        d="M15.5 23.2C15.5 20.6 18.2 19.0 20.5 20.1L48.6 33.4C50.9 34.5 50.9 37.8 48.6 38.9L20.5 52.2C18.2 53.3 15.5 51.6 15.5 49.0V39.6L35.2 36.1L15.5 32.6V23.2Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
        transform="translate(0 -4.2)"
      />
      <path d="M15.5 28.4L35.2 31.9L15.5 35.4V28.4Z" fill="#BFDBFE" />
    </svg>
  );
}

interface MailshotLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
}

export function MailshotLogo({ className, size = 24, showWordmark = true }: MailshotLogoProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-sans text-[15px] font-semibold tracking-[-0.02em] text-[#18181b] ${className ?? ""}`}
    >
      <MailshotMark size={size} className="shrink-0" />
      {showWordmark ? <span>Mailshot</span> : null}
    </span>
  );
}
