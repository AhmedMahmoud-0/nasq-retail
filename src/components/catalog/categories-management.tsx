"use client";

import Image from "next/image";
import { useMemo, useState, type FormEvent } from "react";
import type { CategoryListItem } from "@/modules/catalog/types";

interface CategoriesManagementProps {
  initialCategories: CategoryListItem[];
}

interface CategoryFormState {
  id: string | null;
  name: string;
  description: string;
  parentId: string;
  sortOrder: string;
  isActive: boolean;
  imageFile: File | null;
}

const EMPTY_FORM: CategoryFormState = {
  id: null,
  name: "",
  description: "",
  parentId: "",
  sortOrder: "0",
  isActive: true,
  imageFile: null,
};

async function getErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? "تعذر تنفيذ العملية. حاول مرة أخرى.";
  } catch {
    return "تعذر تنفيذ العملية. حاول مرة أخرى.";
  }
}

export function CategoriesManagement({ initialCategories }: CategoriesManagementProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const roots = useMemo(
    () => categories.filter((category) => category.parentId === null),
    [categories],
  );

  async function refreshCategories() {
    const response = await fetch("/api/admin/categories", { cache: "no-store" });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    const body = await response.json() as { data: { categories: CategoryListItem[] } };
    setCategories(body.data.categories);
  }

  function openCreate(parentId: string | null = null) {
    setForm({ ...EMPTY_FORM, parentId: parentId ?? "" });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  function openEdit(category: CategoryListItem) {
    setForm({
      id: category.id,
      name: category.name,
      description: category.description ?? "",
      parentId: category.parentId ?? "",
      sortOrder: String(category.sortOrder),
      isActive: category.isActive,
      imageFile: null,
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
        parentId: form.parentId || null,
        sortOrder: Number(form.sortOrder),
        ...(form.id ? { isActive: form.isActive } : {}),
      };
      const response = await fetch(
        form.id ? `/api/admin/categories/${form.id}` : "/api/admin/categories",
        {
          method: form.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const body = await response.json() as { data: { category: { id: string } } };
      const categoryId = body.data.category.id;

      if (form.imageFile) {
        const imageData = new FormData();
        imageData.set("image", form.imageFile);
        const imageResponse = await fetch(`/api/admin/categories/${categoryId}/image`, {
          method: "POST",
          body: imageData,
        });
        if (!imageResponse.ok) {
          const imageMessage = await getErrorMessage(imageResponse);
          await refreshCategories();
          setFormOpen(false);
          setNotice(`تم حفظ بيانات التصنيف، لكن تعذر رفع الصورة: ${imageMessage}`);
          return;
        }
      }

      await refreshCategories();
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setNotice(form.id ? "تم تحديث التصنيف بنجاح." : "تم إنشاء التصنيف بنجاح.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر حفظ التصنيف.");
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleCategory(category: CategoryListItem) {
    setBusyCategoryId(category.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/categories/${category.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !category.isActive }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      await refreshCategories();
      setNotice(category.isActive ? "تم تعطيل التصنيف." : "تم تفعيل التصنيف.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تغيير حالة التصنيف.");
    } finally {
      setBusyCategoryId(null);
    }
  }

  async function removeImage(category: CategoryListItem) {
    setBusyCategoryId(category.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/categories/${category.id}/image`, { method: "DELETE" });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      await refreshCategories();
      setNotice("تمت إزالة صورة التصنيف.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر إزالة الصورة.");
    } finally {
      setBusyCategoryId(null);
    }
  }

  function renderCategory(category: CategoryListItem, isChild = false) {
    return (
      <article
        key={category.id}
        className={`rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5 ${isChild ? "sm:mr-8" : ""}`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="relative size-[68px] shrink-0 overflow-hidden rounded-[10px] border border-[#e8e1d8] bg-[#f6f3ee]">
              {category.imageUrl ? (
                <Image src={category.imageUrl} alt={`صورة ${category.name}`} fill sizes="68px" unoptimized className="object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs font-semibold text-[#9a8c7e]">صورة</div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-bold text-[#292724]">{category.name}</h3>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${category.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>
                  {category.isActive ? "نشط" : "غير نشط"}
                </span>
                {isChild ? <span className="rounded-full bg-[#e8e1d8] px-2.5 py-1 text-[11px] text-[#62594f]">تصنيف فرعي</span> : null}
              </div>
              {category.description ? <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#75695d]">{category.description}</p> : null}
              <p className="mt-1 text-xs text-[#9a8c7e]">
                الترتيب: {category.sortOrder}{!isChild ? ` · التصنيفات الفرعية: ${category.childCount}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {!isChild ? (
              <button
                type="button"
                onClick={() => openCreate(category.id)}
                className="min-h-10 rounded-[10px] border border-[#e8e1d8] px-3 text-xs font-semibold text-[#62594f] transition hover:bg-[#f6f3ee]"
              >
                إضافة تصنيف فرعي
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => openEdit(category)}
              className="min-h-10 rounded-[10px] border border-[#e8e1d8] px-3 text-xs font-semibold text-[#292724] transition hover:bg-[#f6f3ee]"
            >
              تعديل
            </button>
            {category.imageUrl ? (
              <button
                type="button"
                onClick={() => void removeImage(category)}
                disabled={busyCategoryId === category.id}
                className="min-h-10 rounded-[10px] border border-[#e8e1d8] px-3 text-xs font-semibold text-[#75695d] transition hover:bg-[#f6f3ee] disabled:opacity-50"
              >
                إزالة الصورة
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void toggleCategory(category)}
              disabled={busyCategoryId === category.id}
              className={`min-h-10 rounded-[10px] px-3 text-xs font-semibold transition disabled:opacity-50 ${category.isActive ? "border border-[#a33a32]/30 text-[#a33a32] hover:bg-[#a33a32]/5" : "border border-[#2f6b4f]/30 text-[#2f6b4f] hover:bg-[#2f6b4f]/5"}`}
            >
              {busyCategoryId === category.id ? "جارٍ الحفظ…" : category.isActive ? "تعطيل" : "تفعيل"}
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-sm font-semibold text-[#292724]">بنية التصنيفات</p>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">التصنيف الرئيسي يمكن أن يحتوي على تصنيفات فرعية بمستوى واحد فقط.</p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          className="min-h-11 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white transition hover:bg-[#403c37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2"
        >
          تصنيف جديد
        </button>
      </div>

      {notice ? <p role="status" className="rounded-[10px] border border-[#2f6b4f]/20 bg-[#2f6b4f]/5 px-4 py-3 text-sm text-[#2f6b4f]">{notice}</p> : null}
      {error ? <p role="alert" className="rounded-[10px] border border-[#a33a32]/20 bg-[#a33a32]/5 px-4 py-3 text-sm text-[#a33a32]">{error}</p> : null}

      {formOpen ? (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 rounded-xl border border-[#b6a38f] bg-white p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#292724]">{form.id ? "تعديل التصنيف" : form.parentId ? "إضافة تصنيف فرعي" : "إضافة تصنيف رئيسي"}</h2>
            <button type="button" onClick={closeForm} className="min-h-9 rounded-[10px] px-3 text-sm text-[#75695d] hover:bg-[#f6f3ee]">إغلاق</button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#292724]">اسم التصنيف</span>
              <input
                required minLength={2} maxLength={80}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="min-h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#292724]">التصنيف الرئيسي</span>
              <select
                value={form.parentId}
                onChange={(event) => setForm((current) => ({ ...current, parentId: event.target.value }))}
                disabled={Boolean(form.id && categories.some((category) => category.parentId === form.id))}
                className="min-h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d] disabled:bg-[#f6f3ee]"
              >
                <option value="">تصنيف رئيسي</option>
                {roots.filter((category) => category.id !== form.id && category.isActive).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-[#292724]">الوصف (اختياري)</span>
              <textarea
                rows={3} maxLength={500}
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-3 text-sm leading-6 outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#75695d]/15"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#292724]">الترتيب</span>
              <input
                type="number" min={0} max={9999} step={1} required
                value={form.sortOrder}
                onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))}
                className="min-h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d]"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#292724]">صورة التصنيف</span>
              <input
                type="file" accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setForm((current) => ({ ...current, imageFile: event.target.files?.[0] ?? null }))}
                className="block min-h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2 text-xs text-[#62594f] file:ml-3 file:rounded-[8px] file:border-0 file:bg-[#f6f3ee] file:px-3 file:py-2 file:text-xs file:font-semibold"
              />
              <span className="mt-1 block text-[11px] text-[#9a8c7e]">PNG أو JPEG أو WebP · حتى 3 ميجابايت · صور منتجات رجالية فقط</span>
            </label>
            {form.id ? (
              <label className="flex items-center gap-3 md:col-span-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))}
                  className="size-4 accent-[#292724]"
                />
                <span className="text-sm font-medium text-[#292724]">التصنيف نشط</span>
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#e8e1d8] pt-4">
            <button type="submit" disabled={isSaving} className="min-h-11 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white hover:bg-[#403c37] disabled:opacity-50">
              {isSaving ? "جارٍ الحفظ…" : "حفظ التصنيف"}
            </button>
            <button type="button" onClick={closeForm} disabled={isSaving} className="min-h-11 rounded-[10px] border border-[#e8e1d8] px-5 text-sm font-semibold text-[#62594f] hover:bg-[#f6f3ee] disabled:opacity-50">
              إلغاء
            </button>
          </div>
        </form>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-[#292724]">كل التصنيفات</h2>
          <span className="text-xs text-[#75695d]">{categories.length} تصنيف</span>
        </div>
        {roots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfc3b7] bg-white px-5 py-10 text-center">
            <p className="font-semibold text-[#292724]">لا توجد تصنيفات بعد</p>
            <p className="mt-2 text-sm text-[#75695d]">ابدأ بإضافة تصنيف رئيسي، ثم أضف تحته التصنيفات الفرعية عند الحاجة.</p>
          </div>
        ) : (
          roots.map((root) => (
            <div key={root.id} className="space-y-2">
              {renderCategory(root)}
              {categories.filter((category) => category.parentId === root.id).map((child) => renderCategory(child, true))}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
