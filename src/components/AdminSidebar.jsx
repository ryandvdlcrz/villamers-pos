import { useEffect } from 'react'

function SalesIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M3 16.5h14" />
      <path d="M4.5 13l3.5-4 3 2.5 4.5-5.5" />
      <path d="M13 6h2.5v2.5" />
    </svg>
  )
}

function MenuIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <path d="M6.5 8h7" />
      <path d="M6.5 11h7" />
      <path d="M6.5 14h4" />
    </svg>
  )
}

function InventoryIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10 2.5 16.5 6v8L10 17.5 3.5 14V6L10 2.5Z" />
      <path d="M3.5 6 10 9.5 16.5 6" />
      <path d="M10 9.5v8" />
    </svg>
  )
}

function LockIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z"
        clipRule="evenodd"
      />
    </svg>
  )
}

function ChevronLeftIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
        clipRule="evenodd"
      />
    </svg>
  )
}

function ChevronRightIcon({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  )
}

const NAV_ITEMS = [
  { id: 'sales', label: 'Sales', Icon: SalesIcon },
  { id: 'menu', label: 'Menu', Icon: MenuIcon },
  { id: 'inventory', label: 'Inventory', Icon: InventoryIcon },
]

function getItemBadge(id, { menuSoldOutCount, inventoryAlertCount, inventoryOutCount }) {
  if (id === 'menu' && menuSoldOutCount > 0) {
    return {
      count: menuSoldOutCount,
      className: 'bg-red-600 text-white',
      ariaSuffix: `(${menuSoldOutCount} sold out)`,
    }
  }
  if (id === 'inventory' && inventoryAlertCount > 0) {
    return {
      count: inventoryAlertCount,
      className:
        inventoryOutCount > 0
          ? 'bg-red-600 text-white'
          : 'bg-amber-400 text-stone-950',
      ariaSuffix: `(${inventoryAlertCount} alerts)`,
    }
  }
  return null
}

function SidebarNavContent({
  section,
  onSelect,
  menuSoldOutCount,
  inventoryAlertCount,
  inventoryOutCount,
  compact = false,
  drawer = false,
}) {
  return (
    <nav aria-label="Admin sections" className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ id, label, Icon }) => {
        const active = section === id
        const badge = getItemBadge(id, {
          menuSoldOutCount,
          inventoryAlertCount,
          inventoryOutCount,
        })
        const accessibleLabel = badge ? `${label} ${badge.ariaSuffix}` : label

        if (compact) {
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              aria-label={accessibleLabel}
              title={accessibleLabel}
              className={`relative flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] leading-tight font-bold transition-colors ${
                active
                  ? 'bg-ink text-white shadow-xs'
                  : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{label}</span>
              {badge && (
                <span
                  className={`absolute top-1 right-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ring-2 ring-white ${badge.className}`}
                >
                  {badge.count}
                </span>
              )}
            </button>
          )
        }

        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-bold transition-colors ${
              drawer ? 'min-h-12' : 'min-h-11'
            } ${
              active
                ? 'bg-ink text-white shadow-xs'
                : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="truncate">{label}</span>
            {badge && (
              <span
                className={`ml-auto inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ${badge.className}`}
              >
                {badge.count}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

export function AdminBottomNav({
  section,
  onSelectSection,
  menuSoldOutCount = 0,
  inventoryAlertCount = 0,
  inventoryOutCount = 0,
  onOpenCashierPin,
}) {
  return (
    <nav
      aria-label="Admin bottom navigation"
      className="shrink-0 border-t border-stone-200/90 bg-white/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden [@media(max-height:480px)]:hidden"
    >
      <div className="grid grid-cols-4 gap-1">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = section === id
          const badge = getItemBadge(id, {
            menuSoldOutCount,
            inventoryAlertCount,
            inventoryOutCount,
          })
          const accessibleLabel = badge ? `${label} ${badge.ariaSuffix}` : label

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectSection(id)}
              aria-current={active ? 'page' : undefined}
              aria-label={accessibleLabel}
              className={`relative flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold transition-colors ${
                active
                  ? 'bg-ink text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{label}</span>
              {badge && (
                <span
                  className={`absolute top-1 right-2 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ring-2 ring-white ${badge.className}`}
                >
                  {badge.count}
                </span>
              )}
            </button>
          )
        })}

        <button
          type="button"
          onClick={onOpenCashierPin}
          aria-label="Cashier PIN settings"
          className="relative flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
        >
          <LockIcon className="h-5 w-5 shrink-0" />
          <span className="truncate">PIN</span>
        </button>
      </div>
    </nav>
  )
}

