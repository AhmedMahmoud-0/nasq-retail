import { expect, test } from "@playwright/test";

test("the Arabic Nasq storefront homepage and catalog load", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle(/نَسَق/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: /اختياراتك اليومية/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "التصنيفات" })).toBeVisible();
  await expect(page.getByRole("link", { name: "كل المنتجات" }).first()).toHaveAttribute("href", "/shop");

  await page.goto("/shop", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "كل المنتجات", exact: true })).toBeVisible();
  const desktopCatalogForm = page.locator("aside form");
  await expect(desktopCatalogForm.locator('input[name="q"]')).toBeVisible();
  await expect(desktopCatalogForm.locator('select[name="size"]')).toBeVisible();
  await expect(desktopCatalogForm.locator('select[name="color"]')).toBeVisible();
  await expect(desktopCatalogForm.locator('input[name="min"]')).toBeVisible();
  await expect(desktopCatalogForm.locator('input[name="max"]')).toBeVisible();
});

test("the storefront catalog filters are available from the mobile drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shop", { waitUntil: "domcontentloaded" });
  const overflowReport = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const documentWidth = document.documentElement.scrollWidth;
    const offenders = Array.from(document.body.querySelectorAll<HTMLElement>("*"))
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id || null,
          className: typeof element.className === "string" ? element.className : null,
          text: (element.innerText || element.getAttribute("aria-label") || "").trim().slice(0, 80),
          left: Math.round(rect.left * 100) / 100,
          right: Math.round(rect.right * 100) / 100,
          width: Math.round(rect.width * 100) / 100,
          position: style.position,
          overflowX: style.overflowX,
        };
      })
      .filter((item) => item.left < -1 || item.right > viewportWidth + 1)
      .slice(0, 30);

    return { viewportWidth, documentWidth, offenders };
  });
  expect(overflowReport.documentWidth, `Mobile horizontal overflow details: ${JSON.stringify(overflowReport, null, 2)}`).toBeLessThanOrEqual(overflowReport.viewportWidth);

  const filterDrawer = page.locator("details").filter({ hasText: "تصفية وترتيب المنتجات" });
  await expect(filterDrawer.locator("summary")).toBeVisible();
  await filterDrawer.locator("summary").click();
  await expect(filterDrawer.locator('select[name="size"]')).toBeVisible();
  await expect(filterDrawer.locator('select[name="color"]')).toBeVisible();
  await expect(filterDrawer.locator('input[name="available"]')).toBeVisible();
});
