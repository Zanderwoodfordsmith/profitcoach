import { Mail } from "lucide-react";

import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

/** Small marks beside a message's time: it also went (or came) by email, or on WhatsApp. */
export function SupportViaEmailMark({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center ${className ?? ""}`}
      title={label}
    >
      <Mail className="h-3 w-3" strokeWidth={2} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function SupportViaWhatsAppMark({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center text-[#25D366]" title={label}>
      <WhatsAppIcon className="h-3 w-3" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
