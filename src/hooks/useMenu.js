import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function useMenu() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('products')
      .select(
        'id, name, category, base_price, description, is_available, ' +
        'product_variants(id, variant_name, price), ' +
        'product_modifiers(id, modifier_name)'
      )
      .order('category')
      .order('base_price')
      .order('price', { referencedTable: 'product_variants' })
      .order('modifier_name', { referencedTable: 'product_modifiers' })

    if (error) setError(error.message)
    else { setError(null); setProducts(data) }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  return { products, loading, error, reload: load }
}
