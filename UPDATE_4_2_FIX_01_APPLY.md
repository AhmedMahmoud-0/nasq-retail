# Nasq Update 4.2 – Fix 01

## الملفات
- `src/modules/accounting/journal-entries.ts`
- `src/modules/accounting/journal-entry-validation.ts`
- `tests/integration/purchasing.test.ts`

## التطبيق
1. فك ضغط الحزمة في جذر `nasq-retail`.
2. وافق على استبدال الملفات الثلاثة.
3. لا توجد Migration جديدة.

## ما يعالجه الإصلاح
- تثبيت نوع مجاميع المدين والدائن على `Prisma.Decimal` بدل استنتاج TypeScript لنوع `string | Decimal` من `Array.reduce`.
- فصل رسالة الحقل المطلوب عن رسالة تجاوز الحد الأقصى، وإعادة صياغة خطأ السطر بحيث يوضح وجوب وجود مدين أو دائن موجب واحد فقط.
- تجهيز اختبار المشتريات بعملة نشاط افتراضية `EGP` فقط عندما تكون عملة قاعدة بيانات الاختبار غير محددة؛ لا يعيد الاختبار العملة إلى null لأن بيانات المشتريات المرحّلة التي ينشئها الاختبار محفوظة كسجل مالي غير قابل للحذف.

## الاختبار
```bash
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```
