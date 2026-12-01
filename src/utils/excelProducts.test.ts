import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { Category, OrderRecord, Product } from '../types/grocery';
import {
  buildExcelCommitPayload,
  buildProductsExcelTemplateWorkbook,
  buildWeeklyBackupWorkbook,
  computeQuickAddSavings,
  evaluateWeeklyBackupStatus,
  parseExcelOrCsvProducts,
  parseExcelPrice,
  sanitizeSpreadsheetCell,
} from './excelProducts';
import { createSecretTapTracker } from './secretAdminUnlock';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'produce',
    nameKu: 'میوە و سەوزە',
    nameAr: 'خضار وفواكه',
    nameEn: 'Fruits & Vegetables',
    icon: '🍅',
    subcategories: [{ id: 'vegetables', nameKu: 'سەوزە', nameAr: 'خضار', nameEn: 'Vegetables' }],
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'dairy',
    nameKu: 'شیرەمەنی و هێلکە',
    nameAr: 'ألبان وبيض',
    nameEn: 'Dairy & Eggs',
    icon: '🥛',
    subcategories: [{ id: 'milk', nameKu: 'شیر', nameAr: 'حليب', nameEn: 'Milk' }],
    sortOrder: 2,
    isActive: true,
  },
];

const EXISTING_PRODUCTS: Product[] = [
  {
    id: 'p-tomato-1kg',
    categoryId: 'produce',
    subcategoryId: 'vegetables',
    nameKu: 'تەماتە',
    nameAr: 'طماطم',
    nameEn: 'Tomatoes',
    size: '1 kg',
    ourPrice: 1250,
    marketPrice: 1750,
    imageUrl: 'data:image/webp;base64,EXISTING_PHOTO_DATA',
    section: 'deals',
    inStock: true,
    showInDeals: true,
    showInPopular: true,
    isNew: false,
    isActive: true,
  },
];

test('secret 5-tap unlock triggers on 5 rapid taps within 3s and resets', () => {
  const tracker = createSecretTapTracker(5, 3000);
  assert.equal(tracker.recordTap(1000), false);
  assert.equal(tracker.recordTap(1400), false);
  assert.equal(tracker.recordTap(1900), false);
  assert.equal(tracker.recordTap(2300), false);
  assert.equal(tracker.recordTap(2900), true);
  // Immediately resets after triggering
  assert.equal(tracker.recordTap(3000), false);
});

test('secret 5-tap unlock ignores taps outside the 3s sliding window', () => {
  const tracker = createSecretTapTracker(5, 3000);
  assert.equal(tracker.recordTap(0), false);
  assert.equal(tracker.recordTap(1000), false);
  assert.equal(tracker.recordTap(2000), false);
  assert.equal(tracker.recordTap(3500), false); // tap at 0 expired -> 3 taps in window
  assert.equal(tracker.recordTap(4500), false); // tap at 1000 expired -> 3 taps
  assert.equal(tracker.recordTap(4600), false); // 4 taps
  assert.equal(tracker.recordTap(4700), true); // 5 taps within 3000ms
});

test('parseExcelPrice handles commas, spaces, Kurdish/Arabic numerals, and currency suffixes', () => {
  assert.equal(parseExcelPrice(1500), 1500);
  assert.equal(parseExcelPrice('1,750'), 1750);
  assert.equal(parseExcelPrice('٢٬٥٠٠ د.ع'), 2500);
  assert.equal(parseExcelPrice('3 250 IQD'), 3250);
  assert.equal(Number.isNaN(parseExcelPrice('')), true);
  assert.equal(Number.isNaN(parseExcelPrice('abc')), true);
});

