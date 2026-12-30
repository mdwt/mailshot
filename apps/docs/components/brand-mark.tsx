import Image from "next/image";

interface MailshotMarkProps {
  className?: string;
  size?: number;
}

export function MailshotMark({ className, size = 24 }: MailshotMarkProps) {
  return (
    <Image
      src="/icon-128.png"
      alt=""
      width={size}
      height={size}
      unoptimized
      priority
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size }}
    />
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
