import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { currentOwner } from "@/lib/auth";
import { EmailForm } from "./email-form";

export const metadata = { title: "تسجيل الدخول – موعدي" };

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen flex flex-col">
      <header className="bg-brand text-white px-6 pt-10 pb-9 flex flex-col gap-4.5">
        <Brand light />
        <h1 className="text-[26px] font-bold leading-snug">زبائنك يحجزون بأنفسهم، وأنت تتفرغ لشغلك</h1>
        <ul className="flex flex-col gap-2 text-sm">
          {["رابط حجز خاص بمحلك خلال ٥ دقائق", "تأكيد وتذكير تلقائي بالإيميل يقلل الغياب", "مجاناً حتى ٣٠ حجزاً في الشهر"].map((t) => (
            <li key={t} className="flex gap-2 items-center">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F5B86B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              {t}
            </li>
          ))}
        </ul>
      </header>
      <EmailForm />
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
    </main>
  );
}

async function RedirectIfSignedIn() {
  if (await currentOwner()) redirect("/dashboard");
  return null;
}
