import { expect, test } from "@playwright/test";

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("publishes a valid PWA manifest and the required icon dimensions", async ({ request }) => {
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBeTruthy();

  const manifest = await manifestResponse.json() as {
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string }>;
  };

  expect(manifest.name).toContain("نَسَق");
  expect(manifest.short_name).toBe("نَسَق");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.theme_color).toBe("#292724");
  expect(manifest.background_color).toBe("#F6F3EE");
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));

  for (const requiredSize of [192, 512]) {
    const icon = manifest.icons.find((item) => item.sizes === `${requiredSize}x${requiredSize}`);
    expect(icon).toBeDefined();
    expect(icon?.type).toBe("image/png");

    const iconResponse = await request.get(icon!.src);
    expect(iconResponse.ok()).toBeTruthy();
    expect(iconResponse.headers()["content-type"]).toContain("image/png");

    const image = Buffer.from(await iconResponse.body());
    expect(image.subarray(0, 8).equals(pngSignature)).toBeTruthy();
    expect(image.readUInt32BE(16)).toBe(requiredSize);
    expect(image.readUInt32BE(20)).toBe(requiredSize);
  }

  const appleIconResponse = await request.get("/apple-touch-icon.png");
  expect(appleIconResponse.ok()).toBeTruthy();
  const appleIcon = Buffer.from(await appleIconResponse.body());
  expect(appleIcon.subarray(0, 8).equals(pngSignature)).toBeTruthy();
  expect(appleIcon.readUInt32BE(16)).toBe(180);
  expect(appleIcon.readUInt32BE(20)).toBe(180);
});

test("shows useful manual installation instructions when the browser has no native prompt", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("beforeinstallprompt", (event) => event.stopImmediatePropagation(), true);
  });
  await page.goto("/");

  const installButton = page.getByRole("button", { name: "طريقة تثبيت التطبيق" });
  await expect(installButton).toBeVisible();
  await installButton.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("قائمة المتصفح");
  await expect(dialog).toContainText("Add to Home Screen");
  await expect(dialog.getByRole("button", { name: "فهمت" })).toBeVisible();
});

test("shows the iOS Safari Add to Home Screen instructions", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("beforeinstallprompt", (event) => event.stopImmediatePropagation(), true);
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "طريقة تثبيت التطبيق" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("افتح نَسَق في متصفح Safari");
  await expect(dialog).toContainText("Share");
  await expect(dialog).toContainText("Add to Home Screen");
});

test("uses the browser install prompt when beforeinstallprompt is available", async ({ page }) => {
  await page.goto("/");
  // Wait for the client CTA to mount and register its browser event listeners before dispatching the event.
  await expect(page.getByRole("button", { name: "طريقة تثبيت التطبيق" })).toBeVisible();

  await page.evaluate(() => {
    const testWindow = window as Window & { __nasqInstallPromptCalled?: boolean };
    const installEvent = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted"; platform: string }>;
    };

    installEvent.prompt = async () => {
      testWindow.__nasqInstallPromptCalled = true;
    };
    installEvent.userChoice = Promise.resolve({ outcome: "accepted", platform: "webapp" });
    window.dispatchEvent(installEvent);
  });

  const installButton = page.getByRole("button", { name: "تثبيت التطبيق" });
  await expect(installButton).toBeVisible();
  await installButton.click();

  await expect(page.getByRole("status")).toHaveText("جارٍ إكمال التثبيت…");
  expect(await page.evaluate(() => (window as Window & { __nasqInstallPromptCalled?: boolean }).__nasqInstallPromptCalled)).toBe(true);

  // The browser confirms completion separately from the user accepting the prompt.
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByRole("status")).toHaveText("التطبيق مثبت بالفعل");
});

test("shows the installed state when opened in standalone display mode", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", {
      configurable: true,
      value: true,
    });
  });

  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("التطبيق مثبت بالفعل");
  await expect(page.getByRole("button", { name: /تثبيت التطبيق|طريقة تثبيت التطبيق/ })).toHaveCount(0);
});
