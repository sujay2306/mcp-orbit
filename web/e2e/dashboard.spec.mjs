// Clicks through the dashboard in a real browser against a real gateway: add a server, run a tool,
// make a group and a token, and check each page shows what the gateway holds.
import { test, expect } from "@playwright/test";
import { startGateway, watchForErrors, demoServer } from "./gateway.mjs";

test.describe.configure({ mode: "serial" });

let gw, errors;
test.beforeAll(async () => {
  gw = await startGateway();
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

test("a new gateway opens on the overview with the setup steps", async ({ page }) => {
  await page.goto(gw.base);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.locator(".side-foot")).toContainText("Gateway running");
  await expect(page.locator(".side-foot")).toContainText("Auth off");
  await expect(page.locator(".brand small")).toHaveText(/^v\d+\.\d+\.\d+/);
  await expect(page.getByText("1 of 4 done")).toBeVisible();
  await expect(page.getByText("Add your first MCP server")).toBeVisible();
});

test("every page in the side bar opens", async ({ page }) => {
  await page.goto(gw.base);
  for (const [link, heading] of [
    ["Servers", "Servers"],
    ["Tools", "Tools"],
    ["Groups", "Groups"],
    ["Tokens", "Access tokens"],
    ["Activity", "Activity"],
    ["Connect", "Connect a client"],
    ["Overview", "Overview"],
  ]) {
    await page.locator("nav.side").getByRole("link", { name: link }).click();
    await expect(page.locator("main").getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("a local server can be added from the Servers page", async ({ page }) => {
  await page.goto(gw.base + "/#/servers");
  await expect(page.getByText("No servers yet")).toBeVisible();
  await page.getByRole("button", { name: "Add server" }).first().click();
  await page.getByRole("button", { name: "Local (stdio)" }).click();
  await page.getByLabel("Name").fill("demo");
  await page.getByLabel("Command").fill(process.execPath);
  await page.getByLabel("Arguments").fill(demoServer);
  await page.getByRole("button", { name: "Add & connect" }).click();
  await expect(page.getByRole("heading", { name: "Add server" })).toHaveCount(0);

  // Adding the first server sends you back to the setup steps, so open Servers again.
  await page.goto(gw.base + "/#/servers");
  const card = page.locator(".server-card").filter({ hasText: "orbit-demo" });
  await expect(card).toContainText("Online");
  await expect(card).toContainText("8tools");
  // The side bar count comes from a poll every 5 seconds.
  await expect(page.locator("nav.side").getByRole("link", { name: "Servers" })).toContainText("1", { timeout: 15_000 });
  expect((await gw.api("GET", "/servers")).map((s) => s.name)).toEqual(["demo"]);
});

test("a bad server name is stopped by the form", async ({ page }) => {
  await page.goto(gw.base + "/#/servers");
  await page.getByRole("button", { name: "Add server" }).first().click();
  await page.getByLabel("Name").fill("Not Valid");
  await page.getByLabel("URL").fill("https://example.com/mcp");
  expect(await page.getByLabel("Name").evaluate((el) => el.validity.patternMismatch), "the browser checks the name pattern").toBe(true);
  await page.getByRole("button", { name: "Add & connect" }).click();
  await expect(page.getByRole("heading", { name: "Add server" })).toBeVisible();
  await page.getByLabel("Name").fill("valid-name-2");
  expect(await page.getByLabel("Name").evaluate((el) => el.validity.valid)).toBe(true);
  expect((await gw.api("GET", "/servers")).length).toBe(1);
});

test("the Tools page lists, searches and switches tools off and on", async ({ page }) => {
  await page.goto(gw.base + "/#/tools");
  await expect(page.getByText("8 of 8 enabled")).toBeVisible();
  await expect(page.getByText("demo__add", { exact: true })).toBeVisible();

  await page.getByPlaceholder(/Search tools/).fill("fahrenheit to celsius");
  await expect(page.locator(".tool-desc").first()).toContainText("Convert a temperature");
  await page.getByPlaceholder(/Search tools/).fill("");

  const row = page.locator(".tool-row").filter({ has: page.locator(".tool-name", { hasText: /^demo__add$/ }) });
  await row.locator("button.switch").click();
  await expect(page.getByText("7 of 8 enabled")).toBeVisible();
  expect((await gw.api("GET", "/tools")).find((t) => t.name === "demo__add").enabled).toBe(false);
  await row.locator("button.switch").click();
  await expect(page.getByText("8 of 8 enabled")).toBeVisible();
});

test("a tool can be run from its playground and shows up in Activity", async ({ page }) => {
  await page.goto(gw.base + "/#/tools");
  await page.getByText("demo__add", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Playground" })).toBeVisible();
  await page.locator(".drawer textarea").fill('{"a": 2, "b": 40}');
  await page.getByRole("button", { name: "Run tool" }).click();
  await expect(page.locator(".drawer .pill.green")).toContainText("ok");
  await expect(page.locator(".drawer pre.code").first()).toContainText("42");

  await page.goto(gw.base + "/#/activity");
  await expect(page.locator("main")).toContainText("demo__add");
  await expect(page.getByText("Quiet in orbit")).toHaveCount(0);
});

test("a group can be created and gets its own endpoint", async ({ page }) => {
  await page.goto(gw.base + "/#/groups");
  await expect(page.getByText("No groups yet")).toBeVisible();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Name").fill("support");
  await page.locator(".modal button.pill", { hasText: /^demo$/ }).click();
  await page.getByRole("button", { name: "Create group" }).click();
  const card = page.locator(".server-card").filter({ hasText: "support" });
  await expect(card).toContainText("/groups/support/mcp");
  await expect(page.getByText("No groups yet")).toHaveCount(0);
  const groups = await gw.api("GET", "/groups");
  expect(groups.map((g) => [g.name, g.toolCount])).toEqual([["support", 8]]);
});

test("a token can be created for a group and is shown once", async ({ page }) => {
  await page.goto(gw.base + "/#/tokens");
  await expect(page.getByText("Auth is off.")).toBeVisible();
  await page.getByLabel("Client name").fill("john");
  await page.getByLabel("Limit to group").selectOption("support");
  await page.getByLabel("Expires").selectOption("1h");
  await page.getByRole("button", { name: "Create token" }).click();
  await expect(page.getByText("Copy this token now.")).toBeVisible();
  await expect(page.locator(".card.ok")).toContainText(/orb_[A-Za-z0-9_-]{20,}/);

  const rowText = page.locator("table.table tbody tr").filter({ hasText: "john" });
  await expect(rowText).toContainText("support");
  await expect(rowText).toContainText("in 1h");
  const tokens = await gw.api("GET", "/tokens");
  expect(tokens.map((t) => [t.name, t.group, t.expired])).toEqual([["john", "support", false]]);

  await page.reload();
  await expect(page.locator("table.table tbody tr").filter({ hasText: "john" })).toBeVisible();
  await expect(page.getByText("Copy this token now.")).toHaveCount(0);
});

test("the Connect page gives the right endpoint for each mode", async ({ page }) => {
  await page.goto(gw.base + "/#/connect");
  await expect(page.locator("main")).toContainText(`${gw.base}/mcp/discover`);
  await page.getByText("Full", { exact: true }).click();
  await expect(page.locator("main")).not.toContainText(`${gw.base}/mcp/discover`);
  await expect(page.locator("main")).toContainText(`${gw.base}/mcp`);
});

test("dark mode is remembered after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(gw.base);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: /Dark mode/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: /Light mode/ })).toBeVisible();
});

test("first visit follows a dark system theme, and the light override persists", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(gw.base);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: /Light mode/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: /Dark mode/ })).toBeVisible();
});

test("a server can be removed", async ({ page }) => {
  await page.goto(gw.base + "/#/servers");
  page.on("dialog", (d) => d.accept());
  await page.locator("main button.danger").click();
  await expect(page.getByText("No servers yet")).toBeVisible();
  expect(await gw.api("GET", "/servers")).toEqual([]);
});
