export const MENU_IMAGE_BY_SLUG = {
  pancetta: '/menu/pancetta.jpg',
  pepperoni: '/menu/pepperoni.jpg',
  formaggio: '/menu/formaggio.jpg',
  hawaiano: '/menu/hawaiano.jpg',
  'manzo-e-funghi': '/menu/manzo-e-funghi.jpg',
  'ham-e-formaggio': '/menu/ham-e-formaggio.jpg',
  'carne-mista': '/menu/carne-mista.jpg',
  supremo: '/menu/supremo.jpg',
  'potato-wedges': '/menu/potato-wedges.jpg',
  hashbrown: '/menu/hashbrown.jpg',
}

export function slugifyProductName(name) {
  return String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function getProductImage(product) {
  if (typeof product?.image_url === 'string' && product.image_url.trim()) {
    return product.image_url.trim()
  }
  const slug = slugifyProductName(product?.name ?? product?.productName)
  return MENU_IMAGE_BY_SLUG[slug] ?? null
}
