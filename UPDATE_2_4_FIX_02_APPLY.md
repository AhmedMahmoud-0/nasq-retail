# Update 2.4 – Fix 02

## الإصلاح

تم تحديث محددات اختبار E2E الخاص بإدارة المنتجات لاستخدام `exact: true` عند اختيار زري **نشر** و**إيقاف**.

كان محدد `name: "نشر"` يطابق جزئيًا أيضًا زر **عرض بيانات المتغيرات وحالة النشر** الذي أضافه Update 2.4، مما تسبب في Playwright strict mode violation.

## الملفات

- `tests/e2e/products.spec.ts`

## التطبيق

استخرج محتويات ZIP إلى جذر المشروع ووافق على استبدال الملف.

لا توجد تغييرات في التطبيق أو قاعدة البيانات، ولا حاجة إلى Migration أو Prisma Generate.

## الاختبار

شغّل من جذر المشروع:

```bash
npx playwright test tests/e2e/products.spec.ts
```

وللتحقق الشامل من Update 2.4 بعد إنهاء الإصلاحات:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```
