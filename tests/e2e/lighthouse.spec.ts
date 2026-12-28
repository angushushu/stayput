import { expect, test } from '@playwright/test';

test('the whole story can be played without the AI', async ({ page }) => {
  page.on('console', (message) => { if (message.type() === 'error') throw new Error(message.text()); });
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }));
  await page.goto('/lighthouse/');
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await press('Go to the boathouse');
  await expect(page.locator('.story')).toContainText('locked');
  await press('Go to the tower stairs');
  await page.getByLabel('Say something').fill('do you like soup?');
  await page.keyboard.press('Enter');
  await press('Who are you?');
  await press('Who is Nora?');
  await press('How do I get into the boathouse?');
  for (const step of ['Go to the cottage', 'Take the matches', 'Open the frame', 'Go to the landing', 'Go to the boathouse', 'Search the shelves', 'Go to the landing', 'Go to the reef', 'Force the captain\'s chest', 'Go to the landing', 'Go to the tower stairs']) await press(step);
  await page.screenshot({ path: 'test-results/lighthouse.png' });
  for (const step of ['Give the keeper the letter', 'Climb to the lamp', 'Fill the lamp with oil', 'Light the lamp']) await press(step);
  await expect(page.locator('.story .end')).toContainText('Nora would have liked you');
  await expect(page.locator('#actions button')).toHaveCount(0);
  await press('Start again');
  await expect(page.locator('#bag')).toHaveText('You carry nothing');
});
