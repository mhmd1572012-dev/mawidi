import Link from "next/link";
import { BackIcon } from "@/components/brand";
import { toArabicDigits } from "@/lib/format";

export function Steps({ step, back }: { step: 1 | 2 | 3; back?: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex justify-between items-center text-sm">
        {back ? (
          <Link href={back} className="min-h-11 flex items-center gap-1 font-semibold text-ink">
            <BackIcon />
            الخطوة {toArabicDigits(step)} من ٣
          </Link>
        ) : (
          <span className="min-h-11 flex items-center font-semibold">الخطوة {toArabicDigits(step)} من ٣</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-[#E2DFD8]"}`} />
        ))}
      </div>
    </div>
  );
}
