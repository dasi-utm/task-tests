import { test, expect, uniqueEmail, registerUser, loginViaUI } from './fixtures';

test.describe('Authentication', () => {
  test.describe('Register', () => {
    test('should register a new user and redirect to dashboard', async ({ page }) => {
      const email = uniqueEmail();

      await page.goto('/register');
      await page.getByRole('textbox', { name: 'First Name' }).fill('John');
      await page.getByRole('textbox', { name: 'Last Name' }).fill('Doe');
      await page.getByRole('textbox', { name: 'Email' }).fill(email);
      await page.getByRole('textbox', { name: 'Password' }).fill('StrongPass1!');
      await page.getByRole('button', { name: 'Sign Up' }).click();

      await expect(page).toHaveURL('/dashboard');
      await expect(page.getByRole('heading', { name: 'Task Dashboard' })).toBeVisible();
    });

    test('should show error for duplicate email', async ({ page }) => {
      const email = uniqueEmail();
      await registerUser(email, 'TestPass123!');

      await page.goto('/register');
      await page.getByRole('textbox', { name: 'First Name' }).fill('Jane');
      await page.getByRole('textbox', { name: 'Last Name' }).fill('Doe');
      await page.getByRole('textbox', { name: 'Email' }).fill(email);
      await page.getByRole('textbox', { name: 'Password' }).fill('TestPass123!');
      await page.getByRole('button', { name: 'Sign Up' }).click();

      await expect(page.locator('.auth-error')).toContainText('already registered');
    });
  });

  test.describe('Login', () => {
    test('should login with valid credentials', async ({ page }) => {
      const email = uniqueEmail();
      await registerUser(email, 'TestPass123!');

      await loginViaUI(page, email, 'TestPass123!');
      await expect(page.getByRole('heading', { name: 'Task Dashboard' })).toBeVisible();
    });

    test('should reject invalid credentials and stay on login', async ({ page }) => {
      await page.goto('/login');
      await page.getByRole('textbox', { name: 'Email' }).fill('nonexistent@test.com');
      await page.getByRole('textbox', { name: 'Password' }).fill('WrongPass1!');
      await page.getByRole('button', { name: 'Sign In' }).click();

      // Should stay on the login page (not redirect to dashboard)
      await page.waitForTimeout(1000);
      await expect(page).toHaveURL('/login');
    });

    test('should not leak error state between login and register pages', async ({ page }) => {
      const email = uniqueEmail();
      await registerUser(email, 'TestPass123!');

      // Trigger "already registered" error on register page
      await page.goto('/register');
      await page.getByRole('textbox', { name: 'First Name' }).fill('Test');
      await page.getByRole('textbox', { name: 'Last Name' }).fill('User');
      await page.getByRole('textbox', { name: 'Email' }).fill(email);
      await page.getByRole('textbox', { name: 'Password' }).fill('TestPass123!');
      await page.getByRole('button', { name: 'Sign Up' }).click();
      await expect(page.locator('.auth-error')).toBeVisible();

      // Navigate to login — error should be cleared
      await page.getByRole('link', { name: 'Sign In' }).click();
      await expect(page).toHaveURL('/login');
      await expect(page.locator('.auth-error')).toBeHidden();
    });
  });

  test.describe('Logout', () => {
    test('should logout and redirect to login', async ({ page }) => {
      const email = uniqueEmail();
      await registerUser(email, 'TestPass123!');
      await loginViaUI(page, email, 'TestPass123!');

      await page.getByRole('button', { name: 'Sign Out' }).click();
      await expect(page).toHaveURL('/login');
    });

    test('should require login after logout', async ({ page }) => {
      const email = uniqueEmail();
      await registerUser(email, 'TestPass123!');
      await loginViaUI(page, email, 'TestPass123!');

      await page.getByRole('button', { name: 'Sign Out' }).click();
      await page.goto('/dashboard');
      await expect(page).toHaveURL('/login');
    });
  });

  test.describe('Protected routes', () => {
    test('should redirect unauthenticated user to login', async ({ page }) => {
      await page.goto('/dashboard');
      await expect(page).toHaveURL('/login');
    });
  });
});
