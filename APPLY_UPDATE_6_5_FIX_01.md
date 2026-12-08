# نَسَق — إصلاح 6.5 Fix 01

## الهدف

إصلاح أخطاء TypeScript وESLint التي ظهرت بعد تطبيق `Nasq_Update_6_5_Order_Management.zip`، وتصحيح تنظيف بيانات اختبارات إدارة الطلبات بما يحافظ على سجل المخزون غير القابل للتعديل أو الحذف (`StockMovement` append-only).

## الملفات التي يستبدلها هذا الإصلاح فقط

1. `src/modules/storefront/checkout.ts`
2. `src/modules/storefront/order-management.ts`
3. `tests/integration/storefront-order-management.test.ts`
4. `tests/e2e/storefront-orders.spec.ts`

## طريقة التطبيق

1. أغلق خادم Next.js وأوقف أي اختبارات تعمل حاليًا.
2. خذ نسخة احتياطية من المشروع أو احفظ نقطة Git قبل الاستبدال.
3. فك ضغط الحزمة داخل جذر المشروع `nasq-retail`.
4. ادمج المجلدات ووافق على استبدال الملفات الأربعة المذكورة أعلاه فقط.
5. لا تحذف أو تستبدل أي ملفات أخرى.

## ملخص التعديلات

- `checkout.ts`: إزالة تكرار `userId` من كائن Prisma `select`؛ الحقل موجود أصلًا داخل `ORDER_CONFIRMATION_SELECT`.
- `order-management.ts`: بناء عناصر نتيجة تتبع طلب الزائر بحقولها العامة صراحةً، مع عدم إرجاع `variantId` أو `productSlug` ودون تعريف متغيرات محلية غير مستخدمة.
- `storefront-order-management.test.ts`: عدم محاولة حذف سجلات `StockMovement`. إذا أنتج اختبار التسليم حركات مخزون، يحتفظ الاختبار ببيانات ذلك الـfixture المرتبطة بالسجل الدائم. كما يتم تفريغ مجموعات تتبع الـfixtures داخل `finally` حتى لا تتسرب معرفات اختبار إلى الاختبار التالي.
- `storefront-orders.spec.ts`: جعل تنظيف E2E يحترم سجل المخزون append-only ويحافظ على بياناته المرجعية ومستخدم العملية إذا وُجدت حركات مخزون.

## قاعدة البيانات والحزم

- لا تغيير في `prisma/schema.prisma`.
- لا Migration جديدة ولا حاجة إلى `prisma migrate` أو `db push` أو reset أو seed.
- لا تغيير في `package.json` أو `package-lock.json` أو Dependencies.
- لا حاجة إلى `npm install` أو `prisma generate` لهذا الإصلاح.
- لا تغيير في `.env` أو بيانات قاعدة البيانات.
- تحذيرات `<a>` الخاصة بتصدير المنتجات في `products-management.tsx` ليست جزءًا من هذا الإصلاح، وهي تحذيرات ESLint وليست أخطاء.

## أوامر التحقق

نفّذ من جذر `nasq-retail` وبالترتيب. توقف عند أول فشل وأرسل المخرجات كاملة:

```powershell
npx eslint src/modules/storefront/checkout.ts src/modules/storefront/order-management.ts tests/integration/storefront-order-management.test.ts tests/e2e/storefront-orders.spec.ts
npm run typecheck
npm run lint
npm run test:unit
npx vitest run --config vitest.integration.config.ts tests/integration/storefront-order-management.test.ts --maxWorkers=1 --no-file-parallelism
npm run test:integration
npm run test:e2e
```

ملاحظة: `npm run test:e2e` يشغّل `npm run build` أولًا ثم Playwright؛ لا تشغّل Playwright قبل نجاح Production Build. لا تشغّل خادم `npm run dev` منفصلًا أثناء E2E، لأن إعداد Playwright يشغّل خادم الإنتاج بنفسه.

## النتائج المتوقعة من الإصلاح

- اختفاء خطأي `TS2783` المتعلقين بتكرار `userId`.
- اختفاء خطأي `no-unused-vars` من `order-management.ts`.
- نجاح اختبارات `storefront-order-management` الأربعة دون محاولة حذف سجل المخزون الدائم.
- استمرار تحذيرات روابط تصدير المنتجات الستة إن لم تكن عولجت في تحديث منفصل.

هذه نتائج متوقعة من التعديلات؛ لا تُعتبر مؤكدة حتى تُشغّل الأوامر على نسخة المشروع المحلية.
