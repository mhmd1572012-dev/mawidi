"use client";

import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className={`h-11 px-3.5 rounded-xl text-sm font-semibold ${copied ? "bg-brand text-white" : "bg-brand-soft text-brand"}`}
    >
      {copied ? "تم النسخ" : "نسخ الرابط"}
    </button>
  );
}
