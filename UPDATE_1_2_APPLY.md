# نَسَق — تعليمات تطبيق Update 1.2 (Patch)

هذه الحزمة تحتوي على ملفات Update 1.2 فقط، وليست نسخة كاملة من المشروع.
طبّقها فوق مشروع Update 1.1 المعتمد الموجود لديك.

## 1. النسخ والاستبدال

1. خذ نسخة احتياطية من مجلد `nasq-retail` الحالي.
2. فك ضغط هذا الأرشيف في مجلد مؤقت.
3. افتح المجلد الناتج `nasq-retail`، وانسخ محتوياته إلى مجلد مشروعك `nasq-retail`.
4. وافق على دمج المجلدات.
5. عند السؤال عن الاستبدال، استبدل الملفات السبعة المدرجة في `UPDATE_1_2_FILE_GUIDE.md` فقط.
6. الملفات الجديدة تُضاف إلى المسارات المحددة دون حذف ملفات Update 1.1.
7. **لا تستبدل أو تحذف `.env` أو `package-lock.json` أو `node_modules` أو `.next` أو `src/generated/prisma` أو قاعدة PostgreSQL الحالية.**

## 2. إعداد متغيرات المصادقة

احتفظ بقيمة `DATABASE_URL` الموجودة في `.env` كما هي. أضف إلى `.env`:

```dotenv
BETTER_AUTH_SECRET="ضع_هنا_المفتاح_العشوائي"
BETTER_AUTH_URL="http://localhost:3000"
```

ولإنشاء مفتاح عشوائي جديد، شغّل من مجلد المشروع:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

انسخ الناتج مكان قيمة `BETTER_AUTH_SECRET` واحفظ الملف. لا تشارك هذا المفتاح ولا تضعه في Git.

## 3. أوامر Update 1.2 فقط

شغّل الأوامر من مجلد المشروع `nasq-retail` وبالترتيب التالي:

```powershell
npm install
npm run db:validate
npm run db:migrate
npm run db:generate
npm run db:check
npm run check:deps
npm run check:security
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run build
```

إذا فشل أي أمر، توقف عنده وأرسل ناتجه كاملًا قبل تشغيل الأوامر التالية.

## 4. أثر قاعدة البيانات

- يستخدم التحديث قاعدة `nasq_retail` الحالية فقط.
- يضيف ترحيل Prisma جداول Better Auth الأربعة: `user`, `session`, `account`, `verification`.
- لا ينشئ قاعدة بيانات ثانية، ولا يستخدم Docker.
- لا ينفذ Reset أو حذفًا أو إعادة إنشاء لقاعدة البيانات.

## 5. حدود التحديث

- يوفر تسجيل الدخول والخروج والجلسات وحماية `/dashboard` و`/api/me`.
- التسجيل العام متوقف في إعداد التطبيق.
- حساب Admin الأول وإعداد بيانات البداية جزء من Update 1.5، وإدارة المستخدمين والأدوار والصلاحيات جزء من Update 1.3؛ لذلك عدم وجود حساب فعلي للدخول بعد تطبيق Update 1.2 وحده أمر متوقع.
- اختبارات المصادقة تنشئ حسابات مؤقتة خاصة بها في قاعدة المشروع وتحذفها بعد الاختبار.
