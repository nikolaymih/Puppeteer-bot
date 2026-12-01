import {Page} from 'puppeteer';
import path from 'path';
import {IEntry} from '@src/models/Entry';
import {initiateScreenShot} from '@src/puppeteer/index';
import {domClick, waitForVisibility, POLL_MS} from '@src/puppeteer/dom';
import keySender from 'node-key-sender';
import {keyboard, Key} from '@nut-tree-fork/nut-js';
import {windowManager} from 'node-window-manager';

// Отвореният модал. Без 'body > div:nth-child(7)': броят на децата на body зависи от профила на Chrome (напр. разширения).
const MODAL = 'div.modal.fade.show > div > div';

async function sendKeysSequentially() {
  await keySender.sendKey('enter');
  await new Promise((resolve) => setTimeout(resolve, 150));

  const keys = ['9', '9', '9', '9'];
  await keySender.sendCombination(keys);
  await new Promise((resolve) => setTimeout(resolve, 50));

  await keySender.sendKey('enter');
  await new Promise((resolve) => setTimeout(resolve, 150));
}

function getFirstBissWindowsFocused(expectedTitle: string) {
  const allWindows = windowManager.getWindows();

  for (const win of allWindows) {
    const title = win.getTitle();
    if (title.includes(expectedTitle)) {
      win.bringToTop(); // Focuses it
      break;
    }
  }
}

export async function waitForWindowTitleMatch(
  expectedTitle: string,
  step: number,
  timeoutMs = 45000,
  pollIntervalMs = 100,
): Promise<boolean> {
  // eslint-disable-next-line node/no-unsupported-features/es-syntax
  const start = Date.now();
  let result = false;

  while (Date.now() - start < timeoutMs && !result) {
    if (step === 1) {
      getFirstBissWindowsFocused(expectedTitle);
    }

    const win = windowManager.getActiveWindow();

    if (win.getTitle().includes(expectedTitle) && step === 1) {
      result = true;
    }
  
    if (win.getTitle().includes(expectedTitle) && step === 3) {

      result = true;
    } else if (win.getTitle().includes(expectedTitle) && step === 2) {
      result = true;
    }

    if (!result) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
  }

  return result;
}

async function finalKepPart() {
  // Изберете удостоверение
  const result1 = await waitForWindowTitleMatch('Моля, изберете удостоверение за електронно подписване', 1);
  if (!result1) throw new Error('Неуспешно намиране на прозорец на удостоверение за електронно подписване(1)');
  await keyboard.type(Key.Down);
  await keyboard.type(Key.Down);
  await keyboard.type(Key.Enter);

  // Следните даннни ще бъдат подписани.
  const result2 = await waitForWindowTitleMatch('Потвърдете данните за подписване', 2);
  if (!result2) throw new Error('Неуспешно намиране на прозорец за потвърдж данните за подписване(2)');
  await keyboard.type(Key.Enter);
  await new Promise((resolve) => setTimeout(resolve, 50));

  // Вкарване на пин и натискане на enter
  // if (!wasThereAPreviousEntry) {
  const result3 = await waitForWindowTitleMatch('Избрано удостоверение за подписване', 3);
  if (!result3) throw new Error('Неуспешно избиране на удостоверение за подписване(3)');
  await keyboard.type(Key.Num9);
  await keyboard.type(Key.Num9);
  await keyboard.type(Key.Num9);
  await keyboard.type(Key.Num9);

  // // Натисни Enter след записване на номер-а.
  await keyboard.type(Key.Enter);
  await new Promise((resolve) => setTimeout(resolve, 200));
  // }
}

async function waitForSearchResult(page: Page, millisecondsToWait: number) {
  // Натисни бутона Търси
  await domClick(page, `${MODAL} > div.modal-body > div.search-box.search-box--report > fieldset > div.card-footer > div > div.right-side > button`);

  const selector1 = `${MODAL} > div.modal-body > fieldset > legend`;
  const selector2 = `${MODAL} > div.modal-body > div:nth-child(3)`;

  // Add a small delay to ensure DOM updates
  await new Promise(resolve => setTimeout(resolve, 1000));

  const foundSelector = await Promise.race([
    waitForVisibility(page, selector1, true, millisecondsToWait)
      .then(() => selector1)
      .catch(() => selector2),
    waitForVisibility(page, selector2, true, millisecondsToWait)
      .then(() => selector2)
      .catch(() => selector2),
  ]);

  if (foundSelector === selector1) {
    return true;
  } else if (foundSelector === selector2) {
    return false;
  } else {
    return 'break';
  }
}

