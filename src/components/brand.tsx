import Link from "next/link";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 ${light ? "text-white" : "text-ink"}`}>
      <span className={`size-10 rounded-xl grid place-items-center ${light ? "bg-white text-brand" : "bg-brand text-white"}`}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" /></svg>
      </span>
      <span className="text-[22px] font-bold">موعدي</span>
    </Link>
  );
}

export function BackIcon() {
  // In right-to-left layouts "back" points right.
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
  );
}