test('Excel parser auto-selects Products_Import sheet, preserves Sorani/Arabic UTF-8, skips TOTAL & invalid rows', () => {
  const wb = XLSX.utils.book_new();

  // First decoy sheet (Summary) — parser must prefer "Products_Import"
  const wsSummary = XLSX.utils.aoa_to_sheet([['Summary'], ['Total Products', 100]]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Products_Import sheet with Kurdish Sorani letters (ۆ، ێ، ڕ، ڵ), Arabic, formula columns, TOTAL row, blank row, empty ID
  const wsImport = XLSX.utils.aoa_to_sheet([
    [
      'id',
      'categoryId',
      'subcategory',
      'nameKu',
      'nameAr',
      'nameEn',
      'size',
      'ourPrice',
      'marketPrice',
      'inStock',
      'showInDeals',
      'showInPopular',
      'isNew',
      'isActive',
      'imageUrl',
      'marketPriceNote',
      'savingsIQD',
      'discountPct',
    ],
    // Existing product with blank imageUrl (should preserve existing photo when keepExistingPhotos=true)
    [
      'p-tomato-1kg',
      'produce',
      'vegetables',
      'تەماتەی هەولێرێ ڕۆژانە و ڵ',
      'طماطم أربيل طازجة',
      'Fresh Erbil Tomatoes',
      '1 kg',
      '1,000',
      '1,750',
      'TRUE',
      '1',
      'yes',
      'FALSE',
      'TRUE',
      '',
      'Majidi Mall',
      750,
      43,
    ],
    // New product with blank ID -> auto-generated safe Firestore ID
    [
      '',
      'dairy',
      'milk',
      'شیری تازەی ڕۆژانە',
      'حليب طازج يومي',
      'Daily Fresh Milk',
      '1 L',
      1750,
      2250,
      true,
      false,
      true,
      true,
      true,
      'https://example.com/milk.jpg',
      '',
      500,
      22,
    ],
    // Blank row
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    // TOTAL summary row -> must be skipped cleanly
    [
      'TOTAL',
      '',
      '',
      'کۆی گشتی',
      '',
      'TOTAL ITEMS',
      '',
      2750,
      4000,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      1250,
      '',
    ],
    // Invalid row (ourPrice = 0) -> skipped with reason
    [
      'p-bad-price',
      'produce',
      'vegetables',
      'پیاز',
      'بصل',
      'Onion',
      '1 kg',
      0,
      1000,
      true,
      false,
      false,
      false,
      true,
      '',
      '',
      0,
      0,
    ],
  ]);
  XLSX.utils.book_append_sheet(wb, wsImport, 'Products_Import');

  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  const preview = parseExcelOrCsvProducts(
    bytes,
    'erbil-100.xlsx',
    SAMPLE_CATEGORIES,
    EXISTING_PRODUCTS
  );

  assert.equal(preview.sheetName, 'Products_Import');
  assert.equal(preview.updateCount, 1);
  assert.equal(preview.newCount, 1);
  assert.equal(preview.skippedCount, 2); // TOTAL row + bad price row (blank row omitted cleanly)

  const updateRow = preview.rows.find((r) => r.status === 'update');
  assert.ok(updateRow?.product);
  assert.equal(updateRow.product.nameKu, 'تەماتەی هەولێرێ ڕۆژانە و ڵ');
  assert.equal(updateRow.product.nameAr, 'طماطم أربيل طازجة');
  assert.equal(updateRow.product.ourPrice, 1000);
  assert.equal(updateRow.product.showInDeals, true);
  assert.equal(updateRow.product.showInPopular, true);
  assert.equal(updateRow.hadBlankImageUrl, true);

  const newRow = preview.rows.find((r) => r.status === 'new');
  assert.ok(newRow?.product);
  assert.match(newRow.product.id, /^[a-zA-Z0-9_-]{1,80}$/);
  assert.equal(newRow.product.isNew, true);

  // Verify keepExistingPhotos = true preserves existing photo, false clears it
  const keepPayload = buildExcelCommitPayload(preview, true);
  const keptTomato = keepPayload.find((p) => p.product.id === 'p-tomato-1kg');
  assert.equal(keptTomato?.product.imageUrl, 'data:image/webp;base64,EXISTING_PHOTO_DATA');

  const overwritePayload = buildExcelCommitPayload(preview, false);
  const overwrittenTomato = overwritePayload.find((p) => p.product.id === 'p-tomato-1kg');
  assert.equal(overwrittenTomato?.product.imageUrl, '');
});

test('template workbook builds valid re-importable Products_Import & Categories_Reference sheets', () => {
  const bytes = buildProductsExcelTemplateWorkbook(SAMPLE_CATEGORIES);
  const preview = parseExcelOrCsvProducts(
    bytes,
    'template.xlsx',
    SAMPLE_CATEGORIES,
    []
  );
  assert.equal(preview.sheetName, 'Products_Import');
  assert.equal(preview.newCount, 2);
  assert.equal(preview.skippedCount, 0);
});

test('weekly backup workbook creates 3 sheets, filters orders to 7 days, and sanitizes formulas', () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const recentOrder: OrderRecord = {
    id: 'ord-1',
    orderNumber: 'SM-1001',
    userId: 'u1',
    customerName: '=CMD|calc',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire World, Erbil',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: [],
    subtotal: 20000,
    totalSavings: 3500,
    deliveryFee: 2000,
    grandTotal: 22000,
    status: 'Delivered',
    createdAtMs: now - 2 * 24 * 60 * 60 * 1000,
    updatedAtMs: now - 2 * 24 * 60 * 60 * 1000,
  };
  const oldOrder: OrderRecord = {
    ...recentOrder,
    id: 'ord-old',
    orderNumber: 'SM-0900',
    createdAtMs: now - 12 * 24 * 60 * 60 * 1000,
    updatedAtMs: now - 12 * 24 * 60 * 60 * 1000,
  };

  const backup = buildWeeklyBackupWorkbook(
    EXISTING_PRODUCTS,
    [recentOrder, oldOrder],
    SAMPLE_CATEGORIES,
    now
  );

  assert.equal(backup.filename, 'SnapMarket_Backup_2026-12-01.xlsx');
  assert.equal(backup.weeklyOrdersCount, 1);

  const wb = XLSX.read(backup.bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, [
    'Products_Import',
    'Weekly_Orders_Summary',
    'Categories_Reference',
  ]);

  const orderRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets['Weekly_Orders_Summary']
  );
  assert.equal(orderRows.length, 1);
  assert.equal(orderRows[0]['Customer Name'], "'=CMD|calc");
  assert.equal(orderRows[0]['Grand Total'], 22000);

  // Confirm backup's Products_Import sheet is 100% re-importable
  const reimport = parseExcelOrCsvProducts(
    backup.bytes,
    backup.filename,
    SAMPLE_CATEGORIES,
    EXISTING_PRODUCTS
  );
  assert.equal(reimport.updateCount, 1);
  assert.equal(reimport.skippedCount, 0);
});