export async function kepLogin(page: Page) {
  const targetEls = await page.$$('body > div.layout-wrapper > main > div.main-wrapper.section-wrapper.section-wrapper--margins.fixed-content-width > div.page-wrapper > div > div > div:nth-child(3) > section:nth-child(1) > a > div > div > div > h3');
  for (const target of targetEls) {
    const iHtml = await page.evaluate(el => el.innerHTML, target);
    if (iHtml.trim() === 'Вход с КЕП') {
      await target.click();

      setTimeout(async () => {
        await sendKeysSequentially();
      }, 3000);

      await page.waitForNavigation({waitUntil: 'networkidle0'});

      await page.goto('https://e-uslugi.mvr.bg/services/applicationProcesses/371');

      break;
    }
  }
}

export async function handleStepOnePerson(page: Page, entry: IEntry, screenshotPath: string[]) {
  // Стъпка 1.
  // Натисни бутона упълномощител
  await page.locator('#ARTICLE-CONTENT > div > fieldset:nth-child(3) > div > div > div:nth-child(2) > input').click();

  // Попълни всички данни на упълномощеното лице

  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.names\\.first').fill(entry.firstName);
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.names\\.middle').fill(entry.middleName);
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.names\\.last').fill(entry.lastName);
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identifier\\.item').fill(entry.securityNumber);
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identityNumber').fill(entry.documentNumber);
  await page.waitForSelector('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identitityIssueDate', {timeout: 3000});
  // After filling
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identitityIssueDate').fill(entry.issuedOn);

  // Verify the value was set correctly
  const dateValue = await page.evaluate(() => {
    const input = document.querySelector('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identitityIssueDate') as HTMLInputElement;
    return input?.value;
  });

  // If not set correctly, try again
  if (dateValue !== entry.issuedOn) {
    // Try again or use alternative approach
    await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identitityIssueDate').fill(entry.issuedOn);
  }
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemPersonBasicData\\.identityDocument\\.identityIssuer').fill(entry.issuer);

  await initiateScreenShot(page, `${entry.id}/mvr-step1.jpeg`, screenshotPath);

  // Продължи към стъпка 3
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(3) > div.nav-item-title > button');
}

export async function handleStepOneCompany(page: Page, entry: IEntry, screenshotPath: string[]) {
  // Стъпка 1.
  // Натисни бутона юридическо лице
  await page.locator('#ARTICLE-CONTENT > div > fieldset:nth-child(3) > div > div > div:nth-child(3) > input').click();

  // Попълни ЕИК на фирма
  await page.locator('#applicant_recipientGroup\\.recipient\\.itemEntityBasicData\\.identifier').fill(entry.bullstat);

  // Натисни бутона извличване на данни
  await page.locator('#ARTICLE-CONTENT > div > fieldset:nth-child(4) > div > div.form-group.col-auto > button').click();

  await initiateScreenShot(page, `${entry.id}/mvr-step1.jpeg`, screenshotPath);

  await page.waitForSelector('#applicant_recipientGroup\\.recipient\\.itemEntityBasicData\\.name');

  // Изчакваме да бъдат извлечени данните.
  await page.waitForFunction(
    () => {
      const input = document.querySelector('#applicant_recipientGroup\\.recipient\\.itemEntityBasicData\\.name') as HTMLInputElement;
      return input && input.value !== '';
    },
    {timeout: 60000, polling: POLL_MS},
  );

  // Продължи към стъпка 3
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(3) > div.nav-item-title > button');
}

export async function handleStepTwo(page: Page, id: string) {
  // Премини от стъпка 3 към 4
  // Изчакване на loader-а да приключи.
  await waitForVisibility(page, '.loader-overlay.load', false);
  await page.waitForFunction(() => {
    const icon = document.querySelector('ul.nav-section li.nav-item:first-child i');
    return icon && icon.classList.contains('ui-icon-processed');
  }, {polling: POLL_MS});
  await page.waitForSelector('#ARTICLE-CONTENT > div > fieldset:nth-child(2) > div > div > p');

  await initiateScreenShot(page, `${id}/mvr-step2.jpeg`);
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(4) > div.nav-item-title > button');
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(4) > div.nav-item-title > button');
}

