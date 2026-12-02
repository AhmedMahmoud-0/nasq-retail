import { expect, test } from "@playwright/test";

test("the Arabic Nasq foundation page loads", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle(/نَسَق/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "نَسَق" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /أساس تقني واحد/ })).toBeVisible();
});
