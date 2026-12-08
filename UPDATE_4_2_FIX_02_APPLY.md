# Nasq Update 4.2 — Fix 02

## سبب الإصلاح

أظهر اختبار التكامل أن Prisma Decimal يعيد بعض القيم مثل `500` بدل النص `500.00` عند تحويل القيمة مباشرة إلى نص، رغم أن العمود المالي مضبوط بدقتين عشريتين. المقارنة النصية المباشرة في الاختبار كانت تقارن تنسيق العرض بدل القيمة المالية.

## ما تم تعديله

- تعديل `tests/integration/purchasing.test.ts` فقط.
- إضافة helper للتحقق من حالة القيد وتنسيق `totalDebit` و`totalCredit` باستخدام `Decimal.toFixed(2)`.
- تطبيق التحقق على قيد فاتورة الشراء، واستلام جزئي ونهائي، والفاتورة الثانية واستلامها.
- لا يوجد تغيير في منطق التطبيق أو قاعدة البيانات.
- لا توجد Migration جديدة.

## التطبيق

1. فك الضغط في جذر `nasq-retail`.
2. استبدل `tests/integration/purchasing.test.ts`.
3. شغّل:

```bash
npx vitest run --config vitest.integration.config.ts tests/integration/purchasing.test.ts
```

ثم بعد نجاحه:

```bash
npm run test:integration
```
