import { AppError } from "@/server/errors/app-error";
import { ROLE_KEYS, validateRoleAssignment, type RoleKey } from "./permissions";

export interface CreateManagedUserInput {
  name: string;
  email: string;
  password: string;
  roleKeys: RoleKey[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400 });
}

export function parseCreateManagedUserInput(value: unknown): CreateManagedUserInput {
  if (!isRecord(value)) return reject("بيانات إنشاء المستخدم غير صحيحة.");
  const allowedKeys = ["name", "email", "password", "roleKeys"];
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    return reject("تحتوي البيانات على حقول غير مسموح بها.");
  }

  const name = typeof value.name === "string" ? value.name.trim() : "";
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
  const password = typeof value.password === "string" ? value.password : "";
  const roleKeys = Array.isArray(value.roleKeys) ? value.roleKeys : [];

  if (name.length < 2 || name.length > 100) return reject("الاسم يجب أن يكون بين حرفين و100 حرف.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reject("أدخل بريدًا إلكترونيًا صحيحًا.");
  }
  if (password.length < 12 || password.length > 128) {
    return reject("كلمة المرور يجب أن تكون بين 12 و128 حرفًا.");
  }
  if (!roleKeys.every((key) => typeof key === "string") || !validateRoleAssignment(roleKeys as string[])) {
    return reject("تعيين الأدوار المحدد غير صالح.");
  }

  return { name, email, password, roleKeys: roleKeys as RoleKey[] };
}

export function parseRoleKeysInput(value: unknown): RoleKey[] {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "roleKeys")) {
    return reject("بيانات الأدوار غير صحيحة.");
  }
  const roleKeys = Array.isArray(value.roleKeys) ? value.roleKeys : [];
  if (!roleKeys.every((key) => typeof key === "string") || !validateRoleAssignment(roleKeys as string[])) {
    return reject("تعيين الأدوار المحدد غير صالح.");
  }
  return roleKeys as RoleKey[];
}

export function parseActiveStatusInput(value: unknown): boolean {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.isActive !== "boolean") {
    return reject("حالة المستخدم المحددة غير صحيحة.");
  }
  return value.isActive;
}

export function isBuiltInRoleKey(value: string): value is RoleKey {
  return ROLE_KEYS.includes(value as RoleKey);
}
