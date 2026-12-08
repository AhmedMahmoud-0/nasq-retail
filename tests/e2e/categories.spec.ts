import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

async function signIn(
  page: Page,
  user: { email: string; password: string },
  expectedDestination: "/dashboard" | "/dashboard/pos" = "/dashboard",
) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(user.email);
  await page.getByLabel("كلمة المرور").fill(user.password);
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/sign-in/email" && response.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await responsePromise).ok()).toBe(true);
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`));
}

async function cleanCategories(ids: string[]) {
  if (!ids.length) return;
  await testPrisma.auditLog.deleteMany({ where: { entityType: "CATEGORY", entityId: { in: ids } } });
  for (const id of [...ids].reverse()) {
    await testPrisma.category.deleteMany({ where: { id } });
  }
}

test("Admin can manage root and child categories, upload an image, and control ordering and status", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const ids: string[] = [];
  const tag = randomUUID().slice(0, 6);

  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "التصنيفات" })).toBeVisible();
    await page.goto("/dashboard/categories");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "التصنيفات", exact: true })).toBeVisible();

    const rootResponse = await page.request.post("/api/admin/categories", {
      data: { name: `ملابس رجالية ${tag}`, description: "تصنيف رئيسي", parentId: null, sortOrder: 2 },
    });
    expect(rootResponse.status()).toBe(201);
    const rootBody = await rootResponse.json() as { data: { category: { id: string } } };
    const rootId = rootBody.data.category.id;
    ids.push(rootId);

    const childResponse = await page.request.post("/api/admin/categories", {
      data: { name: `قمصان ${tag}`, parentId: rootId, sortOrder: 8 },
    });
    expect(childResponse.status()).toBe(201);
    const childBody = await childResponse.json() as { data: { category: { id: string } } };
    const childId = childBody.data.category.id;
    ids.push(childId);

    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jcY8AAAAASUVORK5CYII=", "base64");
    const imageResponse = await page.request.post(`/api/admin/categories/${rootId}/image`, {
      multipart: { image: { name: "category.png", mimeType: "image/png", buffer: png } },
    });
    expect(imageResponse.ok()).toBe(true);

    const publicImageResponse = await page.request.get(`/api/catalog/categories/${rootId}/image`);
    expect(publicImageResponse.status()).toBe(200);
    expect(publicImageResponse.headers()["content-type"]).toBe("image/png");

    const removeImageResponse = await page.request.delete(`/api/admin/categories/${rootId}/image`);
    expect(removeImageResponse.ok()).toBe(true);
    expect((await page.request.get(`/api/catalog/categories/${rootId}/image`)).status()).toBe(404);

    await page.reload();
    await expect(page.getByText(`ملابس رجالية ${tag}`)).toBeVisible();
    await expect(page.getByText(`قمصان ${tag}`)).toBeVisible();

    const invalidChildResponse = await page.request.post("/api/admin/categories", {
      data: { name: `مستوى ثالث ${tag}`, parentId: childId, sortOrder: 0 },
    });
    expect(invalidChildResponse.status()).toBe(400);

    const invalidParentDeactivation = await page.request.patch(`/api/admin/categories/${rootId}`, {
      data: { isActive: false },
    });
    expect(invalidParentDeactivation.status()).toBe(400);

    expect((await page.request.patch(`/api/admin/categories/${childId}`, {
      data: { sortOrder: 1 },
    })).ok()).toBe(true);
    expect((await page.request.patch(`/api/admin/categories/${childId}`, {
      data: { isActive: false },
    })).ok()).toBe(true);
    expect((await page.request.patch(`/api/admin/categories/${rootId}`, {
      data: { isActive: false },
    })).ok()).toBe(true);
  } finally {
    await cleanCategories(ids);
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot open category administration or its API", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "التصنيفات" })).toHaveCount(0);
    await page.goto("/dashboard/categories");
    await expect(page).toHaveURL(/\/forbidden$/);
    const response = await page.request.get("/api/admin/categories");
    expect(response.status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
