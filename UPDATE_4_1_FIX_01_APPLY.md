# Update 4.1 — Fix 01

## التعديل
- تم تخصيص محدد عنوان الصفحة في اختبار Playwright ليشير إلى `h1` الرئيسي داخل `#dashboard-content` بدل البحث عن كل العناوين المطابقة للنص؛ لأن الصفحة تحتوي عنوان `h1` وعنوان قسم `h2` بالنص نفسه.

## التطبيق
1. فك ضغط هذا الملف داخل مجلد `nasq-retail` مع الحفاظ على المسار.
2. استبدل الملف `tests/e2e/chart-of-accounts.spec.ts`.
3. لا توجد Migration جديدة ولا تغييرات على التطبيق أو قاعدة البيانات.

## التحقق
شغّل الاختبار المتأثر أولاً:

```bash
npx playwright test tests/e2e/chart-of-accounts.spec.ts
```

ثم شغّل مجموعة E2E كاملة:

```bash
npm run test:e2e
```
