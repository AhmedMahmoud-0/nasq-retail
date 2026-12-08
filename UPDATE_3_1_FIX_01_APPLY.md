# Update 3.1 – Fix 01

## سبب الإصلاح

اختبار التكامل كان يتوقع أن Prisma يعيد `P2004` عند مخالفة PostgreSQL CHECK constraint. في إصدار Prisma 7.10.1 المستخدم بالمشروع، أخطاء قاعدة البيانات غير المعيّنة إلى رمز خاص قد تظهر كـ`P2039`، مع الاحتفاظ بتفاصيل خطأ قاعدة البيانات. لذلك كان الاختبار مرتبطًا برمز Prisma واحد بدل التحقق من قيد قاعدة البيانات الذي نريد اختباره.

## التعديل

- قبول `P2004` أو `P2039` مع التحقق من اسم قيد CHECK المحدد في رسالة الخطأ.
- التحقق بعد كل محاولة فاشلة من أن قيم `onHand` و`reserved` لم تتغير، لضمان رفض الكتابة وعدم ترك رصيد جزئي أو غير صحيح.
- لا تغييرات في التطبيق أو Prisma Schema أو Migration أو البيانات.

## التطبيق

فك الضغط في جذر `nasq-retail` ووافق على استبدال الملف:

`tests/integration/inventory.test.ts`

## الاختبار

ابدأ بالاختبار المحدد:

```bash
npx vitest run --config vitest.integration.config.ts tests/integration/inventory.test.ts
```

ثم أعد مجموعة التكامل كاملة:

```bash
npm run test:integration
```

لا حاجة إلى Migration أو Prisma Generate أو Build لهذا الإصلاح لأنه يعدّل اختبارًا فقط.
