import { test, expect, createTaskViaUI } from './fixtures';

test.describe('Task CRUD', () => {
  test('should create a new task and display it', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'crud', {
      description: 'Created by Playwright',
      priority: 'High',
    });

    const card = page.locator('.task-card', { hasText: name }).first();
    await expect(card).toBeVisible();
    await expect(card.getByText('Created by Playwright')).toBeVisible();
    await expect(card.locator('.priority-badge')).toHaveText('High');
    await expect(card.locator('.status-pill')).toHaveText('Pending');
  });

  test('should increase task count after creating a task', async ({ authenticatedPage: page }) => {
    const countEl = page.locator('.task-count');
    const before = parseInt((await countEl.textContent()) ?? '0');

    await createTaskViaUI(page, 'count');

    await expect(countEl).toContainText(`${before + 1} tasks`);
  });

  test('should delete a task', async ({ authenticatedPage: page }) => {
    const name = await createTaskViaUI(page, 'del');

    const card = page.locator('.task-card', { hasText: name }).first();
    await card.getByRole('button', { name: 'Delete' }).click();
    await expect(card).toBeHidden();
  });

  test('should cancel task creation', async ({ authenticatedPage: page }) => {
    await page.getByRole('button', { name: '+ New Task' }).click();
    await expect(page.getByRole('textbox', { name: 'Task title' })).toBeVisible();

    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Task title' })).toBeHidden();
    await expect(page.getByRole('button', { name: '+ New Task' })).toBeVisible();
  });

  test('should create tasks with different priorities', async ({ authenticatedPage: page }) => {
    const created: { name: string; priority: string }[] = [];
    for (const priority of ['Low', 'Medium', 'High', 'Critical']) {
      const name = await createTaskViaUI(page, priority.toLowerCase(), { priority });
      created.push({ name, priority });
    }

    for (const { name, priority } of created) {
      const card = page.locator('.task-card', { hasText: name }).first();
      await expect(card).toBeVisible();
      await expect(card.locator('.priority-badge')).toHaveText(priority);
    }
  });
});
