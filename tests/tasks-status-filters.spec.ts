import { test, expect, createTaskViaUI } from './fixtures';

test.describe('Task Status Transitions', () => {
  test('should transition Pending → InProgress', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'status');
    const card = page.locator('.task-card', { hasText: name }).first();

    await expect(card.locator('.status-pill')).toHaveText('Pending');
    await card.getByRole('button', { name: '→ InProgress' }).click();
    await expect(card.locator('.status-pill')).toHaveText('InProgress');
  });

  test('should transition InProgress → Completed', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'complete');
    const card = page.locator('.task-card', { hasText: name }).first();

    await card.getByRole('button', { name: '→ InProgress' }).click();
    await card.getByRole('button', { name: '→ Completed' }).click();
    await expect(card.locator('.status-pill')).toHaveText('Completed');
  });

  test('should transition Pending → Cancelled', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'cancel');
    const card = page.locator('.task-card', { hasText: name }).first();

    await card.getByRole('button', { name: '→ Cancelled' }).click();
    await expect(card.locator('.status-pill')).toHaveText('Cancelled');
  });

  test('should allow InProgress → Pending (revert)', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'revert');
    const card = page.locator('.task-card', { hasText: name }).first();

    await card.getByRole('button', { name: '→ InProgress' }).click();
    await expect(card.locator('.status-pill')).toHaveText('InProgress');

    await card.getByRole('button', { name: '→ Pending' }).click();
    await expect(card.locator('.status-pill')).toHaveText('Pending');
  });
});

test.describe('Task Filters', () => {
  test('should filter tasks by status', async ({ authenticatedPage: page }) => {
    const pendingName = await createTaskViaUI(page, 'fpend');
    const inProgressName = await createTaskViaUI(page, 'finprog');

    // Move one to InProgress
    const ipCard = page.locator('.task-card', { hasText: inProgressName }).first();
    await ipCard.getByRole('button', { name: '→ InProgress' }).click();

    // Filter by Pending
    await page.getByRole('combobox').first().selectOption('Pending');
    await expect(page.locator('.task-card', { hasText: pendingName }).first()).toBeVisible();
    await expect(page.locator('.task-card', { hasText: inProgressName })).toBeHidden();

    // Filter by InProgress
    await page.getByRole('combobox').first().selectOption('InProgress');
    await expect(page.locator('.task-card', { hasText: inProgressName }).first()).toBeVisible();
    await expect(page.locator('.task-card', { hasText: pendingName })).toBeHidden();

    // Reset
    await page.getByRole('combobox').first().selectOption('All Statuses');
    await expect(page.locator('.task-card', { hasText: pendingName }).first()).toBeVisible();
    await expect(page.locator('.task-card', { hasText: inProgressName }).first()).toBeVisible();
  });

  test('should filter tasks by priority', async ({ authenticatedPage: page }) => {
    const lowName = await createTaskViaUI(page, 'flo', { priority: 'Low' });
    const critName = await createTaskViaUI(page, 'fcrit', { priority: 'Critical' });

    // Filter by Critical
    await page.getByRole('combobox').nth(1).selectOption('Critical');
    await expect(page.locator('.task-card', { hasText: critName }).first()).toBeVisible();
    await expect(page.locator('.task-card', { hasText: lowName })).toBeHidden();

    // Reset
    await page.getByRole('combobox').nth(1).selectOption('All Priorities');
    await expect(page.locator('.task-card', { hasText: lowName }).first()).toBeVisible();
    await expect(page.locator('.task-card', { hasText: critName }).first()).toBeVisible();
  });
});
