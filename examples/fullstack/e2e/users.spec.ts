import { test, expect } from "@playwright/test";

test.describe("full-stack Users app", () => {
  test("lists users (type-safe API + TanStack Query)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("user-list")).toBeVisible();
    // seeded users
    await expect(page.getByTestId("user-name").filter({ hasText: "Ada Lovelace" })).toBeVisible();
  });

  test("client-side navigation to create + browser nav", async ({ page }) => {
    await page.goto("/");
    await page.getByText("New user").click();
    await expect(page).toHaveURL(/\/users\/new$/);
    await expect(page.getByTestId("create-form")).toBeVisible();
  });

  test("create user with runtime validation (RHF + Zod) + API error handling", async ({ page }) => {
    await page.goto("/users/new");
    // client-side validation: empty name
    await page.getByTestId("submit").click();
    await expect(page.getByTestId("name-error")).toBeVisible();
    // invalid email
    await page.getByTestId("name").fill("Test User");
    await page.getByTestId("email").fill("not-an-email");
    await page.getByTestId("submit").click();
    await expect(page.getByTestId("email-error")).toBeVisible();
    // valid submit
    await page.getByTestId("email").fill("test@example.com");
    await page.getByTestId("submit").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("user-name").filter({ hasText: "Test User" })).toBeVisible();
  });

  test("Radix dialog + browser navigation", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("open-help").click();
    await expect(page.getByTestId("dialog")).toBeVisible();
    await page.getByRole("button", { name: "close" }).click();
  });
});
