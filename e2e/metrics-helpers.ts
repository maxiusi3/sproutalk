import { expect, type Page } from '@playwright/test';

export async function enableMetrics(page: Page) {
  const panel = page.locator('#metrics-consent-panel');
  await panel.getByRole('checkbox').check();
  const question = await panel.getByTestId('metrics-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await panel.getByLabel(/请家长计算/).fill(String(a + b));
  await panel.getByRole('button', { name: '同意本次本机统计' }).click();
  await expect(panel.getByRole('status')).toContainText('已同意');
}

export async function metricsSnapshot(page: Page) {
  return page.evaluate(async () => (await import('/src/game/metrics.ts')).metrics.snapshot());
}
