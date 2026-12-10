import Link from "next/link";

const ITEMS = [
  { href: "/dashboard", key: "today", label: "اليوم", icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> },
  { href: "/calendar", key: "calendar", label: "التقويم", icon: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></> },
  { href: "/customers", key: "customers", label: "الزبائن", icon: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0114 0M16 4a4 4 0 010 8M22 21a7 7 0 00-4-6.3" /></> },
  { href: "/setup/services", key: "settings", label: "الإعدادات", icon: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /> },
] as const;

export type OwnerSection = (typeof ITEMS)[number]["key"];

/** Bottom tab bar for the owner's screens. */
export function OwnerNav({ active }: { active: OwnerSection }) {
  return (
    <nav aria-label="التنقل الرئيسي" className="fixed bottom-0 inset-x-0 bg-white border-t border-line z-10">
      <div className="mx-auto max-w-md grid grid-cols-4 h-20 pb-3">
        {ITEMS.map((it) => {
          const on = it.key === active;
          return (
            <Link
              key={it.key}
              href={it.href}
              aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-xs ${on ? "text-brand font-semibold" : "text-muted"}`}
            >
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {it.icon}
              </svg>
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
