# Nasq Update 4.3 — Fix 01

## الإصلاحات

1. إضافة `isDefault` إلى النوع المحلي لحساب الخزينة/البنك في شاشة الحركات المالية، بما يطابق البيانات التي يرجعها `getCashManagementSetup` ونموذج Prisma.
2. جعل التحقق من مدخلات حساب الخزينة يرفض بيانات البنك (`bankName` أو `accountReference`) عند اختيار النوع `CASH`، بما يطابق قاعدة الخدمة الحالية.
3. تصحيح كود حساب دليل الحسابات الذي ينشئه اختبار التكامل. قيد قاعدة البيانات يشترط كودًا رقميًا من 3 إلى 12 رقمًا؛ الاختبار كان ينشئ كودًا يبدأ بحروف `TST`.

لا توجد تغييرات على منطق ترحيل القيود أو أرصدة الخزينة، ولا توجد Migration جديدة.

## التطبيق

1. فك الضغط في جذر `nasq-retail` واستبدل الملفات الثلاثة الموجودة.
2. شغّل الأوامر التالية منفصلة وبالترتيب:

```bash
npm run typecheck
npx vitest run --config vitest.config.ts tests/unit/cash-management-validation.test.ts
npx vitest run --config vitest.integration.config.ts tests/integration/cash-management.test.ts
npm run test:unit
npm run test:integration
npm run test:e2e
```
