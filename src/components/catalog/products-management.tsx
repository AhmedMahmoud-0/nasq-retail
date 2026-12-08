"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type { CategoryListItem } from "@/modules/catalog/types";
import type { ProductListItem } from "@/modules/catalog/product-types";
import { ProductVariantSummary } from "@/components/catalog/product-variant-summary";

interface ProductsManagementProps {
  initialProducts: ProductListItem[];
  categories: Array<Pick<CategoryListItem, "id" | "name" | "slug" | "isActive">>;
}

interface ProductFormState {
  id: string | null;
  name: string;
  description: string;
  categoryId: string;
  basePrice: string;
  isActive: boolean;
  isPublished: boolean;
  imageFiles: File[];
}

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: "",
  description: "",
  categoryId: "",
  basePrice: "",
  isActive: true,
  isPublished: false,
  imageFiles: [],
};

async function getErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? "تعذر تنفيذ العملية. حاول مرة أخرى.";
  } catch {
    return "تعذر تنفيذ العملية. حاول مرة أخرى.";
  }
}

function formatPrice(value: string) {
  return `${Number(value).toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`;
}

export function ProductsManagement({ initialProducts, categories }: ProductsManagementProps) {
  const [products, setProducts] = useState(initialProducts);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("updated_desc");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const activeCategories = useMemo(() => categories.filter((category) => category.isActive), [categories]);
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ar-EG");
    const filtered = products.filter((product) => {
      const matchesQuery = !query || [product.name, product.description ?? "", product.slug, product.categoryName]
        .some((value) => value.toLocaleLowerCase("ar-EG").includes(query));
      const matchesCategory = categoryFilter === "all" || product.categoryId === categoryFilter;
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "active" && product.isActive)
        || (statusFilter === "inactive" && !product.isActive)
        || (statusFilter === "published" && product.isPublished)
        || (statusFilter === "draft" && !product.isPublished)
        || (statusFilter === "needs_review" && product.isPublished && (!product.isActive || !product.categoryIsActive));
      return matchesQuery && matchesCategory && matchesStatus;
    });
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortOrder) {
        case "name_asc": return a.name.localeCompare(b.name, "ar");
        case "name_desc": return b.name.localeCompare(a.name, "ar");
        case "price_asc": return Number(a.basePrice) - Number(b.basePrice);
        case "price_desc": return Number(b.basePrice) - Number(a.basePrice);
        case "created_asc": return a.createdAt.localeCompare(b.createdAt);
        case "created_desc": return b.createdAt.localeCompare(a.createdAt);
        default: return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
    return sorted;
  }, [products, search, categoryFilter, statusFilter, sortOrder]);

  async function refreshProducts() {
    const response = await fetch("/api/admin/products", { cache: "no-store" });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    const body = await response.json() as { data: { products: ProductListItem[] } };
    setProducts(body.data.products);
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM, categoryId: activeCategories[0]?.id ?? "" });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  function openEdit(product: ProductListItem) {
    setForm({
      id: product.id,
      name: product.name,
      description: product.description ?? "",
      categoryId: product.categoryId,
      basePrice: product.basePrice,
      isActive: product.isActive,
      isPublished: product.isPublished,
      imageFiles: [],
    });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  function closeForm() {
    setFormOpen(false);
    setForm(EMPTY_FORM);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const payload = {
        name: form.name,
        description: form.description,
        categoryId: form.categoryId,
        basePrice: form.basePrice,
        isActive: form.isActive,
        isPublished: form.isPublished,
      };
      const response = await fetch(
        form.id ? `/api/admin/products/${form.id}` : "/api/admin/products",
        {
          method: form.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const body = await response.json() as { data: { product: { id: string } } };
      const productId = body.data.product.id;

      let uploadedCount = 0;
      for (const imageFile of form.imageFiles) {
        const imageData = new FormData();
        imageData.set("image", imageFile);
        const imageResponse = await fetch(`/api/admin/products/${productId}/images`, {
          method: "POST",
          body: imageData,
        });
        if (!imageResponse.ok) {
          const imageMessage = await getErrorMessage(imageResponse);
          await refreshProducts();
          setFormOpen(false);
          setNotice(`تم حفظ بيانات المنتج ورفع ${uploadedCount} صورة، لكن تعذر رفع بقية الصور: ${imageMessage}`);
          return;
        }
        uploadedCount += 1;
      }

      await refreshProducts();
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setNotice(form.id ? "تم تحديث المنتج بنجاح." : "تم إنشاء المنتج بنجاح.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر حفظ المنتج.");
    } finally {
      setIsSaving(false);
    }
  }

  async function patchProduct(product: ProductListItem, patch: { isActive?: boolean; isPublished?: boolean }, successMessage: string) {
    setBusyProductId(product.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      await refreshProducts();
      setNotice(successMessage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحديث المنتج.");
    } finally {
      setBusyProductId(null);
    }
  }

  async function removeImage(product: ProductListItem, imageId: string) {
    setBusyImageId(imageId);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${product.id}/images/${imageId}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      await refreshProducts();
      setNotice("تمت إزالة صورة المنتج.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر إزالة الصورة.");
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleCsvImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!csvFile) {
      setError("اختر ملف CSV للاستيراد أولًا.");
      return;
    }
    setIsImporting(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.set("file", csvFile);
      const response = await fetch("/api/admin/products/import", { method: "POST", body: formData });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const body = await response.json() as { data: { result: { importedCount: number } } };
      setCsvFile(null);
      const input = document.getElementById("products-csv-file") as HTMLInputElement | null;
      if (input) input.value = "";
      try {
        await refreshProducts();
        setNotice(`تم استيراد ${body.data.result.importedCount} منتج بنجاح.`);
      } catch {
        setNotice(`تم استيراد ${body.data.result.importedCount} منتج بنجاح، لكن تعذر تحديث القائمة. أعد تحميل الصفحة لعرضها.`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر استيراد ملف CSV.");
    } finally {
      setIsImporting(false);
    }
  }

  function renderProduct(product: ProductListItem) {
    const firstImage = product.images[0];
    return (
      <article key={product.id} className="rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-[10px] border border-[#e8e1d8] bg-[#f6f3ee]">
            {firstImage ? (
              <Image src={firstImage.imageUrl} alt={`صورة ${product.name}`} fill sizes="96px" unoptimized className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs font-semibold text-[#9a8c7e]">بدون صورة</div>
            )}
            {product.images.length > 1 ? (
              <span className="absolute bottom-1 left-1 rounded bg-[#292724]/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">+{product.images.length - 1}</span>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-[#292724]">{product.name}</h3>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${product.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>
                {product.isActive ? "نشط" : "غير نشط"}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${product.isPublished ? "bg-[#315e83]/10 text-[#315e83]" : "bg-[#e8e1d8] text-[#62594f]"}`}>
                {product.isPublished ? "منشور" : "مسودة"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#75695d]">{product.categoryName} <span className="font-mono text-[10px] text-[#9a8c7e]">({product.categorySlug})</span>{!product.categoryIsActive ? " · تصنيف غير نشط" : ""}</p>
            <p className="mt-1 text-sm font-bold text-[#292724]">{formatPrice(product.basePrice)}</p>
            {product.description ? <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#75695d]">{product.description}</p> : null}
            <p className="mt-1 text-xs text-[#9a8c7e]">الصور: {product.images.length} من 5</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <Link href={`/dashboard/products/${product.id}/variants`} className="inline-flex min-h-10 items-center rounded-[10px] border border-[#d9cfc4] px-3 text-xs font-semibold text-[#514a43] transition hover:bg-[#f6f3ee]">المتغيرات</Link>
            <button type="button" onClick={() => openEdit(product)} className="min-h-10 rounded-[10px] border border-[#e8e1d8] px-3 text-xs font-semibold text-[#292724] transition hover:bg-[#f6f3ee]">تعديل</button>
            <button
              type="button"
              onClick={() => void patchProduct(product, { isPublished: !product.isPublished }, product.isPublished ? "تم إلغاء نشر المنتج." : "تم نشر المنتج.")}
              disabled={busyProductId === product.id || !product.isActive}
              title={!product.isActive ? "فعّل المنتج قبل نشره" : undefined}
              className="min-h-10 rounded-[10px] border border-[#e8e1d8] px-3 text-xs font-semibold text-[#62594f] transition hover:bg-[#f6f3ee] disabled:opacity-50"
            >{product.isPublished ? "إلغاء النشر" : "نشر"}</button>
            <button
              type="button"
              onClick={() => void patchProduct(product, { isActive: !product.isActive }, product.isActive ? "تم إيقاف المنتج دون حذف سجله." : "تم تفعيل المنتج.")}
              disabled={busyProductId === product.id}
              className={`min-h-10 rounded-[10px] px-3 text-xs font-semibold transition disabled:opacity-50 ${product.isActive ? "border border-[#a33a32]/30 text-[#a33a32] hover:bg-[#a33a32]/5" : "border border-[#2f6b4f]/30 text-[#2f6b4f] hover:bg-[#2f6b4f]/5"}`}
            >{busyProductId === product.id ? "جارٍ الحفظ…" : product.isActive ? "إيقاف" : "تفعيل"}</button>
          </div>
        </div>
        <ProductVariantSummary
          productId={product.id}
          productActive={product.isActive}
          productPublished={product.isPublished}
          categoryActive={product.categoryIsActive}
        />
        {product.isPublished && (!product.isActive || !product.categoryIsActive) ? (
          <p className="mt-3 rounded-[9px] border border-[#8a5a16]/20 bg-[#8a5a16]/5 px-3 py-2 text-xs leading-5 text-[#8a5a16]">تنبيه تحقق: المنتج منشور لكن تصنيفه غير نشط؛ راجع حالة بيانات الكتالوج.</p>
        ) : null}
      </article>
    );
  }

  const currentProduct = form.id ? products.find((product) => product.id === form.id) ?? null : null;
  const remainingImageSlots = Math.max(0, 5 - (currentProduct?.images.length ?? 0));
  const selectedCategoryAllowed = activeCategories.some((category) => category.id === form.categoryId)
    || form.categoryId === currentProduct?.categoryId;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-sm font-semibold text-[#292724]">كتالوج المنتجات</p>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">أدر بيانات المنتج الأساسية، وانتقل إلى المتغيرات لإدارة الألوان والمقاسات والـSKU والباركود والسعر الخاص.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={activeCategories.length === 0}
          className="min-h-11 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white transition hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-50"
        >إضافة منتج</button>
      </div>

      {activeCategories.length === 0 ? (
        <div className="rounded-xl border border-[#e8e1d8] bg-white p-4 text-sm leading-7 text-[#75695d]">
          يجب إنشاء تصنيف نشط واحد على الأقل قبل إضافة المنتجات. <a className="font-semibold text-[#292724] underline" href="/dashboard/categories">الانتقال إلى التصنيفات</a>
        </div>
      ) : null}

      {error ? <div role="alert" className="rounded-[10px] border border-[#a33a32]/25 bg-[#a33a32]/5 px-4 py-3 text-sm leading-6 text-[#8f302a]">{error}</div> : null}
      {notice ? <div role="status" className="rounded-[10px] border border-[#2f6b4f]/20 bg-[#2f6b4f]/5 px-4 py-3 text-sm leading-6 text-[#2f6b4f]">{notice}</div> : null}

      {formOpen ? (
        <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#d9cfc4] bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#292724]">{form.id ? "تعديل المنتج" : "إضافة منتج جديد"}</h2>
              <p className="mt-1 text-xs leading-6 text-[#75695d]">الحقول الأساسية مطلوبة. تُدار خصائص المنتج ومتغيراته من صفحة المتغيرات.</p>
            </div>
            <button type="button" onClick={closeForm} disabled={isSaving} aria-label="إغلاق النموذج" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-[#e8e1d8] text-[#62594f] hover:bg-[#f6f3ee]">×</button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold text-[#514a43] md:col-span-2">
              <span>اسم المنتج *</span>
              <input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15" placeholder="مثال: قميص قطني كلاسيكي" />
            </label>

            <label className="space-y-2 text-sm font-semibold text-[#514a43]">
              <span>التصنيف *</span>
              <select required value={form.categoryId} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15">
                <option value="" disabled>اختر التصنيف</option>
                {categories.map((category) => {
                  const isCurrentInactive = category.id === form.categoryId && !category.isActive;
                  return <option key={category.id} value={category.id} disabled={!category.isActive && !isCurrentInactive}>{category.name}{isCurrentInactive ? " (غير نشط - مرتبط حاليًا)" : !category.isActive ? " (غير نشط)" : ""}</option>;
                })}
              </select>
            </label>

            <label className="space-y-2 text-sm font-semibold text-[#514a43]">
              <span>السعر الأساسي (جنيه مصري) *</span>
              <input required type="number" min="0" max="9999999999.99" step="0.01" value={form.basePrice} onChange={(event) => setForm((current) => ({ ...current, basePrice: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15" placeholder="0.00" />
            </label>

            <label className="space-y-2 text-sm font-semibold text-[#514a43] md:col-span-2">
              <span>وصف المنتج</span>
              <textarea rows={4} maxLength={2000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 py-2.5 text-sm font-normal leading-7 text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15" placeholder="اكتب وصفًا واضحًا للمنتج ومميزاته." />
              <span className="block text-left text-[11px] font-normal text-[#9a8c7e]">{form.description.length} / 2000</span>
            </label>

            <div className="flex flex-wrap gap-5 md:col-span-2">
              <label className="flex items-center gap-3 text-sm font-medium text-[#292724]">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked, isPublished: event.target.checked ? current.isPublished : false }))} className="size-4 accent-[#292724]" />
                المنتج نشط
              </label>
              <label className="flex items-center gap-3 text-sm font-medium text-[#292724]">
                <input type="checkbox" checked={form.isPublished} disabled={!form.isActive} onChange={(event) => setForm((current) => ({ ...current, isPublished: event.target.checked }))} className="size-4 accent-[#292724]" />
                نشر المنتج في المتجر
              </label>
            </div>
          </div>

          {currentProduct ? (
            <section className="space-y-3 border-t border-[#e8e1d8] pt-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#292724]">الصور الحالية</h3>
                <span className="text-xs text-[#75695d]">{currentProduct.images.length} / 5</span>
              </div>
              {currentProduct.images.length ? (
                <div className="flex flex-wrap gap-3">
                  {currentProduct.images.map((image) => (
                    <div key={image.id} className="relative size-20 overflow-hidden rounded-[10px] border border-[#e8e1d8] bg-[#f6f3ee]">
                      <Image src={image.imageUrl} alt={`صورة المنتج ${currentProduct.name}`} fill sizes="80px" unoptimized className="object-cover" />
                      <button type="button" onClick={() => void removeImage(currentProduct, image.id)} disabled={busyImageId === image.id || isSaving} className="absolute left-1 top-1 flex size-6 items-center justify-center rounded-full bg-[#292724]/85 text-sm text-white disabled:opacity-50" aria-label="إزالة الصورة">×</button>
                    </div>
                  ))}
                </div>
              ) : <p className="text-xs text-[#9a8c7e]">لم تُرفع صور لهذا المنتج بعد.</p>}
            </section>
          ) : null}

          <label className="block space-y-2 border-t border-[#e8e1d8] pt-4 text-sm font-semibold text-[#514a43]">
            <span>صور المنتج {form.id ? "الإضافية" : ""}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              disabled={remainingImageSlots === 0 || isSaving}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                const allowedCount = remainingImageSlots;
                setForm((current) => ({ ...current, imageFiles: files.slice(0, allowedCount) }));
              }}
              className="block min-h-11 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 py-2 text-xs font-normal text-[#62594f] file:ml-3 file:rounded-md file:border-0 file:bg-[#e8e1d8] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#292724] disabled:opacity-50"
            />
            <span className="block text-xs font-normal leading-6 text-[#75695d]">PNG أو JPEG أو WebP، بحد أقصى 3 ميجابايت للصورة و5 صور للمنتج. الصور المختارة: {form.imageFiles.length}.</span>
          </label>

          {form.imageFiles.length > 0 ? (
            <ul className="space-y-1 text-xs font-normal text-[#75695d]">
              {form.imageFiles.map((file) => <li key={`${file.name}-${file.lastModified}`}>{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</li>)}
            </ul>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-[#e8e1d8] pt-4">
            <button type="submit" disabled={isSaving || !selectedCategoryAllowed} className="min-h-11 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white hover:bg-[#403c37] disabled:opacity-50">
              {isSaving ? "جارٍ الحفظ…" : "حفظ المنتج"}
            </button>
            <button type="button" onClick={closeForm} disabled={isSaving} className="min-h-11 rounded-[10px] border border-[#e8e1d8] px-5 text-sm font-semibold text-[#62594f] hover:bg-[#f6f3ee] disabled:opacity-50">إلغاء</button>
          </div>
        </form>
      ) : null}

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-[#292724]">أدوات إدارة الكتالوج</h2>
            <p className="mt-1 text-xs leading-6 text-[#75695d]">ابحث وفلتر ورتّب المنتجات، أو استورد منتجات جديدة من CSV وصدّر بيانات الكتالوج الحالية.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/api/admin/products/export?template=1" className="inline-flex min-h-10 items-center rounded-[10px] border border-[#d9cfc4] px-3 text-xs font-semibold text-[#514a43] hover:bg-[#f6f3ee]">تحميل قالب CSV</a>
            <a href="/api/admin/products/export" className="inline-flex min-h-10 items-center rounded-[10px] bg-[#292724] px-3 text-xs font-semibold text-white hover:bg-[#403c37]">تصدير المنتجات CSV</a>
          </div>
        </div>
        <form onSubmit={handleCsvImport} className="grid gap-3 rounded-[10px] bg-[#f6f3ee] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="space-y-2 text-xs font-semibold text-[#514a43]">
            <span>استيراد منتجات من ملف CSV (UTF-8، حتى 5 ميجابايت و1000 منتج)</span>
            <input id="products-csv-file" type="file" accept=".csv,text/csv" onChange={(event) => setCsvFile(event.target.files?.[0] ?? null)} className="block min-h-10 w-full rounded-[9px] border border-[#d9cfc4] bg-white px-2 py-1.5 text-xs font-normal file:ml-2 file:rounded-md file:border-0 file:bg-[#e8e1d8] file:px-2 file:py-1 file:text-xs file:font-semibold" />
          </label>
          <button type="submit" disabled={!csvFile || isImporting} className="min-h-10 rounded-[10px] border border-[#75695d] px-4 text-xs font-semibold text-[#292724] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50">{isImporting ? "جارٍ الاستيراد…" : "استيراد CSV"}</button>
          <p className="text-[11px] leading-5 text-[#75695d] sm:col-span-2">الاستيراد يضيف منتجات جديدة فقط ولا يحدّث المنتجات الموجودة. استخدم قيمة category_slug الظاهرة بجوار اسم التصنيف، وحالات is_active وis_published بالقيمتين true أو false. يجب أن يكون التصنيف موجودًا ونشطًا. تُراجع جميع الصفوف قبل اعتماد الاستيراد، ولا تُحفظ أي صفوف عند وجود خطأ.</p>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-[#292724]">كل المنتجات</h2>
          <span className="text-xs text-[#75695d]">عرض {visibleProducts.length} من {products.length} منتج</span>
        </div>
        <div className="grid gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43] sm:col-span-2 xl:col-span-1">
            <span>البحث</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="اسم المنتج أو الوصف أو التصنيف" className="min-h-10 w-full rounded-[9px] border border-[#d9cfc4] px-3 text-xs font-normal outline-none focus:border-[#75695d]" />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
            <span>التصنيف</span>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="min-h-10 w-full rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-xs font-normal">
              <option value="all">كل التصنيفات</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name} ({category.slug}){category.isActive ? "" : " (غير نشط)"}</option>)}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
            <span>الحالة</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-10 w-full rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-xs font-normal">
              <option value="all">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
              <option value="published">منشور</option>
              <option value="draft">مسودة</option>
              <option value="needs_review">يحتاج مراجعة</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
            <span>الترتيب</span>
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="min-h-10 w-full rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-xs font-normal">
              <option value="updated_desc">آخر تحديث</option>
              <option value="created_desc">الأحدث إنشاءً</option>
              <option value="created_asc">الأقدم إنشاءً</option>
              <option value="name_asc">الاسم: أ إلى ي</option>
              <option value="name_desc">الاسم: ي إلى أ</option>
              <option value="price_asc">السعر: من الأقل للأعلى</option>
              <option value="price_desc">السعر: من الأعلى للأقل</option>
            </select>
          </label>
          {(search || categoryFilter !== "all" || statusFilter !== "all" || sortOrder !== "updated_desc") ? (
            <div className="sm:col-span-2 xl:col-span-4">
              <button type="button" onClick={() => { setSearch(""); setCategoryFilter("all"); setStatusFilter("all"); setSortOrder("updated_desc"); }} className="text-xs font-semibold text-[#75695d] underline">مسح البحث والفلاتر</button>
            </div>
          ) : null}
        </div>
        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfc3b7] bg-white px-5 py-10 text-center">
            <p className="font-semibold text-[#292724]">لا توجد منتجات بعد</p>
            <p className="mt-2 text-sm text-[#75695d]">أضف المنتج الأول لبدء بناء الكتالوج.</p>
          </div>
        ) : visibleProducts.length > 0 ? visibleProducts.map(renderProduct) : (
          <div className="rounded-xl border border-dashed border-[#cfc3b7] bg-white px-5 py-8 text-center">
            <p className="font-semibold text-[#292724]">لا توجد نتائج مطابقة</p>
            <p className="mt-2 text-sm text-[#75695d]">غيّر كلمات البحث أو الفلاتر لعرض منتجات أخرى.</p>
          </div>
        )}
      </section>
    </div>
  );
}
