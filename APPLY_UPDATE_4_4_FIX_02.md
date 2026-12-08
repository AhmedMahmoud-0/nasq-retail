# Nasq Update 4.4 — Fix 02 (Integration Test Setup)

## السبب

ملف `tests/integration/expenses.test.ts` كان يحدد `normalSide` للحسابات التجريبية كالتالي:

- `ASSET` = `DEBIT`
- كل الأنواع الأخرى = `CREDIT`

وبالتالي كان حساب `EXPENSE` التجريبي يُنشأ بطبيعة دائنة، بينما `src/modules/accounting/expenses.ts` يشترط أن يكون حساب المصروف `EXPENSE` و`DEBIT`. هذا يجعل تجهيز تصنيف المصروف في اختبار التكامل يرفض الحساب التجريبي قبل الوصول لاختبار تسجيل المصروف.

## الملف الوحيد المطلوب استبداله

`tests/integration/expenses.test.ts`

تم تعديل قاعدة تجهيز الاختبار بحيث تكون الحسابات `ASSET` و`EXPENSE` مدينة، بينما يبقى `EQUITY` دائنًا.

## التطبيق

1. خذ نسخة احتياطية من الملف الحالي.
2. فك ضغط الحزمة داخل جذر `nasq-retail`.
3. وافق على استبدال الملف المحدد فقط.

## لا تغييرات أخرى

- لا يوجد تغيير في منطق التطبيق.
- لا يوجد تغيير في Prisma Schema أو Migration.
- لا حاجة إلى `db:migrate` أو `db:generate`.
- لا حاجة إلى `npm install`.

## الاختبارات بعد التطبيق

نفّذ الأوامر منفصلة وبالترتيب:

```powershell
npx vitest run --config vitest.config.ts tests/unit/expense-validation.test.ts
npx vitest run --config vitest.integration.config.ts tests/integration/expenses.test.ts
```

إذا فشل أي أمر، توقف عنده وأرسل المخرجات الكاملة. لا تشغّل اختبارات E2E قبل مراجعة نتيجة Integration.
