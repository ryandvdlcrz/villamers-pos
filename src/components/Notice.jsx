export default function Notice({ title, children, action }) {
  return (
    <main className="min-h-full grid place-items-center bg-stone-900 p-6">
      <div className="w-full max-w-md rounded-2xl bg-stone-50 p-8 shadow-xl">
        <h1 className="text-xl font-bold">{title}</h1>
        <div className="mt-2 text-stone-700">{children}</div>
        {action}
      </div>
    </main>
  )
}
