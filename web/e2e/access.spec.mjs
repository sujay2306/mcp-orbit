// Signing in to a gateway that has an admin token, and importing servers found in another app's config.
import { test, expect } from "@playwright/test";
import { startGateway, watchForErrors, demoServer, writeFileSync, mkdirSync, join } from "./gateway.mjs";

test.describe("with an admin token", () => {
  const ADMIN = "ui-test-admin-token";
  let gw;
  test.beforeAll(async () => {
    gw = await startGateway({ adminToken: ADMIN });
  });
  test.afterAll(async () => {
    await gw?.stop();
  });

  test("the dashboard asks for the token and refuses a wrong one", async ({ page }) => {
    await page.goto(gw.base);
    await expect(page.getByLabel("Admin token")).toBeVisible();
    await expect(page.locator("nav.side")).toHaveCount(0);
    await page.getByLabel("Admin token").fill("not-the-token");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That token didn't work.")).toBeVisible();
    await expect(page.locator("nav.side")).toHaveCount(0);
  });

  test("the right token opens the dashboard, and Sign out closes it again", async ({ page }) => {
    await page.goto(gw.base);
    await page.getByLabel("Admin token").fill(ADMIN);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.locator(".side-foot")).toContainText("Auth on");

    await page.reload();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    await page.goto(gw.base + "/#/tokens");
    await expect(page.getByRole("heading", { name: "Access tokens" })).toBeVisible();
    await expect(page.getByText("Auth is off.")).toHaveCount(0);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByLabel("Admin token")).toBeVisible();
  });
});

test.describe("import from your apps", () => {
  let gw, errors;
  test.beforeAll(async () => {
    gw = await startGateway({
      home: (home) => {
        mkdirSync(join(home, ".cursor"), { recursive: true });
        writeFileSync(
          join(home, ".cursor", "mcp.json"),
          JSON.stringify({ mcpServers: { notes: { command: process.execPath, args: [demoServer], env: { API_KEY: "sk-ui-test-secret" } } } }),
        );
      },
    });
  });
  test.afterAll(async () => {
    await gw?.stop();
  });
  test.beforeEach(async ({ page }) => {
    errors = watchForErrors(page);
  });
  test.afterEach(() => {
    expect(errors, "the page logged errors").toEqual([]);
  });

  test("a server found in Cursor's config can be imported and comes online", async ({ page }) => {
    await page.goto(gw.base + "/#/servers");
    await page.getByRole("button", { name: "Import from your apps" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Import from your apps" })).toBeVisible();
    await expect(dialog.locator(".group-head")).toHaveText(["Cursor"]);
    await expect(dialog.locator(".checklist label").filter({ hasText: "notes" })).toContainText("stdio");
    await expect(dialog).not.toContainText("sk-ui-test-secret");

    await dialog.getByRole("button", { name: "Import 1 server" }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto(gw.base + "/#/servers");
    const card = page.locator(".server-card").filter({ hasText: "notes" });
    await expect(card).toContainText("Online");
    await expect(page.locator("main")).not.toContainText("sk-ui-test-secret");
    expect((await gw.api("GET", "/servers")).map((s) => [s.name, s.status, s.env])).toEqual([["notes", "online", { API_KEY: "••••••" }]]);
  });

  test("an imported server is marked as already added", async ({ page }) => {
    await page.goto(gw.base + "/#/servers");
    await page.getByRole("button", { name: "Import from your apps" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".checklist label").filter({ hasText: "notes" })).toContainText("added as notes");
    await expect(dialog.getByRole("button", { name: /^Import 0 servers$/ })).toBeDisabled();
  });
});