export async function handleStepThree(page: Page, id: string) {
  // Изчакване на loader-а да приключи.
  await waitForVisibility(page, '.loader-overlay.load', false);
  await page.waitForSelector('#ARTICLE-CONTENT > div > div.ui-form.ui-form--input > fieldset:nth-child(1) > legend > h3');
  await page.waitForSelector('input[type="checkbox"]');

  await new Promise((resolve) => setTimeout(resolve, 500));

  // Отметни всеки неотметнат чекбокс през DOM: не зависи от това дали е на екрана или покрит.
  for (const checkbox of await page.$$('input[type="checkbox"]')) {
    await checkbox.evaluate((input) => {
      if (!input.checked) {
        input.click();
      }
    });
  }

  // Wait until all checkboxes are checked
  await page.waitForFunction(() => {
    const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
    return checkboxes.length > 0 && checkboxes.every(input => (input as HTMLInputElement).checked);
  }, {polling: POLL_MS});

  await initiateScreenShot(page, `${id}/mvr-step3.jpeg`);

  // Proceed to click the next button
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(5) > div.nav-item-title > button');
}

export async function handleStepFour(page: Page, entry: IEntry) {
  // Прикачване на файл за придобиване
  // Step 1: Click on the desired option by its text or data-key

  if (entry.purchaseDoc) {
    await new Promise(resolve => setTimeout(resolve, 500));

    await page.evaluate(() => {
      const input = document.querySelector('#documentTypeID') as HTMLInputElement;
      // Центрираме полето, за да се отвори списъкът изцяло на екрана и при малка резолюция.
      input?.scrollIntoView({block: 'center'});
      input?.focus();
      input?.click();
    });

    // Step 2: Wait for the dropdown list items to appear
    await page.waitForSelector('.auto-complete-options li');
    await page.locator('ul.auto-complete-options li[data-key="1043"]').click();

    // Път към файл фактура за придобиване
    const filePathBuyout = path.resolve(`./src/files/${entry.purchaseDoc}`);
    // Натисни върху бутон за прикачване на файлове.
    const fileInput = await page.waitForSelector('input.dz-hidden-input');
    // Прикачи файла
    fileInput?.uploadFile(filePathBuyout);

    await page.waitForSelector('.ui-icon.ui-icon-download-color.mr-1');

    await initiateScreenShot(page, `${entry.id}/mvr-step41.jpeg`);
  }

  // Изчакваме малко да се обнови DOM-а.
  await new Promise(resolve => setTimeout(resolve, 500));

  // Прикачване на файл с пълномощно
  // Step 1: Click on the desired option by its text or data-key
  if (entry.powerAttorney) {
    await page.evaluate(() => {
      const input = document.querySelector('#documentTypeID') as HTMLInputElement;
      // Центрираме полето, за да се отвори списъкът изцяло на екрана и при малка резолюция.
      input?.scrollIntoView({block: 'center'});
      input?.focus();
      input?.click();
    });

    // Step 2: Wait for the dropdown list items to appear
    await page.waitForSelector('.auto-complete-options li');
    await page.locator('ul.auto-complete-options li[data-key="1002"]').click();

    // Избери път към файл с пълнонмощно
    const filePathTrustDeed = path.resolve(`./src/files/${entry.powerAttorney}`);
    const fileInput2 = await page.waitForSelector('input.dz-hidden-input');
    // Прикачи файла
    fileInput2?.uploadFile(filePathTrustDeed);

    // Изчакай да се прикачи вторият файл.
    await page.waitForFunction(() => {
      const elements = document.querySelectorAll('.ui-icon.ui-icon-download-color.mr-1');
      return elements.length >= 2;
    }, {polling: POLL_MS});

    await initiateScreenShot(page, `${entry.id}/mvr-step42.jpeg`);
  }

  // Отиди на втора стъпка
  await domClick(page, '#PAGE-NAV > nav > ul > li:nth-child(2) > div.nav-item-title > button');
}

