# نَسَق — Update 2.4 Product Administration

## طريقة التطبيق

1. فك ضغط الحزمة في جذر مشروع `nasq-retail`.
2. وافق على استبدال الملفات مع الحفاظ على المسارات.
3. لا توجد Migration أو تغييرات في Prisma Schema لهذا التحديث.
4. استخدم Node.js 24.22.3 كما هو محدد في المشروع، ثم نفّذ أوامر التحقق بالترتيب.

## أعمدة CSV

`name,description,category_slug,base_price,is_active,is_published`

- `category_slug`: رمز التصنيف الظاهر بجوار اسمه في قائمة المنتجات.
- `base_price`: رقم حتى منزلتين عشريتين، دون فواصل آلاف.
- `is_active` و`is_published`: القيمتان `true` أو `false` (ويمكن استخدام `1` أو `0`).
- الترميز UTF-8. الحد الأقصى 5 ميجابايت و1000 صف بيانات.
- الاستيراد يضيف منتجات جديدة ولا يحدّث المنتجات الموجودة. أي خطأ في صف يؤدي إلى إلغاء استيراد الملف كله.
- بيانات الخصائص والمتغيرات (SKU/Barcode) تظل مُدارة من صفحة المتغيرات؛ ملف CSV هنا خاص ببيانات المنتج الأساسية.

## الاختبارات

شغّل `npm run lint` و`npm run typecheck` و`npm run test:unit` و`npm run test:integration` و`npm run test:e2e`.
أمر `npm run test:e2e` ينفّذ Build قبل Playwright تلقائيًا.
