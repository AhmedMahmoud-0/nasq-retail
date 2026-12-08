import { NextResponse, type NextRequest } from "next/server";
import { getExpenseManagementSetup, recordExpense } from "@/modules/accounting/expenses";
import { detectExpenseAttachmentMimeType, EXPENSE_ATTACHMENT_MAX_BYTES, normalizeExpenseAttachmentFileName } from "@/modules/accounting/expense-attachment-validation";
import { parseCreateExpenseInput } from "@/modules/accounting/expense-validation";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const setup = await getExpenseManagementSetup(request.nextUrl.searchParams.get("search") ?? "");
  return NextResponse.json({ data: setup }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > EXPENSE_ATTACHMENT_MAX_BYTES + 128 * 1024) {
    throw new AppError("حجم المرفق يجب ألا يتجاوز 5 ميجابايت.", { code: "EXPENSE_ATTACHMENT_SIZE_INVALID", statusCode: 400 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new AppError("تعذر قراءة بيانات المصروف.", { code: "EXPENSE_FORM_INVALID", statusCode: 400 });
  }

  const input = parseCreateExpenseInput({
    categoryId: formData.get("categoryId"),
    financeCashAccountId: formData.get("financeCashAccountId"),
    paymentMethodId: formData.get("paymentMethodId"),
    amount: formData.get("amount"),
    occurredAt: formData.get("occurredAt"),
    reference: formData.get("reference"),
    notes: formData.get("notes"),
  });

  const file = formData.get("attachment");
  let attachment: { data: Uint8Array; mimeType: "application/pdf" | "image/jpeg" | "image/png" | "image/webp"; fileName: string } | undefined;
  if (file !== null && file !== "") {
    if (!(file instanceof File)) {
      throw new AppError("ملف المرفق غير صالح.", { code: "EXPENSE_ATTACHMENT_INVALID", statusCode: 400 });
    }
    if (file.size < 1 || file.size > EXPENSE_ATTACHMENT_MAX_BYTES) {
      throw new AppError("حجم المرفق يجب ألا يتجاوز 5 ميجابايت.", { code: "EXPENSE_ATTACHMENT_SIZE_INVALID", statusCode: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = detectExpenseAttachmentMimeType(bytes);
    if (!mimeType) {
      throw new AppError("صيغة المرفق غير مدعومة. استخدم PDF أو PNG أو JPEG أو WebP.", { code: "EXPENSE_ATTACHMENT_TYPE_INVALID", statusCode: 400 });
    }
    attachment = { data: bytes, mimeType, fileName: normalizeExpenseAttachmentFileName(file.name) };
  }

  const expense = await recordExpense(input, actor.user.id, attachment);
  return NextResponse.json({ data: { expense } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
