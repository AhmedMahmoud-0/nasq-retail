# Nasq Update 4.4 — Fix 01 (ESLint prefer-const)

## سبب الإصلاح

ظهر خطآن ESLint في `tests/e2e/expenses.spec.ts` عند تعريف `movementIds` و`journalIds` باستخدام `let`. المتغيران لا تتم إعادة إسنادهما؛ الذي يحدث هو تعديل محتوى المصفوفتين باستخدام `push`، ولذلك يجب تعريفهما باستخدام `const`.

## الملف المطلوب استبداله

- `tests/e2e/expenses.spec.ts`

## التطبيق

1. احتفظ بنسخة احتياطية من الملف الحالي.
2. فك ضغط الحزمة في جذر `nasq-retail`.
3. وافق على استبدال الملف المذكور فقط.
4. لا تستبدل أي ملف آخر، ولا تغيّر قاعدة البيانات أو ملفات Prisma.

## ما الذي لم يتغير؟

- لا تغيير في منطق المصروفات أو APIs.
- لا تغيير في Prisma Schema أو migrations أو البيانات.
- لا تغيير في Dependencies أو `package.json`.
- تحذيرات ESLint الموجودة في `src/components/catalog/products-management.tsx` لم تُعدّل؛ فهي تحذيرات وليست سبب فشل lint الحالي.

## التحقق بعد التطبيق

نفّذ منفصلًا من جذر المشروع: 

```bash
npx eslint tests/e2e/expenses.spec.ts
npm run lint
npm run typecheck
```

المتوقع: اختفاء خطأي `prefer-const`. قد تظل تحذيرات روابط تصدير المنتجات الستة كما هي. أرسل النتائج قبل الانتقال إلى Integration Tests.
