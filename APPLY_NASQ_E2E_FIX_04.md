# نَسَق — E2E Fix 04: Order Heading Locator

## الملف الوحيد المطلوب استبداله

`tests/e2e/storefront-orders.spec.ts`

استبدل الملف في نفس المسار داخل مشروع `nasq-retail` بالملف الموجود داخل الحزمة.

## سبب الإصلاح

اختبار `administrator can search for an order, update its status, and publish a timeline note` كان يستخدم:

`page.getByRole("heading", { name: "الطلبات الإلكترونية", exact: true })`

الصفحة تحتوي عنوانين بنفس النص: عنوانًا في شريط الصفحة وعنوانًا رئيسيًا داخل محتوى لوحة الإدارة. لذلك كان Playwright يفشل بسبب strict mode عند العثور على عنصرين.

تم تضييق المحدد إلى `#dashboard-content` ثم البحث عن العنوان داخله، وهو العنوان الرئيسي المقصود في الاختبار. لا يتغير كود التطبيق أو سلوك إدارة الطلبات.

## لا تغييرات أخرى

- لا تغيير في ملفات التطبيق.
- لا تغيير في Prisma Schema أو migrations أو قاعدة البيانات.
- لا تغيير في Dependencies أو ملفات البيئة.
- لا حاجة إلى Build جديد؛ التعديل في ملف اختبار فقط، بشرط بقاء Production Build الذي شُغّل قبل الاختبار متاحًا.

## الاختبار المستهدف

من جذر المشروع شغّل:

```powershell
npx playwright test tests/e2e/storefront-orders.spec.ts --grep "administrator can search for an order" --workers=1
```

إذا نجح، شغّل اختبارات E2E السبعة كاملة/المجموعة المناسبة، ثم المجموعة الكاملة `npm run test:e2e` لإغلاق التحقق.
