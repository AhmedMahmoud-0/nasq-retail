# نَسَق — E2E Fix 03

## الملفات المطلوب استبدالها

استبدل الملفات الستة التالية في نفس المسارات داخل مشروع `nasq-retail`:

1. `tests/e2e/cash-movements.spec.ts`
2. `tests/e2e/expenses.spec.ts`
3. `tests/e2e/journal-entries.spec.ts`
4. `tests/e2e/purchasing.spec.ts`
5. `tests/e2e/suppliers.spec.ts`
6. `tests/e2e/storefront-orders.spec.ts`

## سبب التعديلات

### 1. اختبارات الكاشير الخمسة

كانت دوال تسجيل الدخول تنتظر استجابة API فقط، ولا تنتظر اكتمال تحويل المتصفح إلى صفحة الكاشير `/dashboard/pos`. الاختبار كان يبدأ `page.goto()` للصفحة المحمية أثناء استمرار تحويل تسجيل الدخول، ما يسبب `net::ERR_ABORTED`.

أصبحت الدوال تنتظر صفحة الهبوط الصحيحة بعد تسجيل الدخول. اختبارات المدير تظل تنتظر `/dashboard`، واختبارات الكاشير تنتظر `/dashboard/pos` قبل محاولة فتح الصفحة المحمية والتحقق من `/forbidden`.

### 2. تتبع طلب الزائر

كان `getByRole("alert")` يلتقط رسالة التحقق وعنصر Next.js الداخلي الفارغ الخاص بإعلان تغيّر المسار. تم تضييق المحدد إلى التنبيه الذي يحتوي رسالة «تعذر العثور على طلب مطابق» نفسها.

### 3. اختبار إدارة الطلبات للمدير

كان الاختبار يبدأ الانتقال إلى `/dashboard/orders` فور استجابة تسجيل الدخول، قبل اكتمال تحويل المدير إلى `/dashboard`. أُضيف انتظار صريح لاكتمال هذا التحويل قبل التنقل إلى صفحة الطلبات.

## قاعدة البيانات والحزم

- لا تعديل في كود التطبيق أو صلاحياته.
- لا تعديل في Prisma Schema أو migrations.
- لا تغيير في Dependencies أو `package.json`.
- لا تغيير في `.env` أو بيانات قاعدة البيانات.
- لا حاجة إلى `npm install` أو Prisma Generate لهذا الإصلاح.

## التحقق المقترح

بعد استبدال الملفات، شغّل الاختبارات السبعة المتأثرة فقط:

```powershell
npx playwright test tests/e2e/cash-movements.spec.ts tests/e2e/expenses.spec.ts tests/e2e/journal-entries.spec.ts tests/e2e/purchasing.spec.ts tests/e2e/suppliers.spec.ts tests/e2e/storefront-orders.spec.ts --grep 'Cashier cannot view treasury|Cashier cannot view or manage expenses|Cashier cannot view the journal page|Cashier cannot view or manage purchase invoices|Cashier cannot view supplier records|guest can track an order|administrator can search for an order' --workers=1
```

هذا الأمر يفترض أن Production Build الموجود ما زال هو نفسه الذي نجح في التشغيل السابق؛ التعديلات هنا تخص ملفات الاختبارات فقط. إذا نجحت الاختبارات السبعة، شغّل مجموعة E2E كاملة:

```powershell
npm run test:e2e
```

لم يتم تشغيل Playwright من بيئة إعداد الحزمة لعدم توفر إعداد قاعدة بيانات وبيئة تشغيل المشروع المحلية هنا. لذلك يجب اعتماد النتيجة بعد تشغيل الأمرين على جهازك.
