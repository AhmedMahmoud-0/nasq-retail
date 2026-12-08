# Update 2.4 – Fix 01

## الإصلاح

تم تضييق محدد حقل رفع صور المنتج في اختبار `tests/e2e/products.spec.ts` ليختار حقل الصور فقط:

`input[type="file"][accept="image/png,image/jpeg,image/webp"]`

كان الاختبار يستخدم محددًا عامًا `input[type="file"]`. بعد إضافة استيراد CSV أصبح في صفحة المنتجات حقلان للملفات (صور المنتج وCSV)، ولذلك حدث Playwright strict mode violation.

## التطبيق

1. فك الضغط في جذر المشروع `nasq-retail`.
2. وافق على استبدال `tests/e2e/products.spec.ts`.
3. لا توجد تغييرات في واجهة المستخدم أو قاعدة البيانات، ولا توجد Migration أو Prisma Generate مطلوبة.

## الاختبار

من جذر المشروع شغّل:

```bash
npx playwright test tests/e2e/products.spec.ts
```

ولإعادة تشغيل مجموعة E2E كاملة مع Production Build:

```bash
npm run test:e2e
```