export async function handleStepFive(page: Page, entry: IEntry): Promise<boolean> {
  // Стъпка 2.
  // Избери регион за който се отнася регистрацията
  await page.waitForSelector('#circumstances_issuingPoliceDepartment\\.policeDepartmentCode');
  // Варна
  await page.select('#circumstances_issuingPoliceDepartment\\.policeDepartmentCode', '365');
  // Шумен
  // await page.select('#circumstances_issuingPoliceDepartment\\.policeDepartmentCode', '372');

  await page.select('#circumstances_aiskatVehicleTypeCode', '8403');

  await initiateScreenShot(page, `${entry.id}/mvr-step51.jpeg`);

  // Избери отваряне на модал за селектиране на регистрационен номер
  await domClick(page, '#ARTICLE-CONTENT > div > fieldset:nth-child(4) > div.row > div > div > div.form-group.col-auto > button');

  // Попълни номера, който търсиш
  await page.waitForSelector('#fourDigitsCriteria_specificRegNumber');
  await page.locator('#fourDigitsCriteria_specificRegNumber').fill(entry.regNumber);

  let result: string | boolean = false;
  const millisecondsToWait = 15000;
  let attempt = 0;

  while (result !== 'break' && result !== true) {
    const errorSelector = 'div.modal.fade.show .alert.alert-warning';
    const errorElement = await page.$(errorSelector);
    // Тук идеята е че първият път имаме 2 позволени, 2 ни реже и после пак 2 позволени и вече на 6тия път да спираме.
    if (errorElement && attempt > 5) {
      await new Promise((resolve) => setTimeout(resolve, 18000));
    }

    // Това е случай, когато работим с втория номер и той вече е взет, не искаме да чакаме повече или да ударим лимита от 3 удара.
    if (attempt > 1 && !entry.isPrimaryNum) {
      result = 'logout';
      break;
    }

    // Тук чакаме 2 минути и половина - 500 * 200 = 125 000 милисекунди - 125 секунди
    if (attempt > 100) {
      result = 'break';
      break;
    }

    result = await waitForSearchResult(page, millisecondsToWait);
    attempt++;
  }

  if (result === 'break') {
    throw new Error(`Резултатът не успя да бъде намерен в рамките на ${millisecondsToWait / 1000} секунди`);
  }

  // Ако не успяваме да намерим резултати за някой от следващите номера или първият, който е взех за да забърза апа
  // трябв да излезем от сесията
  if (result === 'logout') {
    await domClick(page, `${MODAL} > div.modal-header > button`);
    await waitForVisibility(page, '.modal', false);
    await handleLogoutFromSession(page);
    return false;
  }

  // При намерен резултат, затвори модала
  await domClick(page, `${MODAL} > div.modal-footer > div > div.right-side > button`);
  await waitForVisibility(page, '.modal', false);

  await domClick(page, '#circumstances_agreementToReceiveERefusal');

  // Изчакване на loader-а да приключи.
  await waitForVisibility(page, '.loader-overlay.load', false);

  // Отиди към последна стъпка
  await domClick(page, '#ARTICLE-CONTENT > div > div > div.right-side > button.btn.btn-secondary');

  return true;
}

export async function handleStepSix(page: Page) {
  // Стъпка 6.
  await waitForVisibility(page, '.modal', false);
  // Изчвакаме да се покаже текста Заявител, за да избегнем race condition с долния бутон, защото него го има и в пета стъпка.
  await page.waitForSelector('#applicantdocumentPreviewSection > div.interactive-container__content > h2');
  // Натисни бутона за подписване
  await domClick(page, '#ARTICLE-CONTENT > div > div > div.right-side > button.btn.btn-primary');

  // Изчакване на loader-а да приключи.
  await waitForVisibility(page, '.loader-overlay.load', false);

  // Натисни бутона за смарт карта
  await domClick(page, '#SIGN_FORM > div.card-body > div.interactive-container > div > div.row.align-items-center > div:nth-child(1) > button');

  // Финална част от кеп
  await finalKepPart();

  // Върни фокуса на Chrome след подписването, иначе табът остава "фонов"
  // и Chrome забавя таймерите на страницата, докато чакаме потвърждението.
  await page.bringToFront();
}

export async function finalStepSeven(page: Page) {
  // Стъпкa 7
  // Изчакване на процеса да потвърди регистрацията и при нужда преминаваме към следващия номер
  await waitForVisibility(page, '.modal', false);
  await page.waitForSelector('#ARTICLE-CONTENT > div.button-bar.button-bar--form.button-bar--responsive > div.left-side > button', {timeout: 300000});
  await domClick(page, '#ARTICLE-CONTENT > div.button-bar.button-bar--form.button-bar--responsive > div.left-side > button');

  await new Promise((resolve) => setTimeout(resolve, 1000));
  // Натискане на бутона Заявки услуга, който вече води към започването на процеса за следващ номер
  await page.waitForSelector('#servicename > h1');
  await domClick(page, '#ARTICLE-CONTENT > div:nth-child(1) > div.left-side > button');

}

export async function handleLogoutFromSession(page: Page) {
  await domClick(page, '#ARTICLE-CONTENT > div > div > div.left-side > button');

  await page.waitForSelector(`${MODAL} > div.modal-header`);
  await domClick(page, '#BTN_MODAL_OK');
}