import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ShoppingBasket,
} from 'lucide-react';
import { formatIqd, formatOrderTimestamp } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  CustomerNotificationItem,
  DepartmentConfigItem,
  DepartmentId,
  Language,
} from '../types/grocery';
import {
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
} from '../utils/departmentsLogic';
import {
  createSecretTapTracker,
  navigateAppRoute,
} from '../utils/secretAdminUnlock';
import { formatDeliveredThankYouTemplate } from '../utils/supermarketLogic';

interface RadialDepartmentHubProps {
  t: TranslationDictionary;
  language: Language;
  departments: DepartmentConfigItem[];
  cartCount: number;
  notifications: CustomerNotificationItem[];
  onChangeLanguage: (lang: Language) => void;
  onOpenCart: () => void;
  onSelectNotification: (item: CustomerNotificationItem) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectDepartment: (departmentId: DepartmentId) => void;
}

const LANGUAGE_PILLS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
  { code: 'en', label: 'EN' },
];

export function RadialDepartmentHub({
  t,
  language,
  departments,
  cartCount,
  notifications,
  onChangeLanguage,
  onOpenCart,
  onSelectNotification,
  onMarkAllNotificationsRead,
  onSelectDepartment,
}: RadialDepartmentHubProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId | null>(null);
  const [exiting, setExiting] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const bellContainerRef = useRef<HTMLDivElement | null>(null);
  const centerTapTrackerRef = useRef(createSecretTapTracker(5, 3000));
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!bellOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        bellContainerRef.current &&
        !bellContainerRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBellOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const triggerDepartmentLaunch = (deptId: DepartmentId) => {
    if (exiting) return;
    setSelectedDeptId(deptId);
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onSelectDepartment(deptId);
    }, 240);
  };

  const handleCenterLogoTap = () => {
    if (centerTapTrackerRef.current.recordTap()) {
      navigateAppRoute('/admin');
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#EEF2F0]">
      <div
        data-testid="radial-department-hub"
        className={`hub-stage-shell relative mx-auto flex min-h-[100dvh] max-w-[480px] flex-col justify-between overflow-hidden bg-gradient-to-b from-[#F4F8F6] via-white to-[#ECFDF5] px-4 py-4 shadow-[0_0_40px_rgba(0,0,0,0.08)] ${
          exiting ? 'hub-stage-exit' : ''
        }`}
      >
        {/* Soft ambient emerald glow behind stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/10 blur-3xl"
        />

        {/* TOP BAR: Compact Language Switcher Pill + Notification Bell & Circular Emerald Cart Button */}
        <header className="relative z-30 flex items-center justify-between gap-2 pt-0.5">
          <div
            role="group"
            aria-label={t.profile.languageSection}
            data-testid="hub-lang-switcher"
            className="inline-flex items-center rounded-full border border-emerald-900/10 bg-white/90 p-1 shadow-xs backdrop-blur-sm"
          >
            {LANGUAGE_PILLS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  data-testid={`hub-lang-${opt.code}`}
                  aria-pressed={active}
                  onClick={() => onChangeLanguage(opt.code)}
                  className={`min-h-[34px] rounded-full px-2.5 text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {/* Notification Bell with red unread dot */}
            <div ref={bellContainerRef} className="relative">
              <button
                type="button"
                data-testid="hub-notification-bell"
                aria-label={t.retention.notificationsBellAria}
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((prev) => !prev)}
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-gray-100 bg-white text-slate-700 shadow-xs transition-transform duration-150 hover:bg-gray-50 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    data-testid="hub-notification-unread-dot"
                    className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white"
                    aria-hidden="true"
                  />
                )}
              </button>

              {bellOpen && (
                <div
                  data-testid="hub-notification-popover"
                  className="fixed left-1/2 top-16 z-50 w-[calc(100vw-24px)] max-w-[448px] -translate-x-1/2 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
                    <h3 className="font-display text-sm font-bold text-[#141A15]">
                      {t.retention.notificationsTitle}
                    </h3>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="min-h-[34px] rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 active:scale-95"
                      >
                        {t.retention.markAllRead}
                      </button>
                    )}
                  </div>

                  <div className="max-h-[60vh] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-gray-500">
                        {t.retention.notificationsEmpty}
                      </p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {notifications.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setBellOpen(false);
                                onSelectNotification(item);
                              }}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-gray-50 ${
                                item.read ? 'bg-white' : 'bg-emerald-50/50'
                              }`}
                            >
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate font-display text-xs font-bold text-[#141A15]">
                                    {formatDeliveredThankYouTemplate(
                                      t.retention.thankYouTitle,
                                      {
                                        name: item.customerName,
                                        orderNumber: item.orderNumber,
                                        orderSavings: item.orderSavings,
                                        lifetimeSavings: item.lifetimeSavings,
                                      }
                                    )}
                                  </p>
                                  {!item.read && (
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full bg-red-600"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-gray-600 tabular-nums">
                                  <bdi dir="ltr">#{item.orderNumber}</bdi>
                                  {item.orderSavings > 0 && (
                                    <>
                                      {' · '}
                                      <span className="font-semibold text-emerald-700">
                                        {t.retention.savedThisOrderLabel}:{' '}
                                        {formatIqd(item.orderSavings, language)}
                                      </span>
                                    </>
                                  )}
                                </p>
                                <p className="mt-1 text-[10px] text-gray-400">
                                  {formatOrderTimestamp(item.createdAtMs, language)}
                                </p>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Circular Emerald-Green Cart Button with live badge when cart > 0 */}
            <button
              type="button"
              data-testid="hub-cart-btn"
              aria-label={`${t.nav.cart} (${cartCount})`}
              onClick={onOpenCart}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_6px_18px_rgba(16,185,129,0.34)] transition-transform duration-150 hover:bg-emerald-700 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <ShoppingBasket className="h-[19px] w-[19px]" aria-hidden="true" />
              {cartCount > 0 && (
                <span
                  data-testid="hub-cart-count"
                  className="absolute -end-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-extrabold text-slate-950 ring-2 ring-white tabular-nums"
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* CENTERED RADIAL ORBIT STAGE */}
        <main className="relative z-10 my-auto flex flex-1 items-center justify-center py-9">
          <div
            dir="ltr"
            data-testid="radial-orbit-stage"
            className="radial-orbit-stage relative mx-auto my-auto flex h-[344px] w-[344px] items-center justify-center sm:h-[368px] sm:w-[368px]"
          >
            {/* Subtle concentric soft emerald-green orbit rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-[184px] w-[184px] rounded-full border border-emerald-500/12 sm:h-[202px] sm:w-[202px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-[260px] w-[260px] rounded-full border border-emerald-500/12 sm:h-[284px] sm:w-[284px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-[332px] w-[332px] rounded-full border border-emerald-500/10 sm:h-[358px] sm:w-[358px]"
            />

            {/* CENTER LOGO: Glowing Emerald Circle (Secret 5-Tap Admin Unlock preserved) */}
            <button
              type="button"
              data-testid="hub-center-logo"
              aria-label="snap market"
              onClick={handleCenterLogoTap}
              className="animate-hub-logo-spring relative z-10 flex h-[116px] w-[116px] flex-col items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-700 text-white shadow-[0_14px_36px_rgba(22,163,74,0.38)] ring-8 ring-emerald-500/10 transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
            >
              <ShoppingBasket
                className="h-8 w-8 stroke-[2.2] drop-shadow-xs"
                aria-hidden="true"
              />
              <span
                dir="ltr"
                className="mt-1.5 font-display text-[13px] font-extrabold leading-none tracking-tight"
              >
                snap market
              </span>
            </button>

            {/* 6 SYMMETRICAL CIRCULAR DEPARTMENTS */}
            {departments.map((dept) => {
              const isGrocery = dept.id === 'grocery';
              const isSelected = selectedDeptId === dept.id;
              const label = getDepartmentLabel(dept, language);
              const imgSrc =
                !failedImages[dept.id] && dept.imageUrl
                  ? dept.imageUrl
                  : getDepartmentFallbackSvgDataUri(dept.id);

              return (
                <div
                  key={dept.id}
                  className={`orbit-node orbit-node-${dept.orbitIndex} z-20 ${
                    isSelected ? 'orbit-node-selected' : ''
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`hub-dept-${dept.id}`}
                    onClick={() => triggerDepartmentLaunch(dept.id)}
                    className="group relative flex flex-col items-center focus-visible:outline-none"
                  >
                    {/* Floating green "Open" pill directly above top Grocery circle */}
                    {isGrocery && (
                      <span
                        dir="auto"
                        data-testid="hub-grocery-open-badge"
                        className="absolute -top-6 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm ring-2 ring-white"
                      >
                        {t.hub.openBadge}
                      </span>
                    )}

                    {/* Subtle breathing halo behind Grocery circle */}
                    <div className="relative flex items-center justify-center">
                      {isGrocery && (
                        <span
                          aria-hidden="true"
                          className="animate-grocery-halo pointer-events-none absolute -inset-1.5 rounded-full bg-emerald-400/25 blur-xs"
                        />
                      )}

                      <span
                        className={`relative flex h-[76px] w-[76px] items-center justify-center overflow-hidden rounded-full bg-white p-1.5 transition-transform duration-150 group-active:scale-90 sm:h-[82px] sm:w-[82px] ${
                          isGrocery
                            ? 'ring-2 ring-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.3)]'
                            : 'border border-gray-100 shadow-[0_8px_22px_rgba(15,23,42,0.10)] group-hover:border-emerald-200'
                        }`}
                      >
                        <img
                          src={imgSrc}
                          alt={label}
                          loading="eager"
                          decoding="async"
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [dept.id]: true,
                            }))
                          }
                          className="h-full w-full rounded-full object-cover"
                        />
                      </span>
                    </div>

                    {/* Clean bold localized label centered directly beneath the circle */}
                    <span
                      dir="auto"
                      className={`mt-1.5 w-[96px] text-center font-display text-[11px] font-extrabold leading-tight line-clamp-2 sm:w-[108px] sm:text-xs ${
                        isGrocery ? 'text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </main>

        {/* BOTTOM PRIMARY BUTTON: Enter Supermarket */}
        <footer className="relative z-20 pb-[env(safe-area-inset-bottom)] pt-2">
          <button
            type="button"
            data-testid="hub-enter-supermarket-btn"
            onClick={() => triggerDepartmentLaunch('grocery')}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-3.5 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>{t.hub.enterSupermarket}</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        </footer>
      </div>
    </div>
  );
}
