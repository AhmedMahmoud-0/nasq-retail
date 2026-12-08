# Nasq Update 4.4 — Fix 03

## سبب الإصلاح

فشل اختبار `tests/unit/expense-validation.test.ts` في حالة تنظيف اسم المرفق:

- الإدخال: `../receipt\n.pdf`
- المتوقع: `.._receipt.pdf`
- الناتج السابق: `.._receipt_.pdf`

كان التنفيذ يحوّل محارف التحكم، بما فيها سطر newline، إلى `_` قبل إزالة `\r` و`\n`. وبذلك كان محرف السطر الجديد قد تحول بالفعل إلى شرطة سفلية قبل مرحلة الإزالة.

## الملف المطلوب استبداله

استبدل هذا الملف فقط من جذر `nasq-retail`:

`src/modules/accounting/expense-attachment-validation.ts`

## ما الذي تغيّر؟

تم ترتيب عمليات التنظيف بحيث تُزال محارف `CR/LF` وعلامة الاقتباس أولًا، ثم تُستبدل فواصل المسارات ومحارف التحكم الأخرى بشرطة سفلية. لا يتغير كشف نوع الملف أو حد حجم المرفق أو أنواع المرفقات المسموحة.

## قاعدة البيانات والحزم

- لا تغيير في Prisma Schema أو Migration.
- لا حاجة إلى `npm install` أو Prisma Generate.
- لا تغيير في بيانات قاعدة البيانات.

## الاختبار بعد الاستبدال

شغّل من جذر المشروع:

```powershell
npx vitest run --config vitest.config.ts tests/unit/expense-validation.test.ts
```

إذا نجح الاختبار بالكامل، انتقل إلى اختبار Integration الذي تم تجهيز Fix 02 له:

```powershell
npx vitest run --config vitest.integration.config.ts tests/integration/expenses.test.ts
```

توقف عند أول فشل وأرسل المخرجات الكاملة. لا تنتقل إلى Playwright قبل نجاح Integration.
