# نَسَق — Fashion Retail Management System

**Phase 1 / Updates 1.1–1.2 — Project Setup & Authentication**

هذا مشروع نَسَق، ويشمل أساس Update 1.1 وتحديث المصادقة Update 1.2، وهو مبني على نسخة clean-v4 التي نجحت فيها فحوصات التأسيس الأساسية. لا يحتوي الأرشيف على Docker أو PostgreSQL مضمّن أو إعداد ينشئ قاعدة البيانات تلقائيًا. يستخدم المشروع قاعدة `nasq_retail` المحلية التي أُنشئت من pgAdmin، ويُحافظ على رابطها في ملف `.env` المحلي.

## 1) التقنية والإصدارات

| المكوّن | الإصدار |
|---|---:|
| Node.js | 24.22.3 (أو إصدار ضمن 24.x) |
| Next.js | 16.4.6 |
| React / React DOM | 19.3.0 |
| @types/react | 19.3.3 |
| @types/react-dom | 19.3.0 |
| TypeScript | 5.9.3 |
| Tailwind CSS | 4.3.5 |
| Prisma ORM / Client / Adapter | 7.10.1 |
| Better Auth / Prisma Adapter | 1.7.29 |
| PostgreSQL | 17.x (السيرفر المحلي المستخدم حاليًا) |
| ESLint | 10.16.0 |
| TypeScript ESLint | 8.74.0 |
| Vitest | 5.1.2 |
| Playwright | 1.65.1 |

الاعتماديات المباشرة مثبتة بإصدارات دقيقة. تمت إضافة Better Auth 1.7.29 وPrisma Adapter الخاص به للمصادقة. ظلت إصدارات الحزم الموجودة في clean-v4 كما هي، دون ترقية أو استبدال.

ملف `.npmrc` يفعّل `strict-peer-deps=true` و`engine-strict=true`. لا تستخدم `--force` أو `--legacy-peer-deps` أو `npm audit fix --force`.

## 2) قاعدة البيانات من خلال pgAdmin

هذا المشروع لا يشغّل PostgreSQL عبر Docker. استخدم PostgreSQL Server المحلي الذي تتصل به من pgAdmin، بنفس بيانات الدخول التي تستخدمها لإدارة قواعد بيانات مشاريعك المحلية.

من pgAdmin:

1. افتح السيرفر المحلي المسجل لديك وتأكد أنه متصل.
2. من `Databases` اختر `Create` ثم `Database`.
3. أنشئ قاعدة واحدة باسم `nasq_retail`، واجعل الـOwner هو نفس PostgreSQL login role الذي ستستخدمه في رابط الاتصال.
4. لا تحتاج إلى إنشاء قاعدة اختبار منفصلة في هذا التحديث؛ اختبار التكامل الحالي ينفّذ استعلام قراءة فقط على قاعدة `nasq_retail`.
5. لا تنشئ مستخدمًا جديدًا لمجرد هذا المشروع؛ استخدم حساب PostgreSQL المحلي الموجود لديك، ما دام لديه صلاحية الاتصال بقاعدة البيانات.

إذا لم يكن لديك PostgreSQL Server محلي مثبت ومسجل في pgAdmin، فـpgAdmin وحده لا ينشئ السيرفر؛ يجب إعداد PostgreSQL Server أولًا. لا توجد أي خدمة قاعدة بيانات مضمّنة في ملفات هذا المشروع.

## 3) ربط قاعدة البيانات بملف .env

إذا كان ملف `.env` موجودًا من Update 1.1، **لا تنشئه مرة أخرى ولا تستبدله**؛ احتفظ برابط `DATABASE_URL` الحالي كما هو. إذا لم يكن موجودًا فقط، أنشئه من المثال:

```powershell
Copy-Item .env.example .env
```

افتح `.env` وأضف متغيرات المصادقة الموضحة في قسم Update 1.2 أدناه، مع الإبقاء على `DATABASE_URL` الحالي. استخدم بيانات السيرفر المحلي الفعلية التي تظهر في خصائص الاتصال في pgAdmin:

