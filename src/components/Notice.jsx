export default function Notice({ title, children, action }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-stone-900 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6">
      <div className="w-full max-w-md rounded-2xl bg-stone-50 p-6 shadow-xl sm:p-8">
        <h1 className="text-xl font-bold">{title}</h1>
        <div className="mt-2 break-words text-stone-700">{children}</div>
        {action}
      </div>
    </main>
  )
}