test('weekly backup reminder status and quick add savings helpers behave accurately', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  assert.equal(evaluateWeeklyBackupStatus(null, now).isDue, true);
  assert.equal(evaluateWeeklyBackupStatus(null, now).neverBackedUp, true);

  const threeDaysAgo = now - 3 * 24 * 60 * 60 * 1000;
  const fresh = evaluateWeeklyBackupStatus(threeDaysAgo, now);
  assert.equal(fresh.isDue, false);
  assert.equal(fresh.daysSince, 3);

  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
  const overdue = evaluateWeeklyBackupStatus(eightDaysAgo, now);
  assert.equal(overdue.isDue, true);
  assert.equal(overdue.daysSince, 8);

  const goodSavings = computeQuickAddSavings(1500, 2000);
  assert.equal(goodSavings.savingsIqd, 500);
  assert.equal(goodSavings.discountPct, 25);
  assert.equal(goodSavings.isOverOrEqualMarket, false);

  const badPrice = computeQuickAddSavings(2000, 2000);
  assert.equal(badPrice.savingsIqd, 0);
  assert.equal(badPrice.isOverOrEqualMarket, true);

  assert.equal(sanitizeSpreadsheetCell('+1234'), "'+1234");
  assert.equal(sanitizeSpreadsheetCell('Normal Name'), 'Normal Name');
});