```dotenv
DATABASE_URL="postgresql://YOUR_POSTGRES_USER:YOUR_POSTGRES_PASSWORD@localhost:5432/nasq_retail?schema=public"
```

- استبدل `YOUR_POSTGRES_USER` باسم PostgreSQL login role الفعلي.
- استبدل `YOUR_POSTGRES_PASSWORD` بكلمة المرور الفعلية لذلك المستخدم.
- إذا كان السيرفر يستخدم عنوانًا أو منفذًا مختلفًا عن `localhost:5432`، استخدم العنوان والمنفذ الموجودين في إعدادات اتصال السيرفر في pgAdmin.
- لا تترك النصوص النائبة كما هي. لا ترسل كلمة المرور أو رابط الاتصال الحقيقي في المحادثة، ولا تضف ملف `.env` إلى Git.

صيغة الرابط هي `postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public`. pgAdmin يعرض إعدادات الاتصال؛ والرابط يُكتب بهذه الصيغة باستخدام اسم القاعدة التي أنشأتها.

## 4) تثبيت الحزم وفحصها

تأكد من إصدارات Node وnpm:

```powershell
node -v
npm -v
```

ثم ثبّت الاعتماديات:

```powershell
npm install
```

بعد التثبيت احتفظ بملف `package-lock.json` الذي أنشأه npm، ولا تحذفه في التحديثات التالية.

افحص شجرة الاعتماديات والأمان:

```powershell
npm run check:deps
npm run check:security
```

## 5) فحص Prisma والاتصال بقاعدة البيانات

بعد إنشاء قاعدة `nasq_retail` وضبط `.env`:

```powershell
npm run db:validate
npm run db:generate
npm run db:check
```

`db:validate` يتحقق من صحة إعداد Prisma والـSchema. `db:generate` يولّد Prisma Client. `db:check` يختبر الاتصال الفعلي بقاعدة `nasq_retail` ويطبع اسمها وإصدار PostgreSQL عند نجاح الاتصال.

## 6) تشغيل التطبيق والاختبارات

```powershell
npm run dev
```

- التطبيق: `http://localhost:3000`
- فحص جاهزية التطبيق واتصال قاعدة البيانات: `http://localhost:3000/api/health`

