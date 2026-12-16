# موعدي – Mawidi

نظام حجز مواعيد للمحلات الصغيرة (حلاقين، صالونات، عيادات) مع تذكير على واتساب.

## التشغيل

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # اختبارات منطق المواعيد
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
| `WHATSAPP_TOKEN` | توكن دائم (System User) من Meta لإرسال رمز الدخول على واتساب. **مطلوب في الإنتاج** |
| `WHATSAPP_PHONE_NUMBER_ID` | معرّف رقم المُرسِل (Phone number ID) من WhatsApp Manager. **مطلوب في الإنتاج** |
| `WHATSAPP_OTP_TEMPLATE` | اسم قالب المصادقة المعتمد (الافتراضي `mawidi_login_code`) |
| `WHATSAPP_TEMPLATE_LANG` | لغة القالب (الافتراضي `ar`) |
| `WHATSAPP_API_VERSION` | إصدار Graph API (الافتراضي `v26.0`) |
| `MAWIDI_INSECURE_COOKIES=1` | يسمح بكوكي الجلسة على http في وضع الإنتاج (للتجربة المحلية فقط) |

## البنية

- `src/lib/slots.ts`: حساب الأوقات المتاحة (منطق صافٍ ومُختبر).
- `src/lib/repo.ts`: كل قراءة وكتابة على قاعدة البيانات. الحجز يُعاد فحصه داخل transaction لمنع الحجز المزدوج.
- `src/lib/notify.ts`: رسائل واتساب (تأكيد فوري + تذكير قبل الموعد بساعتين)، تُحفظ في جدول `messages` حتى يُربط WhatsApp Business API.
- `src/lib/whatsapp.ts`: إرسال رمز الدخول عبر WhatsApp Cloud API بقالب مصادقة (Authentication) مع زر نسخ الرمز.
- `src/lib/auth.ts`: رمز دخول من ٦ أرقام يُحفظ مشفراً (hash)، ٥ محاولات كحد أقصى، صالح ١٠ دقائق، وجلسة في كوكي httpOnly لمدة ٣٠ يوماً.
- `src/lib/db.ts`: الاتصال بـ Postgres (`pg` في الإنتاج، PGlite محلياً)، وإنشاء الجداول.

## رمز الدخول على واتساب

الرمز لا يظهر على الشاشة في الإنتاج أبداً. يُرسل فقط على واتساب، وإن لم تُضبط متغيرات واتساب يتوقف الدخول برسالة واضحة بدل كشف الرمز. في التطوير المحلي بلا متغيرات واتساب يظهر الرمز على الشاشة.

للتفعيل:

1. في [Meta for Developers](https://developers.facebook.com) أنشئ تطبيقاً من نوع Business وأضف منتج WhatsApp، واربط رقم المُرسِل.
2. في WhatsApp Manager أنشئ قالباً من فئة **Authentication** باسم `mawidi_login_code` ولغة العربية `ar`، مع زر **Copy code**، وانتظر اعتماده.
3. أنشئ System User في Business Settings وأعطه صلاحية `whatsapp_business_messaging`، ثم ولّد له توكناً دائماً.
4. أضف `WHATSAPP_TOKEN` و`WHATSAPP_PHONE_NUMBER_ID` في Vercel (Production) وأعد النشر.

## الخطوات القادمة

1. ربط WhatsApp Business API لإرسال رسائل الحجز المستحقة (رمز الدخول مربوط).
2. ربط نطاق خاص (دومين) بالموقع.
3. الاشتراكات والدفع (الباقات المجانية/الأساسية/الاحترافية).
