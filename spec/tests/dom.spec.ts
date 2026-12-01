import puppeteer, {Browser, Page} from 'puppeteer';
import {domClick, waitForVisibility} from '@src/puppeteer/dom';

// Страница без работещ requestAnimationFrame, с бутон извън екрана и покрит от overlay:
// точно случаите, в които клик с мишка и rAF polling забиват.
const HTML = `
  <script>window.requestAnimationFrame = () => 0;</script>
  <div style="position:fixed;inset:0;z-index:9"></div>
  <button id="btn" style="position:absolute;top:5000px" onclick="document.title='clicked'">x</button>
  <button id="late" disabled onclick="document.title='late'">x</button>
  <div id="box">x</div>`;

describe('puppeteer dom helpers', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    browser = await puppeteer.launch();
    page = await browser.newPage();
    page.setDefaultTimeout(3000);
    await page.setContent(HTML);
  });

  afterAll(() => browser.close());

  it('domClick clicks a covered, off-screen button', async () => {
    await domClick(page, '#btn');
    expect(await page.title()).toBe('clicked');
  });

  it('domClick waits until the button is enabled', async () => {
    setTimeout(() => page.$eval('#late', (el) => el.removeAttribute('disabled')), 300);
    await domClick(page, '#late');
    expect(await page.title()).toBe('late');
  });

  it('waitForVisibility follows shown, hidden and missing elements', async () => {
    await waitForVisibility(page, '#box', true);
    await waitForVisibility(page, '#missing', false);
    // Скриваме го със закъснение, за да мине проверката през polling-а, а не на първия опит.
    await page.$eval('#box', (el) => {
      setTimeout(() => (el as HTMLElement).style.display = 'none', 200);
    });
    await waitForVisibility(page, '#box', false);
    await expectAsync(waitForVisibility(page, '#box', true, 300)).toBeRejected();
  });
});
