# موعدي – Mawidi

نظام حجز مواعيد للمحلات الصغيرة (حلاقين، صالونات، عيادات) مع تأكيد وتذكير على البريد الإلكتروني (وواتساب لاحقاً).

## التشغيل

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # اختبارات منطق المواعيد والبريد وواتساب
```

يتطلب Node.js 22 أو أحدث. قاعدة البيانات Postgres:

- **محلياً** بلا أي إعداد: يعمل PGlite (Postgres مدمج) ويحفظ البيانات في `data/pglite`.
- **في الإنتاج**: Neon عبر Vercel، من المتغير `DATABASE_URL`.

الجداول تُنشأ تلقائياً عند أول طلب. في التطوير يُنشأ أيضاً محل تجريبي `/salon-ahmed`، ولا يُنشأ في الإنتاج إلا بـ `MAWIDI_SEED_DEMO=1`.

## الصفحات

| المسار | الوصف |
|---|---|
| `/` | الصفحة التسويقية |
| `/salon-ahmed` | صفحة الحجز للزبون (المحل التجريبي) |
| `/salon-ahmed/b/<code>` | تأكيد الحجز وإلغاؤه |
| `/login` | دخول صاحب المحل ببريده الإلكتروني ورمز يصله عليه (وهو أيضاً طريقة استعادة الحساب) |
| `/account/email` | إضافة البريد أو تغييره برمز تحقق (لأصحاب المحلات المسجلين سابقاً بالجوال) |
| `/setup` → `/setup/services` → `/setup/ready` | إعداد المحل لأول مرة (البيانات، الخدمات والدوام، الرابط) |
| `/dashboard` | لوحة صاحب المحل (تتطلب تسجيل الدخول) |


## متغيرات البيئة

| المتغير | الاستخدام |
|---|---|
| `NEXT_PUBLIC_BASE_URL` | عنوان الموقع في الروابط والرسائل (الافتراضي `http://localhost:3000`) |
| `DATABASE_URL` | رابط Postgres المستضاف (يضيفه Vercel عند ربط Neon). بدونه يعمل PGlite محلياً |
| `MAWIDI_PGLITE` | مجلد PGlite المحلي (الافتراضي `data/pglite`)، أو `memory` لقاعدة مؤقتة في الذاكرة |
| `MAWIDI_SEED_DEMO` | المحل التجريبي ورابطه في الصفحة الرئيسية. الافتراضي: يعمل في التطوير ومتوقف في الإنتاج. `1` لتشغيله، `0` لإيقافه |
| `GMAIL_USER` | إيميل Gmail الذي تُرسل منه الرسائل |
| `GMAIL_APP_PASSWORD` | كلمة مرور تطبيق من https://myaccount.google.com/apppasswords (تحتاج تفعيل التحقق بخطوتين). حد Gmail حوالي ٥٠٠ رسالة يومياً |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | بديل Gmail: أي خادم SMTP |
| `RESEND_API_KEY` | بديل: Resend، يحتاج دوميناً موثّقاً. إذا وُجد يُستخدم بدل SMTP |
| `EMAIL_FROM` | اسم وعنوان المُرسِل، مثل `مواعيدي <no-reply@example.com>` (الافتراضي: إيميل Gmail باسم "مواعيدي") |
| `MAWIDI_INSECURE_COOKIES=1` | يسمح بكوكي الجلسة على http في وضع الإنتاج (للتجربة المحلية فقط) |
| `WHATSAPP_TOKEN` | (لاحقاً) توكن دائم لمستخدم نظام (System User) في Meta Business بصلاحية `whatsapp_business_messaging`. بدونه وبدون المتغير التالي لا تُجهّز رسائل واتساب أصلاً |
| `WHATSAPP_PHONE_NUMBER_ID` | معرّف رقم واتساب المُرسِل (Phone number ID) من WhatsApp Manager، وليس رقم الجوال نفسه |
| `WHATSAPP_TEMPLATE_CONFIRMATION` | اسم قالب التأكيد (الافتراضي `mawidi_booking_confirmation`) |
| `WHATSAPP_TEMPLATE_REMINDER` | اسم قالب التذكير (الافتراضي `mawidi_booking_reminder`) |
| `WHATSAPP_TEMPLATE_LANG` | لغة القوالب (الافتراضي `ar`) |
| `WHATSAPP_API_VERSION` | إصدار Graph API (الافتراضي `v26.0`) |

## البنية

- `src/lib/slots.ts`: حساب الأوقات المتاحة (منطق صافٍ ومُختبر).
- `src/lib/repo.ts`: كل قراءة وكتابة على قاعدة البيانات. الحجز يُعاد فحصه داخل transaction لمنع الحجز المزدوج.
- `src/lib/notify.ts`: رسائل الحجز: تأكيد فوري وتذكير قبل الموعد بساعتين على بريد الزبون، وبريد لصاحب المحل بكل حجز جديد أو إلغاء من الزبون (وواتساب إذا رُبط). تُحفظ في جدول `messages` داخل نفس transaction الحجز.
- `src/lib/email.ts` و`src/lib/email-templates.ts`: الإرسال عبر Gmail/SMTP أو Resend، ونصوص الرسائل.
- `src/lib/outbox.ts`: يرسل الرسائل المستحقة بالبريد، وعبر WhatsApp Cloud API (`src/lib/whatsapp.ts`) إذا رُبط. يتخطى رسائل الحجوزات الملغاة أو التي بدأ موعدها، ويعيد المحاولة عند الأخطاء المؤقتة (حتى ٥ مرات)، ويتوقف دون استهلاك المحاولات إذا كان الإعداد خاطئاً (توكن منتهٍ أو قالب غير موجود).
- `src/app/api/messages/deliver/route.ts`: دالة خاصة يشغّلها Vercel Schedules كل ١٥ دقيقة (`vercel.json`). التأكيد لا ينتظرها: يُرسل فور الحجز.
- `src/lib/email-codes.ts` و`src/lib/auth.ts`: رمز دخول من ٦ أرقام يصل على البريد ويُحفظ مشفراً (hash)، ٥ محاولات كحد أقصى، صالح ١٠ دقائق، وجلسة في كوكي httpOnly لمدة ٣٠ يوماً.
- `src/lib/db.ts`: الاتصال بـ Postgres (`pg` في الإنتاج، PGlite محلياً)، وإنشاء الجداول.

## ربط البريد (Gmail)

1. في حساب Google فعّل التحقق بخطوتين، ثم أنشئ كلمة مرور تطبيق من https://myaccount.google.com/apppasswords.
2. أضف `GMAIL_USER` و`GMAIL_APP_PASSWORD` في متغيرات بيئة مشروع Vercel (Production) وأعد النشر.
3. بدونهما لا يمكن الدخول في الإنتاج (الرمز لا يظهر على الشاشة أبداً)، ورسائل الحجز تنتظر في جدول `messages`.

## ربط واتساب (لاحقاً)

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
4. للتجربة بعد النشر: `vercel schedules invoke deliver-whatsapp`، وتظهر النتيجة في سجلات الدالة.

على باقة Hobby في Vercel يعمل الجدول كل ١٥ دقيقة مع تأخير عشوائي حتى ١٥ دقيقة، فقد يصل التذكير قبل الموعد بساعة ونصف تقريباً بدل ساعتين. على Pro يمكن تشغيله كل دقيقة.

## الخطوات القادمة

1. إرسال رمز الدخول على واتساب (قالب Authentication).
2. ربط نطاق خاص (دومين) بالموقع.
3. الاشتراكات والدفع (الباقات المجانية/الأساسية/الاحترافية).
