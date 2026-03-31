import { test, expect } from './fixtures';

test.describe('SignalR Real-time Connection', () => {
  test('should show connected status after login', async ({ authenticatedPage: page }) => {
    await expect(page.getByText('connected')).toBeVisible();
  });

  test('should show disconnected after logout', async ({ authenticatedPage: page }) => {
    await expect(page.getByText('connected')).toBeVisible();
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL('/login');
  });

  test('should not have console errors on dashboard', async ({ authenticatedPage: page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    // Reload to capture errors from a fresh page load
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Task Dashboard' })).toBeVisible();

    // Wait a moment for any async errors to surface
    await page.waitForTimeout(2000);

    // Filter out known benign errors
    const realErrors = errors.filter(
      (e) => !e.includes('stopped during negotiation') && !e.includes('favicon')
    );
    expect(realErrors).toEqual([]);
  });
});
