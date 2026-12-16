import Link from "next/link";
import { demoEnabled } from "@/lib/demo";

const steps = [
  { n: "١", title: "سجّل ببريدك الإلكتروني", body: "أدخل اسم محلك ونوع نشاطك. بدون كلمة مرور، فقط رمز يصلك على بريدك." },
  { n: "٢", title: "أضف خدماتك ودوامك", body: "نقترح عليك الخدمات الشائعة لنشاطك، وأنت تعدّل الأسعار وتختار أيام العمل." },
  { n: "٣", title: "شارك الرابط", body: "ضعه في بايو إنستغرام وأرسله لزبائنك، واطبع رمز QR وعلّقه في المحل." },
];

const problems = [
  { title: "رسائل طوال اليوم", body: "\"عندك وقت الساعة ٦؟\" ترد على الجوال بين كل زبون والثاني، وتتأخر على اللي قدامك." },
  { title: "زبون حجز ولم يحضر", body: "حجزت له الوقت ورفضت غيره، وفي النهاية لم يأتِ. ساعة ضاعت بدون دخل." },
  { title: "موعدان في نفس الوقت", body: "المواعيد في دفتر أو في ذاكرتك، وفجأة يصل زبونان معاً وكل واحد متأكد أنه حجز." },
];

const features = [
  { title: "تأكيد وتذكير تلقائي", body: "رسالة تأكيد على بريد الزبون فور الحجز وتذكير قبل الموعد، فيقل الغياب بدون أي جهد منك." },
  { title: "لوحة يومك في جوالك", body: "تعرف مواعيد اليوم والدخل المتوقع والأوقات الفارغة بنظرة واحدة." },
  { title: "لا حجز مزدوج أبداً", body: "كل وقت يُحجز يختفي فوراً من الأوقات المتاحة." },
  { title: "سجل كامل لزبائنك", body: "عدد زيارات كل زبون وآخر زيارة له، وتراسله بضغطة." },
  { title: "استرجع الزبائن الغائبين", body: "نخبرك بمن لم يزرك منذ شهر، وترسل له عرضاً على واتساب." },
  { title: "عربون مسبق", body: "اطلب مبلغاً بسيطاً عند الحجز للخدمات الطويلة حتى يلتزم الزبون." },
];

const plans = [
  { name: "المجانية", price: "٠", features: ["حتى ٣٠ حجزاً في الشهر", "رابط حجز خاص بمحلك", "تأكيد الحجز على البريد"], cta: "ابدأ مجاناً" },
  { name: "الأساسية", price: "٣٩", popular: true, features: ["حجوزات بلا حد", "تذكير تلقائي قبل الموعد", "قائمة الزبائن وسجل زياراتهم"], cta: "جرّبها ١٤ يوماً" },
  { name: "الاحترافية", price: "٩٥", features: ["كل مزايا الأساسية", "حتى ٥ موظفين بجداول منفصلة", "عربون مسبق لمنع الغياب", "عروض واتساب للزبائن الغائبين"], cta: "اشترك الآن" },
];

const faqs = [
  ["هل يحتاج الزبون تحميل تطبيق؟", "لا. الزبون يفتح الرابط من أي جوال ويحجز مباشرة من المتصفح."],
  ["كيف يصل التأكيد والتذكير؟", "نرسلهما إلى بريد الزبون باسم محلك، ولا تحتاج أن تفعل شيئاً. ويصلك أنت بريد بكل حجز جديد أو إلغاء."],
  ["هل أقدر أضيف مواعيد يدوياً؟", "نعم. الزبون الذي يتصل أو يأتي مباشرة تضيفه من التقويم بضغطة."],
  ["ماذا يحدث إذا تجاوزت ٣٠ حجزاً في الباقة المجانية؟", "نخبرك قبلها، وتقدر تترقى في أي وقت. لا تُحذف أي حجوزات."],
];

