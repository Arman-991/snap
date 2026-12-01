import * as XLSX from 'xlsx';
import type { Category, OrderRecord, Product } from '../types/grocery';
import { isProductInStock, matchesProductSectionFlag } from './adminLogic';
import { normalizeDigits } from './supermarketLogic';

export const EXCEL_IMPORT_HEADERS = [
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
] as const;

export const EXCEL_BACKUP_PRODUCT_HEADERS = [
  ...EXCEL_IMPORT_HEADERS,
  'savingsIQD',
  'discountPct',
] as const;

export interface ExcelImportRowResult {
  rowNumber: number;
  rawId: string;
  rawNameKu: string;
  rawNameEn: string;
  status: 'new' | 'update' | 'skipped';
  reason?: string;
  product: Product | null;
  hadBlankImageUrl: boolean;
  existingImageUrl: string;
}

export interface ExcelImportPreview {
  fileName: string;
  sheetName: string;
  rows: ExcelImportRowResult[];
  newCount: number;
  updateCount: number;
  skippedCount: number;
}

export interface QuickAddSavingsSummary {
  savingsIqd: number;
  discountPct: number;
  isOverOrEqualMarket: boolean;
}

export interface WeeklyBackupDueStatus {
  isDue: boolean;
  neverBackedUp: boolean;
  daysSince: number | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SAFE_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

/**
 * Prevents Excel/CSV formula injection in user-entered fields (e.g. customer names).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Computes customer savings preview for Quick Add and Excel backup sheets.
 */
export function computeQuickAddSavings(
  ourPrice: number,
  marketPrice: number
): QuickAddSavingsSummary {
  const cleanOur = Number.isFinite(ourPrice) ? Math.max(0, Math.round(ourPrice)) : 0;
  const cleanMarket = Number.isFinite(marketPrice)
    ? Math.max(0, Math.round(marketPrice))
    : 0;

  if (cleanMarket <= 0) {
    return {
      savingsIqd: 0,
      discountPct: 0,
      isOverOrEqualMarket: false,
    };
  }

  const diff = cleanMarket - cleanOur;
  if (diff <= 0) {
    return {
      savingsIqd: 0,
      discountPct: 0,
      isOverOrEqualMarket: cleanOur > 0,
    };
  }

  const discountPct = Math.round((diff / cleanMarket) * 100);
  return {
    savingsIqd: diff,
    discountPct,
    isOverOrEqualMarket: false,
  };
}

/**
 * Evaluates whether the 7-day weekly Excel backup reminder should be shown.
 */
export function evaluateWeeklyBackupStatus(
  lastBackupMs: number | null | undefined,
  nowMs = Date.now()
): WeeklyBackupDueStatus {
  if (!lastBackupMs || !Number.isFinite(lastBackupMs) || lastBackupMs <= 0) {
    return { isDue: true, neverBackedUp: true, daysSince: null };
  }
  const elapsed = Math.max(0, nowMs - lastBackupMs);
  const daysSince = Math.floor(elapsed / (24 * 60 * 60 * 1000));
  return {
    isDue: elapsed >= SEVEN_DAYS_MS,
    neverBackedUp: false,
    daysSince,
  };
}

function parseExcelBoolean(raw: unknown, defaultValue: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!s) return defaultValue;
  if (s === 'true' || s === '1' || s === 'yes' || s === 'y' || s === 'بەڵێ' || s === 'نعم') {
    return true;
  }
  if (s === 'false' || s === '0' || s === 'no' || s === 'n' || s === 'نەخێر' || s === 'لا') {
    return false;
  }
  return defaultValue;
}

export function parseExcelPrice(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : NaN;
  }
  const normalized = normalizeDigits(String(raw ?? ''))
    .replace(/[,،٬\s]/g, '')
    .replace(/iqd|د\.ع|د\.ع\.|دینار/gi, '')
    .trim();
  if (!normalized) return NaN;
  const match = normalized.match(/^-?\d+(\.\d+)?$/);
  if (!match) return NaN;
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s_\-().]+/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  id: 'id',
  productid: 'id',
  sku: 'id',
  categoryid: 'categoryId',
  category: 'categoryId',
  subcategory: 'subcategory',
  subcategoryid: 'subcategory',
  nameku: 'nameKu',
  kurdishname: 'nameKu',
  namear: 'nameAr',
  arabicname: 'nameAr',
  nameen: 'nameEn',
  englishname: 'nameEn',
  size: 'size',
  unit: 'size',
  unitsize: 'size',
  ourprice: 'ourPrice',
  price: 'ourPrice',
  marketprice: 'marketPrice',
  instock: 'inStock',
  showindeals: 'showInDeals',
  deals: 'showInDeals',
  showinpopular: 'showInPopular',
  popular: 'showInPopular',
  isnew: 'isNew',
  new: 'isNew',
  isactive: 'isActive',
  active: 'isActive',
  imageurl: 'imageUrl',
  image: 'imageUrl',
  photo: 'imageUrl',
  marketpricenote: 'marketPriceNote',
  note: 'marketPriceNote',
};

