import { peso } from '../lib/format'
import { useMenu } from '../hooks/useMenu'

const CATEGORY_LABEL = { pizza: '11-inch pizzas', sides: 'Sides' }

// Temporary screen: proves login, access rules and menu loading work end to end.
// The order-entry screen replaces this next.
export default function MenuPreview() {
  const { products, loading, error, reload } = useMenu()

  if (loading) return <p className="p-6 text-stone-600">Loading menu…</p>
  if (error) {
    return (
      <div className="p-6">
        <p role="alert" className="font-medium text-red-700">Could not load the menu: {error}</p>
        <button onClick={reload} className="mt-3 rounded-lg bg-amber-500 px-4 py-2 font-bold">Try again</button>
      </div>
    )
  }

  const categories = [...new Set(products.map((p) => p.category))]

  return (
    <div className="mx-auto max-w-5xl p-6">
      {categories.map((cat) => (
        <section key={cat} className="mb-8">
          <h2 className="mb-3 text-lg font-bold">{CATEGORY_LABEL[cat] ?? cat}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.filter((p) => p.category === cat).map((p) => (
              <li key={p.id} className="rounded-xl border border-stone-200 bg-white p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{p.name}</span>
                  {p.product_variants.length === 0 && <span className="font-bold">{peso(p.base_price)}</span>}
                </div>
                {p.description && <p className="mt-1 text-sm text-stone-600">{p.description}</p>}
                {p.product_variants.length > 0 && (
                  <p className="mt-2 text-sm">
                    {p.product_variants.map((v) => `${v.variant_name} ${peso(v.price)}`).join(', ')}
                  </p>
                )}
                {p.product_modifiers.length > 0 && (
                  <p className="mt-1 text-sm text-stone-600">
                    Flavors: {p.product_modifiers.map((m) => m.modifier_name).join(', ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
