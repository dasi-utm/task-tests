import { test as base, expect, type Page } from '@playwright/test';

const API_URL = process.env.API_URL || 'http://localhost:3001/api/v1';

/** Generate a unique email for test isolation */
export function uniqueEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
}

/** Generate a unique task name for test isolation */
export function uniqueTask(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Register a user via API and return credentials */
export async function registerUser(
  email: string,
  password: string,
  firstName = 'Test',
  lastName = 'User'
): Promise<void> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, firstName, lastName }),
  });
  if (!res.ok && res.status !== 400) {
    throw new Error(`Register failed: ${res.status} ${await res.text()}`);
  }
}

/** Login via API and return the JWT token */
export async function getToken(email: string, password: string): Promise<string> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed: ${res.status}`);
  const data = await res.json();
  return data.token;
}

/** Login through the UI */
export async function loginViaUI(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL('/dashboard');
}

/** Helper to create a task via the UI and return its unique name */
export async function createTaskViaUI(
  page: Page,
  prefix: string,
  options?: { priority?: string; description?: string }
): Promise<string> {
  const name = uniqueTask(prefix);
  await page.getByRole('button', { name: '+ New Task' }).click();
  await page.getByRole('textbox', { name: 'Task title' }).fill(name);
  if (options?.description) {
    await page.getByRole('textbox', { name: 'Description' }).fill(options.description);
  }
  if (options?.priority) {
    await page.locator('form').getByRole('combobox').selectOption(options.priority);
  }
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('.task-card', { hasText: name }).first()).toBeVisible();
  return name;
}

/** Extended test fixture that provides a pre-authenticated page */
export const test = base.extend<{ authenticatedPage: Page }>({
  authenticatedPage: async ({ page }, use) => {
    const email = uniqueEmail();
    const password = 'TestPass123!';
    await registerUser(email, password);
    await loginViaUI(page, email, password);
    await use(page);
  },
});

export { expect };
