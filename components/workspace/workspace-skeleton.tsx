import { cn } from "@/lib/utils"

type SkeletonVariant = "orders" | "workbench" | "grid" | "list"

function Bar({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("ops-skeleton", className)} />
}

function ChromeFrame({ children }: { children: React.ReactNode }) {
  return (
    <main aria-busy="true" className="ops-dashboard min-h-screen">
      <span className="sr-only" role="status">
        Loading…
      </span>
      <div className="mx-auto max-w-[1680px] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 md:px-6 md:pt-5 lg:pb-5 xl:px-8">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[68px_minmax(0,1fr)]">
          {/* Rail placeholder (desktop) */}
          <div className="hidden lg:block">
            <div className="ops-nav sticky top-4 flex flex-col items-center gap-2 p-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Bar key={i} className="h-10 w-10 rounded-lg" />
              ))}
            </div>
          </div>

          <div className="min-w-0 space-y-5">
            {/* Topbar placeholder */}
            <div className="rounded-xl border border-[var(--hairline)] bg-white shadow-[0_1px_2px_rgba(15,17,22,0.03)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--soft-divider)] px-4 py-2.5 sm:px-5">
                <Bar className="h-4 w-44 max-w-[60%]" />
                <div className="flex gap-1.5">
                  <Bar className="h-8 w-8 rounded-md" />
                  <Bar className="h-8 w-8 rounded-md" />
                  <Bar className="h-8 w-20 rounded-md" />
                </div>
              </div>
              <div className="px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4">
                <Bar className="h-7 w-64 max-w-full sm:h-9" />
                <Bar className="mt-3 h-4 w-96 max-w-full" />
              </div>
            </div>

            {children}
          </div>
        </div>
      </div>
    </main>
  )
}

function OrdersBody() {
  return (
    <>
      {/* KPI cards */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="ops-panel px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <Bar className="h-2.5 w-16" />
              <Bar className="h-3.5 w-3.5 rounded-full" />
            </div>
            <Bar className="mt-3 h-7 w-12" />
          </div>
        ))}
      </section>

      {/* Table panel */}
      <section className="ops-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--soft-divider)] px-4 py-3">
          <Bar className="h-9 w-full max-w-md rounded-md" />
          <Bar className="h-9 w-28 rounded-md" />
        </div>
        <div className="divide-y divide-[var(--soft-divider)]">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3.5">
              <Bar className="h-3 w-20 shrink-0" />
              <Bar className="h-3 w-40 max-w-[28%]" />
              <Bar className="hidden h-5 w-16 rounded-full sm:block" />
              <Bar className="ml-auto h-3 w-12" />
              <Bar className="h-7 w-7 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function WorkbenchBody() {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Bar className="h-6 w-24 rounded-full" />
        <Bar className="h-8 w-28 rounded-lg" />
      </div>
      <div className="ops-panel px-5 py-5">
        <Bar className="h-7 w-full" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="ops-panel p-4">
                <Bar className="h-4 w-32" />
                <div className="mt-4 grid grid-cols-2 gap-4">
                  {Array.from({ length: 4 }).map((_, j) => (
                    <Bar key={j} className="h-12 w-full" />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="ops-panel p-4">
            <Bar className="h-4 w-40" />
            <Bar className="mt-4 h-24 w-full" />
          </div>
        </div>
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="ops-panel p-4">
              <Bar className="h-3 w-24" />
              <Bar className="mt-4 h-28 w-full" />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function GridBody() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Bar className="h-9 w-full max-w-xs rounded-md" />
        <Bar className="h-9 w-28 rounded-md" />
        <Bar className="ml-auto h-9 w-32 rounded-md" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="ops-panel overflow-hidden">
            <Bar className="aspect-square w-full rounded-none" />
            <div className="space-y-2 p-3">
              <Bar className="h-3 w-3/4" />
              <Bar className="h-2.5 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function ListBody() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Bar className="h-9 w-full max-w-xs rounded-md" />
        <Bar className="h-9 w-24 rounded-md" />
      </div>
      <div className="ops-panel divide-y divide-[var(--soft-divider)] overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 px-4 py-4">
            <Bar className="h-9 w-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Bar className="h-3.5 w-1/3" />
              <Bar className="h-2.5 w-2/3" />
            </div>
            <Bar className="h-5 w-16 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </>
  )
}

const BODIES: Record<SkeletonVariant, () => React.ReactElement> = {
  orders: OrdersBody,
  workbench: WorkbenchBody,
  grid: GridBody,
  list: ListBody,
}

export function WorkspaceSkeleton({ variant }: { variant: SkeletonVariant }) {
  const Body = BODIES[variant]
  return (
    <ChromeFrame>
      <Body />
    </ChromeFrame>
  )
}