function sanitizeGeneratedId(
  seedName: string,
  rowNumber: number,
  usedIds: Set<string>
): string {
  const slug = seedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  let candidate = slug ? `p-${slug}-${rowNumber}` : `p-item-${rowNumber}`;
  let suffix = 1;
  while (usedIds.has(candidate)) {
    candidate = `${slug ? `p-${slug}` : 'p-item'}-${rowNumber}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate.slice(0, 80);
}

function sanitizeCategorySlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Parses an `.xlsx`, `.xls`, or `.csv` workbook buffer/string into a validated
 * import preview compatible with the 100-item Erbil supermarket workbook.
 */
export function parseExcelOrCsvProducts(
  input: ArrayBuffer | Uint8Array | string,
  fileName: string,
  categories: Category[],
  existingProducts: Product[]
): ExcelImportPreview {
  const workbook =
    typeof input === 'string'
      ? XLSX.read(input, { type: 'string', raw: false })
      : XLSX.read(input, { type: 'array', raw: false });

  const sheetNames = workbook.SheetNames ?? [];
  if (sheetNames.length === 0) {
    return {
      fileName,
      sheetName: '',
      rows: [],
      newCount: 0,
      updateCount: 0,
      skippedCount: 0,
    };
  }

  // Prefer "Products_Import" sheet (case-insensitive) if present, otherwise first sheet
  const preferredSheetName =
    sheetNames.find((name) => name.trim().toLowerCase() === 'products_import') ??
    sheetNames[0];

  const sheet = workbook.Sheets[preferredSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawMatrix.length < 2) {
    return {
      fileName,
      sheetName: preferredSheetName,
      rows: [],
      newCount: 0,
      updateCount: 0,
      skippedCount: 0,
    };
  }

  // Locate header row (first row containing at least 2 recognized columns like id / nameKu / ourPrice)
  let headerRowIdx = 0;
  let colIndexMap = new Map<string, number>();
  for (let r = 0; r < Math.min(rawMatrix.length, 5); r++) {
    const candidate = rawMatrix[r];
    if (!Array.isArray(candidate)) continue;
    const map = new Map<string, number>();
    candidate.forEach((cell, idx) => {
      const canonical = HEADER_ALIASES[normalizeHeaderKey(String(cell ?? ''))];
      if (canonical && !map.has(canonical)) {
        map.set(canonical, idx);
      }
    });
    if (map.size >= 2) {
      headerRowIdx = r;
      colIndexMap = map;
      break;
    }
  }

  const categoryIds = new Set(categories.map((c) => c.id));
  const categoryByLower = new Map(categories.map((c) => [c.id.toLowerCase(), c.id]));
  const existingById = new Map(existingProducts.map((p) => [p.id, p]));
  const usedIds = new Set(existingProducts.map((p) => p.id));
  const defaultCategoryId = categories[0]?.id ?? 'produce';

  const rows: ExcelImportRowResult[] = [];
  let newCount = 0;
  let updateCount = 0;
  let skippedCount = 0;

  const getCell = (arr: unknown[], key: string): unknown => {
    const idx = colIndexMap.get(key);
    if (idx === undefined) return '';
    return arr[idx] ?? '';
  };

  for (let i = headerRowIdx + 1; i < rawMatrix.length; i++) {
    const rowArr = Array.isArray(rawMatrix[i]) ? rawMatrix[i] : [];
    const excelRowNumber = i + 1;

    // Skip completely empty rows silently? Actually record or skip cleanly:
    const allCellsEmpty = rowArr.every((v) => String(v ?? '').trim() === '');
    if (allCellsEmpty) {
      continue;
    }

    const rawId = String(getCell(rowArr, 'id') ?? '').trim();
    const rawCategory = String(getCell(rowArr, 'categoryId') ?? '').trim();
    const rawSubcategory = String(getCell(rowArr, 'subcategory') ?? '').trim();
    const rawNameKu = String(getCell(rowArr, 'nameKu') ?? '').trim();
    const rawNameAr = String(getCell(rowArr, 'nameAr') ?? '').trim();
    const rawNameEn = String(getCell(rowArr, 'nameEn') ?? '').trim();
    const rawSize = String(getCell(rowArr, 'size') ?? '').trim();
    const rawOurPrice = getCell(rowArr, 'ourPrice');
    const rawMarketPrice = getCell(rowArr, 'marketPrice');
    const rawImageUrl = String(getCell(rowArr, 'imageUrl') ?? '').trim();
    const rawNote = String(getCell(rowArr, 'marketPriceNote') ?? '').trim();

    // Auto-skip summary / totals rows
    const upperId = rawId.toUpperCase();
    const upperKu = rawNameKu.toUpperCase();
    const upperEn = rawNameEn.toUpperCase();
    if (
      upperId.includes('TOTAL') ||
      upperId.includes('SUMMARY') ||
      upperId.startsWith('کۆی') ||
      upperId.startsWith('المجموع') ||
      upperKu.startsWith('TOTAL') ||
      upperEn.startsWith('TOTAL')
    ) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Summary / TOTAL row auto-skipped',
        product: null,
        hadBlankImageUrl: !rawImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    // Must have at least Kurdish or English name
    if (!rawNameKu && !rawNameEn) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Missing product name (nameKu and nameEn are both blank)',
        product: null,
        hadBlankImageUrl: !rawImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    const ourPrice = parseExcelPrice(rawOurPrice);
    if (!Number.isFinite(ourPrice) || ourPrice <= 0) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: `Invalid ourPrice (${String(rawOurPrice ?? '').trim() || 'empty'})`,
        product: null,
        hadBlankImageUrl: !rawImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    const parsedMarketPrice = parseExcelPrice(rawMarketPrice);
    const marketPrice =
      Number.isFinite(parsedMarketPrice) && parsedMarketPrice >= 0
        ? parsedMarketPrice
        : 0;

    // Resolve ID (validate provided ID or generate safe Firestore ID if empty)
    let resolvedId = rawId;
    if (!resolvedId) {
      resolvedId = sanitizeGeneratedId(
        rawNameEn || rawNameKu,
        excelRowNumber,
        usedIds
      );
    } else if (!SAFE_FIRESTORE_ID_RE.test(resolvedId)) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Invalid product ID (only letters, numbers, _ and - allowed)',
        product: null,
        hadBlankImageUrl: !rawImageUrl,
        existingImageUrl: '',
      });
      continue;
    } else {
      usedIds.add(resolvedId);
    }

    // Resolve categoryId
    let resolvedCategoryId = rawCategory;
    if (!resolvedCategoryId) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId: resolvedId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Missing categoryId',
        product: null,
        hadBlankImageUrl: !rawImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    if (categoryIds.size > 0 && !categoryIds.has(resolvedCategoryId)) {
      const lowerMatch = categoryByLower.get(resolvedCategoryId.toLowerCase());
      if (lowerMatch) {
        resolvedCategoryId = lowerMatch;
      } else {
        skippedCount += 1;
        rows.push({
          rowNumber: excelRowNumber,
          rawId: resolvedId,
          rawNameKu,
          rawNameEn,
          status: 'skipped',
          reason: `Unknown categoryId "${rawCategory}"`,
          product: null,
          hadBlankImageUrl: !rawImageUrl,
          existingImageUrl: '',
        });
        continue;
      }
    }

    const nameKu = (rawNameKu || rawNameEn || rawNameAr).slice(0, 120);
    const nameEn = (rawNameEn || rawNameKu || rawNameAr).slice(0, 120);
    const nameAr = (rawNameAr || nameKu || nameEn).slice(0, 120);
    const size = (rawSize || '1 pc').slice(0, 40);
    const subcategoryId = sanitizeCategorySlug(rawSubcategory) || 'general';

    const inStock = parseExcelBoolean(getCell(rowArr, 'inStock'), true);
    const showInDeals = parseExcelBoolean(getCell(rowArr, 'showInDeals'), false);
    const showInPopular = parseExcelBoolean(getCell(rowArr, 'showInPopular'), false);
    const isNew = parseExcelBoolean(getCell(rowArr, 'isNew'), false);
    const isActive = parseExcelBoolean(getCell(rowArr, 'isActive'), true);

    const existing = existingById.get(resolvedId) ?? null;
    const status: 'new' | 'update' = existing ? 'update' : 'new';
    if (status === 'new') newCount += 1;
    else updateCount += 1;

    const section = showInDeals
      ? 'deals'
      : isNew
        ? 'new'
        : showInPopular
          ? 'popular'
          : 'recommended';

    const product: Product = {
      id: resolvedId,
      categoryId: resolvedCategoryId || defaultCategoryId,
      subcategoryId,
      nameKu,
      nameAr,
      nameEn,
      size,
      ourPrice,
      marketPrice,
      marketPriceNote: rawNote.slice(0, 200),
      marketPriceUpdatedAt: new Date().toISOString().slice(0, 10),
      imageUrl: rawImageUrl.slice(0, 90000),
      section,
      inStock,
      showInDeals,
      showInPopular,
      isNew,
      isActive,
    };

    rows.push({
      rowNumber: excelRowNumber,
      rawId: resolvedId,
      rawNameKu: nameKu,
      rawNameEn: nameEn,
      status,
      product,
      hadBlankImageUrl: rawImageUrl.length === 0,
      existingImageUrl: existing?.imageUrl ?? '',
    });
  }

  return {
    fileName,
    sheetName: preferredSheetName,
    rows,
    newCount,
    updateCount,
    skippedCount,
  };
}

/**
 * Prepares the final list of products to commit to Firestore, honoring the
 * "Keep existing product photos when imageUrl is blank in Excel" option.
 */
export function buildExcelCommitPayload(
  preview: ExcelImportPreview,
  keepExistingPhotos: boolean
): Array<{ product: Product; isNew: boolean }> {
  const result: Array<{ product: Product; isNew: boolean }> = [];
  for (const row of preview.rows) {
    if (row.status === 'skipped' || !row.product) continue;
    const shouldKeepPhoto =
      keepExistingPhotos &&
      row.status === 'update' &&
      row.hadBlankImageUrl &&
      Boolean(row.existingImageUrl);

    result.push({
      product: shouldKeepPhoto
        ? { ...row.product, imageUrl: row.existingImageUrl }
        : row.product,
      isNew: row.status === 'new',
    });
  }
  return result;
}

function buildCategoriesReferenceRows(categories: Category[]): Array<Record<string, unknown>> {
  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => ({
      categoryId: cat.id,
      nameKu: cat.nameKu,
      nameAr: cat.nameAr,
      nameEn: cat.nameEn,
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
      subcategories: cat.subcategories.map((s) => s.id).join(', '),
    }));
}

/**
 * Builds a clean downloadable `.xlsx` template workbook with `Products_Import`
 * and `Categories_Reference` sheets.
 */
export function buildProductsExcelTemplateWorkbook(categories: Category[]): Uint8Array {
  const firstCatId = categories[0]?.id ?? 'produce';
  const secondCatId = categories[1]?.id ?? firstCatId;

  const sampleRows = [
    {
      id: 'p-tomato-erbil-1kg',
      categoryId: firstCatId,
      subcategory: 'vegetables',
      nameKu: 'تەماتەی هەولێری تازە',
      nameAr: 'طماطم أربيل طازجة',
      nameEn: 'Fresh Erbil Tomatoes',
      size: '1 kg',
      ourPrice: 1250,
      marketPrice: 1750,
      inStock: true,
      showInDeals: true,
      showInPopular: true,
      isNew: false,
      isActive: true,
      imageUrl: '',
      marketPriceNote: 'Erbil Central Market',
    },
    {
      id: 'p-milk-fresh-1l',
      categoryId: secondCatId,
      subcategory: 'milk',
      nameKu: 'شیری تازە ١ لیتر',
      nameAr: 'حليب طازج 1 لتر',
      nameEn: 'Fresh Whole Milk',
      size: '1 L',
      ourPrice: 1750,
      marketPrice: 2250,
      inStock: true,
      showInDeals: false,
      showInPopular: true,
      isNew: true,
      isActive: true,
      imageUrl: '',
      marketPriceNote: 'Supermarket avg',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsProducts = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...EXCEL_IMPORT_HEADERS],
  });
  wsProducts['!cols'] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 9 },
    { wch: 12 },
    { wch: 13 },
    { wch: 8 },
    { wch: 9 },
    { wch: 28 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products_Import');

  const catRows = buildCategoriesReferenceRows(categories);
  const wsCats = XLSX.utils.json_to_sheet(catRows);
  wsCats['!cols'] = [
    { wch: 18 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCats, 'Categories_Reference');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

export interface WeeklyBackupWorkbookResult {
  filename: string;
  bytes: Uint8Array;
  productsCount: number;
  weeklyOrdersCount: number;
  categoriesCount: number;
}

/**
 * Generates the owner's 3-sheet weekly Excel backup workbook:
 * 1) `Products_Import` (exact re-importable headers + savingsIQD & discountPct)
 * 2) `Weekly_Orders_Summary` (last 7 days of orders, formula-injection sanitized)
 * 3) `Categories_Reference` (all current categories & IDs)
 */
export function buildWeeklyBackupWorkbook(
  products: Product[],
  orders: OrderRecord[],
  categories: Category[],
  nowMs = Date.now()
): WeeklyBackupWorkbookResult {
  const dateStr = new Date(nowMs).toISOString().slice(0, 10);
  const filename = `SnapMarket_Backup_${dateStr}.xlsx`;
  const cutoffMs = nowMs - SEVEN_DAYS_MS;

  const productRows = [...products]
    .sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.id.localeCompare(b.id))
    .map((p) => {
      const savings = computeQuickAddSavings(p.ourPrice, p.marketPrice);
      return {
        id: p.id,
        categoryId: p.categoryId,
        subcategory: p.subcategoryId || 'general',
        nameKu: sanitizeSpreadsheetCell(p.nameKu),
        nameAr: sanitizeSpreadsheetCell(p.nameAr),
        nameEn: sanitizeSpreadsheetCell(p.nameEn),
        size: sanitizeSpreadsheetCell(p.size),
        ourPrice: p.ourPrice,
        marketPrice: p.marketPrice,
        inStock: isProductInStock(p),
        showInDeals: matchesProductSectionFlag(p, 'deals'),
        showInPopular: matchesProductSectionFlag(p, 'popular'),
        isNew: matchesProductSectionFlag(p, 'new'),
        isActive: p.isActive,
        imageUrl: p.imageUrl ?? '',
        marketPriceNote: sanitizeSpreadsheetCell(p.marketPriceNote ?? ''),
        savingsIQD: savings.savingsIqd,
        discountPct: savings.discountPct,
      };
    });

  const weeklyOrders = orders
    .filter((o) => o.createdAtMs >= cutoffMs && o.createdAtMs <= nowMs + 60_000)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const orderRows = weeklyOrders.map((o) => ({
    'Order Number': sanitizeSpreadsheetCell(o.orderNumber),
    Date: new Date(o.createdAtMs).toISOString().replace('T', ' ').slice(0, 16),
    'Customer Name': sanitizeSpreadsheetCell(o.customerName),
    Phone: sanitizeSpreadsheetCell(o.phoneDisplay || o.phoneNormalized),
    Status: o.status,
    Subtotal: o.subtotal,
    'Delivery Fee': o.deliveryFee,
    'Grand Total': o.grandTotal,
    'Customer Savings': o.totalSavings,
  }));

  const categoryRows = buildCategoriesReferenceRows(categories);

  const wb = XLSX.utils.book_new();

  const wsProducts = XLSX.utils.json_to_sheet(productRows, {
    header: [...EXCEL_BACKUP_PRODUCT_HEADERS],
  });
  wsProducts['!cols'] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 9 },
    { wch: 12 },
    { wch: 13 },
    { wch: 8 },
    { wch: 9 },
    { wch: 26 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products_Import');

  const orderHeaders = [
    'Order Number',
    'Date',
    'Customer Name',
    'Phone',
    'Status',
    'Subtotal',
    'Delivery Fee',
    'Grand Total',
    'Customer Savings',
  ];
  const wsOrders = XLSX.utils.json_to_sheet(orderRows, { header: orderHeaders });
  wsOrders['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsOrders, 'Weekly_Orders_Summary');

  const wsCats = XLSX.utils.json_to_sheet(categoryRows);
  wsCats['!cols'] = [
    { wch: 18 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCats, 'Categories_Reference');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return {
    filename,
    bytes: new Uint8Array(out),
    productsCount: productRows.length,
    weeklyOrdersCount: orderRows.length,
    categoriesCount: categoryRows.length,
  };
}

/**
 * Triggers a browser file download for a binary `.xlsx` workbook.
 */
export function downloadExcelBytes(filename: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
