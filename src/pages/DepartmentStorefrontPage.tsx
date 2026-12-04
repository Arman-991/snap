import { useMemo, useState } from 'react';
import { ArrowRight, LayoutGrid, Search, ShoppingBag, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  DepartmentConfigItem,
  Language,
  Product,
} from '../types/grocery';
import {
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
} from '../utils/departmentsLogic';
import { matchesProductSearch } from '../utils/supermarketLogic';

interface DepartmentStorefrontPageProps {
  department: DepartmentConfigItem;
  categories: Category[];
  products: Product[];
  language: Language;
  t: TranslationDictionary;
  getQuantity: (productId: string) => number;
  isFavorite: (productId: string) => boolean;
  onToggleFavorite: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  onOpenGrocery: () => void;
  onOpenHub: () => void;
}

export function DepartmentStorefrontPage({
  department,
  categories,
  products,
  language,
  t,
  getQuantity,
  isFavorite,
  onToggleFavorite,
  onIncrement,
  onDecrement,
  onOpenDetail,
  onOpenGrocery,
  onOpenHub,
}: DepartmentStorefrontPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [imgFailed, setImgFailed] = useState(false);

  const label = getDepartmentLabel(department, language);
  const avatarSrc =
    !imgFailed && department.imageUrl
      ? department.imageUrl
      : getDepartmentFallbackSvgDataUri(department.id);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (
        selectedCategoryId !== 'all' &&
        product.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (searchQuery.trim() && !matchesProductSearch(product, searchQuery)) {
        return false;
      }
      return true;
    });
  }, [products, searchQuery, selectedCategoryId]);

  return (
    <main
      data-testid={`department-page-${department.id}`}
      className="animate-dept-page-enter w-full space-y-4 px-3 pt-4 pb-6"
    >
      {/* Department Hero Header */}
      <section className="flex items-center gap-3.5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-white via-[#F7FBF8] to-[#ECFDF5] p-4 shadow-xs">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-emerald-100 bg-white p-1.5 shadow-sm">
          <img
            src={avatarSrc}
            alt={label}
            onError={() => setImgFailed(true)}
            className="h-full w-full rounded-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate font-display text-lg font-extrabold text-[#141A15]">
              {label}
            </h1>
            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              {department.isActive
                ? t.hub.openBadge
                : t.hub.departmentClosedBadge}
            </span>
          </div>
          {products.length > 0 && (
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {products.length} {t.storefront.itemsCount}
            </p>
          )}
        </div>
      </section>

      {products.length > 0 ? (
        <>
          {/* Live Search Bar */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.hub.departmentSearchPlaceholder}
              className="min-h-[44px] w-full rounded-2xl border border-gray-200 bg-white pe-10 ps-10 text-sm text-[#141A15] shadow-2xs focus:border-emerald-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label={t.storefront.clearSearch}
                onClick={() => setSearchQuery('')}
                className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Department Category Filter Pills */}
          {categories.length > 0 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                  selectedCategoryId === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'border border-gray-200 bg-white text-slate-700'
                }`}
              >
                {t.storefront.allSubcategories}
              </button>
              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'border border-gray-200 bg-white text-slate-700'
                    }`}
                  >
                    {getNameByLang(cat, language)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Department Product Grid */}
          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categories={categories}
                  quantity={getQuantity(product.id)}
                  language={language}
                  t={t}
                  isFavorite={isFavorite(product.id)}
                  onToggleFavorite={onToggleFavorite}
                  onIncrement={onIncrement}
                  onDecrement={onDecrement}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center">
              <p className="font-display text-sm font-bold text-[#141A15]">
                {t.storefront.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {t.storefront.emptyBody}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryId('all');
                }}
                className="mt-3 inline-flex min-h-[40px] items-center justify-center rounded-full bg-emerald-600 px-4 text-xs font-bold text-white active:scale-95"
              >
                {t.storefront.resetFilters}
              </button>
            </div>
          )}
        </>
      ) : (
        /* Clean Open & Ready Department Card for Departments Awaiting Catalog */
        <section className="flex flex-col items-center rounded-3xl border border-gray-100 bg-white px-5 py-8 text-center shadow-xs">
          <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-emerald-100 bg-[#F4F8F6] p-2.5 shadow-sm">
            <img
              src={avatarSrc}
              alt={label}
              onError={() => setImgFailed(true)}
              className="h-full w-full rounded-full object-cover"
            />
          </div>

          <h2 className="mt-4 font-display text-base font-extrabold text-[#141A15]">
            {t.hub.departmentReadyTitle}
          </h2>
          <p className="mt-2 max-w-[300px] text-xs leading-relaxed text-slate-600">
            {t.hub.departmentReadyBody}
          </p>

          <div className="mt-6 flex w-full flex-col gap-2.5">
            <button
              type="button"
              data-testid="dept-jump-grocery-btn"
              onClick={onOpenGrocery}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-extrabold text-white shadow-md transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98]"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.hub.browseSupermarketCta}</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              data-testid="dept-back-hub-btn"
              onClick={onOpenHub}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-gray-200 bg-[#F8FAFC] px-5 text-xs font-bold text-slate-700 transition-transform duration-150 hover:bg-gray-100 active:scale-[0.98]"
            >
              <LayoutGrid className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{t.hub.backToAllDepartments}</span>
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
