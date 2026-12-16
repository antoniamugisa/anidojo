import { expect, test, type Page } from '@playwright/test';

// The whole product in one pass, as two seeded members:
// search → open → rate → log + review → add to a new list → diary,
// then a second member likes and comments on the review and sees the list.
const { DEMO_PASSWORD, MEMBER_PASSWORD } = process.env;
const stamp = Date.now().toString(36);
const review = `E2E review ${stamp}: the time-travel payoff is worth the slow start.`;
const listTitle = `E2E list ${stamp}`;

async function signIn(page: Page, email: string, password = DEMO_PASSWORD!) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}

test('log, rate, review, list, diary, then another member likes and comments', async ({ page }) => {
  test.skip(!DEMO_PASSWORD || !MEMBER_PASSWORD, 'DEMO_PASSWORD and MEMBER_PASSWORD not set');
  await signIn(page, 'demo@example.com');

  // Search and open.
  await page.getByLabel('Search anime').fill('Steins;Gate');
  await page.getByLabel('Search anime').press('Enter');
  await page.getByRole('link', { name: 'Steins;Gate', exact: true }).first().click();
  await expect(page).toHaveURL(/\/anime\/9253$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Steins;Gate');

  // Rate 4.5 stars from the panel (9 of 10 half-stars) with the keyboard.
  const stars = page.getByRole('slider', { name: 'Rating' }).first();
  await stars.focus();
  await stars.press('Home');
  for (let i = 0; i < 9; i++) await stars.press('ArrowRight');
  await expect(stars).toHaveAttribute('aria-valuenow', '4.5');

  // Log with a review.
  await page.getByRole('button', { name: 'Log or review' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Review').fill(review);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByText(review)).toBeVisible();

  // Add to a new list.
  await page.getByRole('button', { name: 'Add to list' }).click();
  await page.getByRole('link', { name: 'New list…' }).click();
  await page.getByLabel('Title').fill(listTitle);
  await page.getByRole('button', { name: 'Create list' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(listTitle);
  await expect(page.getByRole('link', { name: 'Steins;Gate' })).toBeVisible();
  const listUrl = page.url();

  // Diary.
  await page.goto('/u/demo?tab=diary');
  await expect(page.getByRole('link', { name: 'Steins;Gate' }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Review', exact: true }).first().click();
  await expect(page).toHaveURL(/\/review\//);
  await expect(page.getByText(review)).toBeVisible();
  const reviewUrl = page.url();
  await signOut(page);

  // Another member: like, comment, see the list.
  await signIn(page, 'sora@example.com', MEMBER_PASSWORD);
  await page.goto(reviewUrl);
  const like = page.getByRole('button', { name: /likes?$/ });
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Add a comment').fill(`Nice one ${stamp}`);
  await page.getByRole('button', { name: 'Post' }).click();
  await expect(page.getByText(`Nice one ${stamp}`)).toBeVisible();
  await page.reload();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Delete entry' })).toHaveCount(0);

  await page.goto(listUrl);
  await expect(page.getByRole('link', { name: 'Steins;Gate' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete list' })).toHaveCount(0);
  await signOut(page);

  // Clean up as the owner, through the UI.
  await signIn(page, 'demo@example.com');
  await page.goto(listUrl);
  await page.getByRole('button', { name: 'Delete list' }).click();
  await expect(page).toHaveURL(/tab=lists/);
  await page.goto(reviewUrl);
  await page.getByRole('button', { name: 'Delete entry' }).click();
  await expect(page).toHaveURL(/tab=diary/);
  await expect(page.getByText(review)).toHaveCount(0);
});

test('anonymous visitors can browse but are asked to sign in to log', async ({ page }) => {
  await page.goto('/browse?sort=top');
  await expect(page.getByRole('heading', { name: 'Browse' })).toBeVisible();
  await page.goto('/anime/5114');
  await expect(page.getByRole('link', { name: 'Sign in to log, rate or review' })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('no page scrolls sideways, and the log panel comes before the synopsis', async ({ page }) => {
    for (const path of ['/', '/browse', '/anime/5114', '/lists', '/u/ren', '/u/ren?tab=diary', '/u/ren?tab=lists', '/signin']) {
      await page.goto(path);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, path).toBeLessThanOrEqual(375);
    }
    await page.goto('/anime/5114');
    const panel = await page.getByRole('link', { name: 'Sign in to log, rate or review' }).boundingBox();
    const synopsis = await page.getByText('Law of Equivalent Exchange').first().boundingBox();
    expect(panel!.y).toBeLessThan(synopsis!.y);
  });
});
