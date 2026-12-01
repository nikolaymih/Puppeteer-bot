import {Page} from 'puppeteer';

// Проверяваме по таймер, а не на requestAnimationFrame (default-а на puppeteer):
// rAF спира, когато Chrome не рисува (минимизиран или закрит прозорец).
export const POLL_MS = 50;

/**
 * Клик през DOM вместо с мишката по координати. Не зависи от резолюция, мащаб, скрол
 * или от това дали нещо припокрива елемента. Изчаква елементът да го има и да не е disabled.
 */
export async function domClick(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector<HTMLButtonElement>(sel);
    return !!el && !el.disabled;
  }, {polling: POLL_MS}, selector);
  await page.$eval(selector, (el) => (el as HTMLElement).click());
}

/**
 * Като waitForSelector с {visible: true} или {hidden: true}, но по таймер (виж POLL_MS).
 */
export function waitForVisibility(page: Page, selector: string, visible: boolean, timeout?: number) {
  return page.waitForFunction((sel, vis) => {
    const el = document.querySelector(sel);
    if (!el) {
      return !vis;
    }
    const rect = el.getBoundingClientRect();
    const isVisible = rect.width > 0 && rect.height > 0 && !['hidden', 'collapse'].includes(getComputedStyle(el).visibility);
    return isVisible === vis;
  }, {polling: POLL_MS, timeout}, selector, visible);
}