شغّل أوامر الجودة والاختبارات كلٌّ على حدة:

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run build
```

اختبار التكامل الحالي ينفّذ استعلام `SELECT` للقراءة فقط للتحقق من الاتصال، ويستخدم قاعدة `nasq_retail` نفسها. لا ينشئ الاختبار جداول أو يغيّر بيانات.

## 7) ما يحتويه Update 1.1

- Next.js App Router وTypeScript وTailwind CSS.
- هيكل مجلدات قائم على Modules.
- اتصال PostgreSQL محلي عبر Prisma ORM 7.10.1 و`@prisma/adapter-pg`.
- ملف `.env` لإعداد رابط الاتصال الوحيد.
- Logging موحّد بصيغة JSON.
- `AppError` ومعالجة أخطاء API موحّدة مع Request ID.
- Endpoint لفحص الجاهزية واتصال قاعدة البيانات.
- إعداد ESLint وVitest واختبار PostgreSQL Integration وPlaywright.
- واجهة أساس عربية RTL تستخدم خط IBM Plex Sans Arabic وألوان نَسَق المعتمدة.

لا تُضاف نماذج المستخدمين أو المنتجات أو المبيعات أو المحاسبة في هذا التحديث؛ تُضاف في تحديثاتها المخصصة بعد مراجعة قواعدها.

## 8) ما لا تحتويه هذه النسخة

- لا يوجد Docker أو Docker Compose أو Dockerfile.
- لا يوجد PostgreSQL Server داخل الأرشيف، ولا يتم إنشاء قاعدة البيانات تلقائيًا.
- لا توجد بيانات دخول افتراضية أو كلمات مرور جاهزة.
- لا يوجد `DIRECT_DATABASE_URL` أو `TEST_DATABASE_URL`؛ اتصال التطبيق وPrisma واختبار التكامل الحالي يستخدم `DATABASE_URL` فقط.
- لا يوجد اختيار لمزوّد استضافة خارجي في Update 1.1.

## 9) ملاحظات التحقق السابقة

في اختبار clean-v4 على جهاز التطوير، نجح `npm install`، وفحص الاعتماديات، وفحص `npm audit` دون ثغرات، و`prisma validate`، وتوليد Prisma Client. فشل فحص الاتصال `db:check` بسبب عدم تطابق بيانات مصادقة PostgreSQL المستخدمة وقتها. هذه النسخة لا تضع بيانات اعتماد افتراضية؛ لذلك يجب ضبط `DATABASE_URL` ببيانات السيرفر المحلي الفعلية قبل فحص الاتصال.

هذه الحزمة لا تدّعي أن اتصال PostgreSQL الجديد اجتاز الاختبار قبل إدخال بيانات الاتصال الصحيحة وتشغيل `npm run db:check` على جهازك.


## 10) Phase 1 / Update 1.2 — Authentication

يضيف هذا التحديث نظام مصادقة باستخدام Better Auth مع Prisma Adapter، ويشمل:

- تسجيل الدخول بالبريد الإلكتروني وكلمة المرور، وتسجيل الخروج.
- جلسات محفوظة في PostgreSQL بمدة صلاحية 7 أيام، مع تجديد الصلاحية أثناء الاستخدام بعد مرور يوم.
- تخزين كلمات المرور باستخدام تجزئة `scrypt` الافتراضية في Better Auth؛ لا تُخزّن كلمات المرور كنص صريح.
- حماية صفحة `/dashboard` على الخادم، وحماية واجهات API عبر `requireApiSession`.
- واجهة تحقق محمية تجريبية في `/dashboard` إلى أن يتم تنفيذ Admin Layout في Update 1.4.
- منع التسجيل العام في واجهة التطبيق وAPI؛ إنشاء وإدارة المستخدمين والأدوار ضمن التحديثات المخصصة لاحقًا.
- تحديد معدل محاولات تسجيل الدخول لتقليل محاولات التخمين.

### إعداد `.env` بعد تطبيق Update 1.2

احتفظ بـ`DATABASE_URL` الحالي كما هو، وأضف المتغيرين التاليين:

```dotenv
BETTER_AUTH_SECRET="ضع_هنا_المفتاح_العشوائي_الذي_ستولده"
BETTER_AUTH_URL="http://localhost:3000"
```

لتوليد مفتاح عشوائي آمن، شغّل من مجلد المشروع:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

انسخ الناتج إلى `BETTER_AUTH_SECRET` في `.env`. لا تشارك المفتاح ولا تضفه إلى Git.

### تطبيق جداول المصادقة

بعد `npm install`، طبّق ترحيل قاعدة البيانات المرفق ثم أعد توليد Prisma Client:

```powershell
npm run db:validate
npm run db:migrate
npm run db:generate
```

هذا التحديث يضيف جداول `user`, `session`, `account`, و`verification` إلى قاعدة `nasq_retail` نفسها. لا ينشئ قاعدة بيانات ثانية.

### اختبارات Update 1.2

```powershell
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

تختبر مجموعة المصادقة تسجيل الدخول الصحيح والخاطئ، عدم تخزين كلمة المرور كنص صريح، انتهاء الجلسة، تسجيل الخروج، رفض الوصول غير المسجل إلى الصفحة المحمية وواجهة API.

**ملاحظة تجهيز الحساب الأول:** لا يُنشئ Update 1.2 حساب Admin تلقائيًا، ولا يفتح التسجيل العام. إعداد حساب Admin الأول وبيانات البداية موضح في Update 1.5 وفق الخطة المرجعية. تُنشئ الاختبارات حسابات مؤقتة خاصة بها وتحذفها بعد الاختبار.
