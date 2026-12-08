# تطبيق Nasq E2E Fix 02

استبدل الملفات الخمسة الموجودة داخل الحزمة في نفس المسارات داخل مشروع `nasq-retail`.

## الملفات
- `src/components/storefront/storefront-footer.tsx`
- `tests/e2e/business-settings.spec.ts`
- `tests/e2e/categories.spec.ts`
- `tests/e2e/products.spec.ts`
- `tests/e2e/variants.spec.ts`

## سبب التعديلات
- حساب الكاشير يذهب بعد تسجيل الدخول إلى `/dashboard/pos`، بينما أربعة اختبارات كانت تشترط `/dashboard` المخصص لمسار المدير. أضيف مسار متوقع صريح لكل اختبار كاشير، مع الإبقاء على المسار الإداري كما هو.
- اختبارات تثبيت PWA تفتح الصفحة الرئيسية للمتجر، لكن `InstallAppCTA` كان موجودًا داخل لوحة الإدارة فقط. تمت إضافته إلى تذييل المتجر العام، باستخدام نفس المكوّن الموجود دون تغيير منطق التثبيت.

## التحقق
من مجلد المشروع شغّل:

```powershell
npm run test:e2e
```

لا توجد migrations أو أوامر Prisma مطلوبة لهذا التعديل.