function Check({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

export default function Home() {
  return (
    <div className="flex flex-col">
      <header className="mx-auto w-full max-w-6xl px-6 py-5 flex flex-wrap justify-between items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <span className="size-10 rounded-xl bg-brand text-white grid place-items-center">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" /></svg>
          </span>
          <span className="text-[22px] font-bold">موعدي</span>
        </Link>
        <nav aria-label="روابط الصفحة" className="flex flex-wrap items-center gap-6 text-[15px]">
          <a href="#how" className="text-ink">كيف يعمل</a>
          <a href="#features" className="text-ink">المزايا</a>
          <a href="#pricing" className="text-ink">الأسعار</a>
          <Link href="/login" className="h-11 px-4.5 rounded-xl bg-brand text-white font-semibold grid place-items-center">ابدأ مجاناً</Link>
        </nav>
      </header>

      <section className="mx-auto w-full max-w-6xl px-6 pt-12 pb-18 flex flex-wrap items-center gap-12">
        <div className="flex-[1_1_460px] flex flex-col gap-5.5">
          <span className="self-start text-sm font-semibold px-3.5 py-1.5 rounded-full bg-amber-soft text-[#7A4113]">للحلاقين والصالونات والعيادات والمدربين</span>
          <h1 className="text-4xl md:text-[52px] leading-tight font-bold">زبائنك يحجزون بأنفسهم، وأنت تتفرغ لشغلك</h1>
          <p className="text-lg md:text-[19px] leading-loose text-[#4A5055] max-w-xl">
            رابط حجز واحد لمحلك تضعه في إنستغرام وواتساب. الزبون يختار الخدمة والوقت في ٢٠ ثانية، ويصله تذكير تلقائي على بريده قبل موعده.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="h-14 px-7 rounded-2xl bg-brand text-white text-[17px] font-semibold grid place-items-center">أنشئ رابط محلك مجاناً</Link>
            {demoEnabled() && (
              <Link href="/salon-ahmed" className="h-14 px-6 rounded-2xl bg-white border border-line text-ink text-[17px] font-semibold grid place-items-center">شاهد مثالاً حياً</Link>
            )}
          </div>
          <span className="text-sm text-muted">بدون بطاقة بنكية · الإعداد في ٥ دقائق · إلغاء في أي وقت</span>
        </div>
        <div className="flex-[1_1_360px] flex justify-center">
          <div className="w-80 rounded-[36px] bg-ink p-3">
            <div className="rounded-[26px] bg-sand overflow-hidden">
              <div className="bg-brand text-white px-4.5 py-5.5 flex gap-3 items-center">
                <span className="size-12 rounded-2xl bg-white text-brand grid place-items-center font-bold text-xl">أ</span>
                <span className="flex flex-col"><span className="font-bold">صالون أحمد للحلاقة</span><span className="text-xs opacity-90">حي النخيل · مفتوح الآن</span></span>
              </div>
              <div className="p-4 flex flex-col gap-2.5 text-sm">
                <span className="font-bold">اختر الخدمة</span>
                <span className="bg-white border-2 border-brand rounded-xl p-3 flex justify-between"><span className="font-semibold">قص شعر</span><span className="font-bold">٤٠ ر.س</span></span>
                <span className="bg-white border-2 border-line rounded-xl p-3 flex justify-between"><span className="font-semibold">تهذيب اللحية</span><span className="font-bold">٢٥ ر.س</span></span>
                <span className="font-bold mt-1">اليوم · الخميس</span>
                <span className="grid grid-cols-3 gap-1.5 text-[13px]">
                  <span className="h-9.5 rounded-lg bg-[#ECEAE4] text-[#8A8F94] grid place-items-center line-through">٤:٠٠</span>
                  <span className="h-9.5 rounded-lg bg-brand text-white grid place-items-center font-semibold">٥:٣٠</span>
                  <span className="h-9.5 rounded-lg bg-white border-[1.5px] border-[#C9C5BC] grid place-items-center">٦:٠٠</span>
                </span>
                <span className="h-11.5 rounded-xl bg-brand text-white grid place-items-center font-semibold mt-1">تأكيد الحجز</span>
              </div>
              <div className="mx-4 mb-4 bg-wa rounded-xl px-3 py-2.5 text-xs leading-relaxed text-[#1F4D2E]">تذكير: موعدك اليوم الساعة ٥:٣٠ م في صالون أحمد.</div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white border-y border-line">
        <div className="mx-auto max-w-6xl px-6 py-18 flex flex-col gap-9">
          <h2 className="text-3xl md:text-4xl font-bold text-center">هل يحدث هذا في محلك؟</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {problems.map((p) => (
              <div key={p.title} className="p-6 rounded-2xl bg-sand flex flex-col gap-2.5">
                <h3 className="text-xl font-bold">{p.title}</h3>
                <p className="leading-loose text-[#4A5055]">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto w-full max-w-6xl px-6 py-20 flex flex-col gap-10">
        <div className="text-center flex flex-col gap-2.5">
          <h2 className="text-3xl md:text-4xl font-bold">ابدأ في ٣ خطوات</h2>
          <p className="text-lg text-[#4A5055]">لا تحتاج خبرة تقنية. إذا كنت تستخدم واتساب، تقدر تستخدم موعدي.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.n} className="p-7 rounded-3xl bg-white border border-line flex flex-col gap-3">
              <span className="size-12 rounded-full bg-brand text-white grid place-items-center text-xl font-bold">{s.n}</span>
              <h3 className="text-[21px] font-bold">{s.title}</h3>
              <p className="leading-loose text-[#4A5055]">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="bg-brand text-white">
        <div className="mx-auto max-w-6xl px-6 py-20 flex flex-col gap-10">
          <h2 className="text-3xl md:text-4xl font-bold text-center">كل ما يحتاجه محلك في مكان واحد</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="p-6 rounded-2xl bg-white/8 border border-white/16 flex flex-col gap-2">
                <h3 className="text-[19px] font-bold">{f.title}</h3>
                <p className="text-[15px] leading-loose text-[#D8E8E6]">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto w-full max-w-6xl px-6 py-20 flex flex-col gap-10">
        <div className="text-center flex flex-col gap-2.5">
          <h2 className="text-3xl md:text-4xl font-bold">أسعار بسيطة وواضحة</h2>
          <p className="text-lg text-[#4A5055]">زبونان لا يغيبان عن موعدهما يغطيان سعر الاشتراك كاملاً.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.name} className={`p-7 rounded-3xl bg-white flex flex-col gap-4 ${p.popular ? "border-2 border-brand" : "border border-line"}`}>
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-bold">{p.name}</h3>
                {p.popular && <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-amber text-ink">الأكثر طلباً</span>}
              </div>
              <div className="flex items-baseline gap-1.5"><span className="text-[40px] font-bold">{p.price}</span><span className="text-[15px] text-muted">ر.س / شهر</span></div>
              <ul className="flex flex-col gap-2.5 flex-1">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5 items-center text-[15px]"><Check className="text-brand" />{f}</li>
                ))}
              </ul>
              <Link href="/login" className={`h-12.5 rounded-xl font-semibold grid place-items-center ${p.popular ? "bg-brand text-white" : "bg-white border-[1.5px] border-[#C9C5BC] text-ink"}`}>{p.cta}</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border-t border-line">
        <div className="mx-auto max-w-3xl px-6 py-18 flex flex-col gap-3.5">
          <h2 className="text-3xl font-bold text-center mb-3">أسئلة شائعة</h2>
          {faqs.map(([q, a], i) => (
            <details key={q} open={i === 0} className="group rounded-2xl border border-line bg-sand">
              <summary className="min-h-15 px-5 py-4 flex justify-between items-center gap-3 cursor-pointer list-none text-[17px] font-semibold">
                {q}
                <span aria-hidden="true" className="text-2xl text-muted group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="px-5 pb-4.5 leading-loose text-[#4A5055]">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="rounded-[28px] bg-ink text-white px-8 py-14 flex flex-col items-center gap-4.5 text-center">
          <h2 className="text-3xl md:text-4xl font-bold leading-snug">جهّز رابط محلك الآن، واستقبل أول حجز اليوم</h2>
          <p className="text-lg text-[#C9CDD1]">مجاني حتى ٣٠ حجزاً في الشهر. لا تحتاج بطاقة بنكية.</p>
          <Link href="/login" className="h-14 px-8 rounded-2xl bg-[#F5B86B] text-ink text-[17px] font-bold grid place-items-center">ابدأ مجاناً</Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-7 flex flex-wrap justify-between gap-4 text-sm text-muted">
          <span>© ٢٠٢٦ موعدي. جميع الحقوق محفوظة.</span>
          <span className="flex gap-5"><a href="#" className="text-muted">الشروط</a><a href="#" className="text-muted">الخصوصية</a><a href="#" className="text-muted">تواصل معنا</a></span>
        </div>
      </footer>
    </div>
  );
}
