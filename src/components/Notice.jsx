export default function Notice({ title, children, action }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-brand-auth pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6">
      <div className="w-full max-w-md rounded-2xl border-t-4 border-brand-600 bg-white p-6 shadow-2xl ring-1 ring-white/10 sm:p-8">
        <div className="mb-4 flex items-center gap-2.5">
          <img src="/brand/villamers-mark.png" alt="" className="h-9 w-9 shrink-0" />
          <span className="text-xs font-extrabold tracking-[0.18em] text-ink uppercase">
            Villamer's
          </span>
        </div>
        <h1 className="text-xl font-bold text-ink">{title}</h1>
        <div className="mt-2 break-words text-stone-700">{children}</div>
        {action}
      </div>
    </main>
  )
}