export default function AdminSidebar({
  section,
  onSelectSection,
  menuSoldOutCount = 0,
  inventoryAlertCount = 0,
  inventoryOutCount = 0,
  onOpenCashierPin,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onOpenMobile,
  onCloseMobile,
}) {
  useEffect(() => {
    if (!mobileOpen) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onCloseMobile?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileOpen, onCloseMobile])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(min-width: 1024px)')
    function handleChange(e) {
      if (e.matches) {
        onCloseMobile?.()
      }
    }
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [onCloseMobile])

  function handleDrawerSelect(nextSection) {
    onSelectSection(nextSection)
    onCloseMobile?.()
  }

  function handleDrawerPin() {
    onCloseMobile?.()
    onOpenCashierPin?.()
  }

  return (
    <>
      {/* Tablet compact rail (768px–1023px): stacked icon + label, expand opens drawer */}
      <aside
        aria-label="Admin navigation rail"
        className="hidden w-[76px] shrink-0 flex-col border-r border-stone-200/90 bg-white/95 md:flex lg:hidden"
      >
        <div className="flex flex-1 flex-col overflow-y-auto px-1.5 py-3">
          <SidebarNavContent
            section={section}
            onSelect={onSelectSection}
            menuSoldOutCount={menuSoldOutCount}
            inventoryAlertCount={inventoryAlertCount}
            inventoryOutCount={inventoryOutCount}
            compact
          />
        </div>

        <div className="flex shrink-0 flex-col gap-1 border-t border-stone-200/80 px-1.5 py-3">
          <button
            type="button"
            onClick={onOpenCashierPin}
            aria-label="Cashier PIN settings"
            title="Cashier PIN settings"
            className="flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] leading-tight font-bold text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            <LockIcon className="h-5 w-5 shrink-0" />
            <span className="truncate">PIN</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Expand navigation drawer"
            title="Expand navigation drawer"
            className="flex min-h-12 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] leading-tight font-semibold text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            <ChevronRightIcon className="h-5 w-5 shrink-0" />
            <span className="truncate">More</span>
          </button>
        </div>
      </aside>

      {/* Desktop persistent collapsible sidebar (>= 1024px) */}
      <aside
        aria-label="Admin sidebar"
        className={`hidden shrink-0 flex-col border-r border-stone-200/90 bg-white/95 transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[76px]' : 'w-56'
        }`}
      >
        <div
          className={`flex flex-1 flex-col overflow-y-auto py-3 ${
            collapsed ? 'px-1.5' : 'px-2.5'
          }`}
        >
          {!collapsed && (
            <p className="mb-1.5 px-3 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
              Navigation
            </p>
          )}
          <SidebarNavContent
            section={section}
            onSelect={onSelectSection}
            menuSoldOutCount={menuSoldOutCount}
            inventoryAlertCount={inventoryAlertCount}
            inventoryOutCount={inventoryOutCount}
            compact={collapsed}
          />
        </div>

        <div
          className={`flex shrink-0 flex-col gap-1 border-t border-stone-200/80 py-3 ${
            collapsed ? 'px-1.5' : 'px-2.5'
          }`}
        >
          {!collapsed && (
            <p className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
              Settings
            </p>
          )}
          <button
            type="button"
            onClick={onOpenCashierPin}
            aria-label={collapsed ? 'Cashier PIN settings' : undefined}
            title={collapsed ? 'Cashier PIN settings' : undefined}
            className={`flex w-full cursor-pointer items-center rounded-xl text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900 ${
              collapsed
                ? 'min-h-14 flex-col justify-center gap-1 px-1 py-2 text-[11px] leading-tight font-bold'
                : 'min-h-11 gap-2.5 px-3 text-sm font-semibold'
            }`}
          >
            <LockIcon className="h-5 w-5 shrink-0" />
            <span className="truncate">{collapsed ? 'PIN' : 'Cashier PIN'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex w-full cursor-pointer items-center rounded-xl text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 ${
              collapsed
                ? 'min-h-12 flex-col justify-center gap-0.5 px-1 py-1.5 text-[11px] leading-tight font-semibold'
                : 'min-h-11 gap-2.5 px-3 text-sm font-semibold'
            }`}
          >
            {collapsed ? (
              <>
                <ChevronRightIcon className="h-5 w-5 shrink-0" />
                <span className="truncate">Expand</span>
              </>
            ) : (
              <>
                <ChevronLeftIcon className="h-5 w-5 shrink-0" />
                <span className="truncate">Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet slide-over drawer (< 1024px) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onCloseMobile}
            className="fixed inset-0 cursor-default bg-ink/45 backdrop-blur-[1px]"
          />

          <div className="relative z-10 flex h-full w-64 max-w-[82vw] flex-col border-r border-stone-200 bg-white pl-[env(safe-area-inset-left)] shadow-xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200/80 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/brand/villamers-mark.png"
                  alt=""
                  className="h-7 w-7 shrink-0"
                />
                <span className="truncate text-sm font-extrabold tracking-tight text-stone-900">
                  Owner Admin
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-xl font-bold text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                ×
              </button>
            </div>

            <div className="flex flex-1 flex-col overflow-y-auto px-3 py-3">
              <p className="mb-1.5 px-3 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                Navigation
              </p>
              <SidebarNavContent
                section={section}
                onSelect={handleDrawerSelect}
                menuSoldOutCount={menuSoldOutCount}
                inventoryAlertCount={inventoryAlertCount}
                inventoryOutCount={inventoryOutCount}
                drawer
              />
            </div>

            <div className="flex shrink-0 flex-col gap-1 border-t border-stone-200/80 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <p className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                Settings
              </p>
              <button
                type="button"
                onClick={handleDrawerPin}
                className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900"
              >
                <LockIcon className="h-5 w-5 shrink-0" />
                <span className="truncate">Cashier PIN</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
