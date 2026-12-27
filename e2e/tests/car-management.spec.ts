import { test, expect, LS_KEYS } from '../fixtures/test-fixtures';
import { seedCars, seedSelectedCar, createTestCar, TEST_CARS, clearAllStorage } from '../fixtures/localStorage';

test.describe('Car Management', () => {
  test('shows "Add Car" button and message when no cars exist', async ({ appPage, page }) => {
    await clearAllStorage(page);
    await page.goto('/');
    await appPage.waitForAppReady();

    await expect(appPage.addCarButton).toBeVisible();
    await expect(appPage.noCarMessage).toBeVisible();
  });

  test('can add a new car from settings dialog and it becomes selected', async ({ appPage, settingsPanePage, page }) => {
    await clearAllStorage(page);
    await page.goto('/');
    await appPage.waitForAppReady();
    await appPage.openSettings();
    await settingsPanePage.switchToCarsTab();

    await settingsPanePage.addCar('Tesla Model 3', 60, 11);

    // Verify car appears in list
    const carNames = await settingsPanePage.getCarCardNames();
    expect(carNames).toContain('Tesla Model 3');

    await settingsPanePage.close();

    // Verify car is now shown in the selector
    const selectorText = await appPage.getSelectedCarText();
    expect(selectorText).toContain('Tesla Model 3');
    expect(selectorText).toContain('60');
  });

  test('can edit an existing car name and battery size', async ({ appPage, settingsPanePage, page }) => {
    const testCar = createTestCar('car-1', TEST_CARS.TESLA_MODEL_3);
    await clearAllStorage(page);
    await seedCars(page, [testCar]);
    await seedSelectedCar(page, 'car-1');
    await page.goto('/');
    await appPage.waitForAppReady();

    await appPage.openSettings();
    await settingsPanePage.switchToCarsTab();

    await settingsPanePage.editCar('Tesla Model 3', {
      name: 'Tesla Model 3 LR',
      batterySize: 75,
    });

    // Verify updated name appears
    const carNames = await settingsPanePage.getCarCardNames();
    expect(carNames).toContain('Tesla Model 3 LR');
    expect(carNames).not.toContain('Tesla Model 3');
  });

  test('saves a separate default target for each car', async ({ appPage, inputFormPage, settingsPanePage, page }) => {
    const cars = [
      createTestCar('car-1', TEST_CARS.TESLA_MODEL_3),
      createTestCar('car-2', TEST_CARS.VW_ID4),
    ];
    await page.addInitScript(({ key, cars }) => {
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify({ cars, selectedId: 'car-1' }));
      }
    }, { key: LS_KEYS.CARS, cars });
    await page.goto('/');
    await expect(inputFormPage.endPercentInput).toHaveValue('80');

    await appPage.openSettings();
    await page.getByTestId('car-card-tesla-model-3').getByTestId('edit-car-button').click();
    const defaultTarget = page.getByTestId('car-default-target-input');
    const save = page.getByTestId('save-car-button');
    await expect(defaultTarget).toHaveValue('80');
    await defaultTarget.fill('101');
    await expect(save).toBeDisabled();
    await defaultTarget.fill('90');
    await save.click();
    await settingsPanePage.close();
    await expect(inputFormPage.endPercentInput).toHaveValue('90');

    await page.reload();
    await expect(inputFormPage.endPercentInput).toHaveValue('90');
    await appPage.selectCar('VW ID.4');
    await expect(inputFormPage.endPercentInput).toHaveValue('80');
    await appPage.selectCar('Tesla Model 3');
    await expect(inputFormPage.endPercentInput).toHaveValue('90');
  });

  test('mobile settings fill the screen without losing planner edits', async ({ appPage, inputFormPage, settingsPanePage, page, isMobile }) => {
    test.skip(!isMobile, 'Mobile layout only');
    await page.goto('/');
    await inputFormPage.setEndPercent(90);
    await appPage.openSettings();

    await expect(appPage.title).toBeHidden();
    await expect(inputFormPage.endPercentInput).toBeHidden();
    const bounds = await settingsPanePage.pane.boundingBox();
    expect(bounds).toMatchObject({ x: 0, y: 0, width: page.viewportSize()!.width });
    expect(bounds!.height).toBeGreaterThanOrEqual(page.viewportSize()!.height);

    await settingsPanePage.close();
    await expect(inputFormPage.endPercentInput).toBeVisible();
    await expect(inputFormPage.endPercentInput).toHaveValue('90');
  });

  test('mobile settings show tab labels when they fit', async ({ appPage, settingsPanePage, page, isMobile }) => {
    test.skip(!isMobile, 'Mobile layout only');
    await page.setViewportSize({ width: 384, height: 720 });
    await page.goto('/');
    await appPage.openSettings();

    for (const label of ['Cars', 'Electricity', 'Sync', 'App']) {
      await expect(page.getByRole('tab', { name: label, exact: true })).toContainText(label);
    }

    await page.setViewportSize({ width: 320, height: 720 });
    await expect(settingsPanePage.carsTab).toContainText('Cars');
    await expect(settingsPanePage.electricityTab).toHaveText('');
    await page.getByRole('tab', { name: 'Electricity', exact: true }).click();
    await expect(settingsPanePage.electricityTab).toContainText('Electricity');
    await expect(settingsPanePage.carsTab).toHaveText('');

    await page.setViewportSize({ width: 384, height: 720 });
    await expect(settingsPanePage.carsTab).toContainText('Cars');
  });

  test('can delete a car with confirmation dialog', async ({ appPage, settingsPanePage, page }) => {
    const testCar = createTestCar('car-1', TEST_CARS.TESLA_MODEL_3);
    await clearAllStorage(page);
    await seedCars(page, [testCar]);
    await page.goto('/');
    await appPage.waitForAppReady();

    await appPage.openSettings();
    await settingsPanePage.switchToCarsTab();

    await settingsPanePage.deleteCar('Tesla Model 3');

    // Car should be removed
    const carNames = await settingsPanePage.getCarCardNames();
    expect(carNames).not.toContain('Tesla Model 3');

    await settingsPanePage.close();

    // Should show "No car saved" again
    await expect(appPage.addCarButton).toBeVisible();
    await expect(appPage.noCarMessage).toBeVisible();
  });

  test('selecting a different car updates the form values', async ({ appPage, inputFormPage, page }) => {
    const cars = [
      createTestCar('car-1', TEST_CARS.TESLA_MODEL_3), // 60 kWh, 11 kW
      createTestCar('car-2', TEST_CARS.VW_ID4), // 77 kWh, 11 kW
    ];
    await clearAllStorage(page);
    await seedCars(page, cars);
    await seedSelectedCar(page, 'car-1');
    await page.goto('/');
    await appPage.waitForAppReady();

    // Initially Tesla values (60 kWh)
    let batterySize = await inputFormPage.getBatterySize();
    expect(batterySize).toBe(60);

    // Select VW ID.4
    await appPage.selectCar('VW ID.4');

    // Battery size should update to 77 kWh
    // Need to expand vehicle settings again since InputForm remounts when car changes
    batterySize = await inputFormPage.getBatterySize();
    expect(batterySize).toBe(77);
  });
});
