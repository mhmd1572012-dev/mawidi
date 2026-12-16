# موعدي – Mawidi

نظام حجز مواعيد للمحلات الصغيرة (حلاقين، صالونات، عيادات) مع تذكير على واتساب.

## التشغيل

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # اختبارات منطق المواعيد ومُرسِل واتساب
```

يتطلب Node.js 22 أو أحدث. قاعدة البيانات Postgres:

- **محلياً** بلا أي إعداد: يعمل PGlite (Postgres مدمج) ويحفظ البيانات في `data/pglite`.
- **في الإنتاج**: Neon عبر Vercel، من المتغير `DATABASE_URL`.

الجداول تُنشأ تلقائياً عند أول طلب، مع محل تجريبي `/salon-ahmed` يدخل صاحبه بالرقم 0500000000.

## الصفحات

| المسار | الوصف |
|---|---|
| `/` | الصفحة التسويقية |
| `/salon-ahmed` | صفحة الحجز للزبون (المحل التجريبي) |
| `/salon-ahmed/b/<code>` | تأكيد الحجز وإلغاؤه |
| `/login` | دخول صاحب المحل برقم الجوال ورمز تحقق |
| `/setup` → `/setup/services` → `/setup/ready` | إعداد المحل لأول مرة (البيانات، الخدمات والدوام، الرابط) |
| `/dashboard` | لوحة صاحب المحل (تتطلب تسجيل الدخول) |

المحل التجريبي `salon-ahmed` يملكه الرقم `0500000000`.

## متغيرات البيئة

| المتغير | الاستخدام |
|---|---|
| `NEXT_PUBLIC_BASE_URL` | عنوان الموقع في الروابط والرسائل (الافتراضي `http://localhost:3000`) |
| `DATABASE_URL` | رابط Postgres المستضاف (يضيفه Vercel عند ربط Neon). بدونه يعمل PGlite محلياً |
| `MAWIDI_PGLITE` | مجلد PGlite المحلي (الافتراضي `data/pglite`)، أو `memory` لقاعدة مؤقتة في الذاكرة |
| `MAWIDI_SEED_DEMO=0` | عدم إنشاء المحل التجريبي |
| `MAWIDI_INSECURE_COOKIES=1` | يسمح بكوكي الجلسة على http في وضع الإنتاج (للتجربة المحلية فقط) |
| `WHATSAPP_TOKEN` | توكن دائم لمستخدم نظام (System User) في Meta Business بصلاحية `whatsapp_business_messaging`. بدونه وبدون المتغير التالي تبقى الرسائل في جدول `messages` ولا تُرسل، ويتوقف دخول أصحاب المحلات في الإنتاج |
| `WHATSAPP_PHONE_NUMBER_ID` | معرّف رقم واتساب المُرسِل (Phone number ID) من WhatsApp Manager، وليس رقم الجوال نفسه |
| `WHATSAPP_TEMPLATE_CONFIRMATION` | اسم قالب التأكيد (الافتراضي `mawidi_booking_confirmation`) |
| `WHATSAPP_TEMPLATE_REMINDER` | اسم قالب التذكير (الافتراضي `mawidi_booking_reminder`) |
| `WHATSAPP_OTP_TEMPLATE` | اسم قالب المصادقة المعتمد (الافتراضي `mawidi_login_code`) |
| `WHATSAPP_TEMPLATE_LANG` | لغة القوالب (الافتراضي `ar`) |
| `WHATSAPP_API_VERSION` | إصدار Graph API (الافتراضي `v26.0`) |

## البنية

- `src/lib/slots.ts`: حساب الأوقات المتاحة (منطق صافٍ ومُختبر).
- `src/lib/repo.ts`: كل قراءة وكتابة على قاعدة البيانات. الحجز يُعاد فحصه داخل transaction لمنع الحجز المزدوج.
- `src/lib/notify.ts`: رسائل واتساب (تأكيد فوري + تذكير قبل الموعد بساعتين)، تُحفظ في جدول `messages` داخل نفس transaction الحجز.
- `src/lib/outbox.ts`: يرسل الرسائل المستحقة عبر WhatsApp Cloud API (`src/lib/whatsapp.ts`). يتخطى رسائل الحجوزات الملغاة أو التي بدأ موعدها، ويعيد المحاولة عند الأخطاء المؤقتة (حتى ٥ مرات)، ويتوقف دون استهلاك المحاولات إذا كان الإعداد خاطئاً (توكن منتهٍ أو قالب غير موجود).
- `src/app/api/messages/deliver/route.ts`: دالة خاصة يشغّلها Vercel Schedules كل ١٥ دقيقة (`vercel.json`). التأكيد لا ينتظرها: يُرسل فور الحجز.
- `src/lib/login-code.ts`: يرسل رمز الدخول عبر `src/lib/whatsapp.ts` بقالب مصادقة (Authentication) مع زر نسخ الرمز.
- `src/lib/auth.ts`: رمز دخول من ٦ أرقام يُحفظ مشفراً (hash)، ٥ محاولات كحد أقصى، صالح ١٠ دقائق، وجلسة في كوكي httpOnly لمدة ٣٠ يوماً.
- `src/lib/db.ts`: الاتصال بـ Postgres (`pg` في الإنتاج، PGlite محلياً)، وإنشاء الجداول.

## ربط واتساب

1. في [Meta for Developers](https://developers.facebook.com/) أنشئ تطبيقاً من نوع Business وأضف له منتج WhatsApp، واربط رقم المحل أو رقم موعدي.
2. في WhatsApp Manager أنشئ القالبين التاليين بفئة **Utility** ولغة **Arabic (ar)**، بنفس النص حرفياً (موجود أيضاً في `src/lib/whatsapp-templates.ts`):
   - `mawidi_booking_confirmation`:
     `أهلاً {{1}}، تم تأكيد حجزك في {{2}} يوم {{3}}.`
     `للإلغاء أو التعديل: {{4}}`
     `نتشرف بزيارتك.`
   - `mawidi_booking_reminder`:
     `تذكير: موعدك في {{1}} اليوم الساعة {{2}}. نراك قريباً!`
     `إذا لن تستطيع الحضور: {{3}}`
     `شكراً لك.`
3. أنشئ System User في Business Settings وولّد له توكناً دائماً، ثم أضف `WHATSAPP_TOKEN` و`WHATSAPP_PHONE_NUMBER_ID` في متغيرات بيئة مشروع Vercel وأعد النشر.
4. لرمز الدخول: أنشئ قالباً من فئة **Authentication** باسم `mawidi_login_code` ولغة `ar` مع زر **Copy code**. الرمز لا يظهر على الشاشة في الإنتاج أبداً؛ إن لم تُضبط متغيرات واتساب أو فشل الإرسال يتوقف الدخول برسالة واضحة. في التطوير المحلي بلا متغيرات واتساب يظهر الرمز على الشاشة.
5. للتجربة بعد النشر: `vercel schedules invoke deliver-whatsapp`، وتظهر النتيجة في سجلات الدالة.

على باقة Hobby في Vercel يعمل الجدول كل ١٥ دقيقة مع تأخير عشوائي حتى ١٥ دقيقة، فقد يصل التذكير قبل الموعد بساعة ونصف تقريباً بدل ساعتين. على Pro يمكن تشغيله كل دقيقة.

## الخطوات القادمة

1. ربط نطاق خاص (دومين) بالموقع.
2. الاشتراكات والدفع (الباقات المجانية/الأساسية/الاحترافية).
