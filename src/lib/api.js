const authListeners = new Set()

function notifyAuthChange(session) {
  for (const listener of authListeners) {
    try {
      listener(session)
    } catch {
      // ignore listener errors
    }
  }
}

export function onAuthStateChange(listener) {
  authListeners.add(listener)
  return () => {
    authListeners.delete(listener)
  }
}

async function apiRequest(path, { method = 'GET', body, silentAuth = false } = {}) {
  const headers = {
    Accept: 'application/json',
    'X-Requested-With': 'fetch',
  }

  const options = {
    method,
    credentials: 'same-origin',
    headers,
    cache: 'no-store',
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(path, options)
  } catch {
    return {
      data: null,
      error: 'Network error. Check your internet connection and try again.',
      status: 0,
      code: 'NETWORK_ERROR',
    }
  }

  let payload = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const code = payload?.code || 'ERROR'
    const error =
      payload?.error ||
      (response.status === 401
        ? 'Please sign in to continue.'
        : `Request failed (${response.status}).`)

    if (response.status === 401 && code === 'UNAUTHENTICATED' && !silentAuth) {
      notifyAuthChange(null)
    }

    return {
      data: null,
      error,
      status: response.status,
      code,
    }
  }

  return {
    data: payload,
    error: null,
    status: response.status,
    code: null,
  }
}

// ---------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------
export async function getSession() {
  const result = await apiRequest('/api/auth.php', { method: 'GET', silentAuth: true })
  if (result.error) {
    return {
      session: null,
      pinLength: 4,
      error: result.error,
      code: result.code,
    }
  }
  const user = result.data?.user ?? null
  const rawLen = Number(result.data?.pin_length)
  const pinLength = Number.isInteger(rawLen) && rawLen >= 4 && rawLen <= 8 ? rawLen : 4
  return {
    session: user ? { user } : null,
    pinLength,
    error: null,
    code: null,
  }
}

export async function signIn(email, password) {
  const result = await apiRequest('/api/auth.php', {
    method: 'POST',
    body: { action: 'login', email, password },
    silentAuth: true,
  })
  if (result.error) {
    return { session: null, error: result.error, code: result.code }
  }
  const user = result.data?.user ?? null
  const session = user ? { user } : null
  notifyAuthChange(session)
  return { session, error: null, code: null }
}

export async function signInWithPin(pin) {
  const result = await apiRequest('/api/auth.php', {
    method: 'POST',
    body: { action: 'login_pin', pin },
    silentAuth: true,
  })
  if (result.error) {
    return { session: null, error: result.error, code: result.code }
  }
  const user = result.data?.user ?? null
  const session = user ? { user } : null
  notifyAuthChange(session)
  return { session, error: null, code: null }
}

export async function signOut() {
  await apiRequest('/api/auth.php', {
    method: 'POST',
    body: { action: 'logout' },
    silentAuth: true,
  })
  notifyAuthChange(null)
}

// ---------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------
export async function fetchMenu() {
  const result = await apiRequest('/api/menu.php', { method: 'GET' })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.products ?? [],
  }
}

export async function saveMenuItem(payload) {
  const result = await apiRequest('/api/menu.php', {
    method: 'POST',
    body: { action: 'save_item', ...payload },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.product ?? null,
  }
}

export async function setMenuAvailability(productIds, isAvailable) {
  return apiRequest('/api/menu.php', {
    method: 'POST',
    body: {
      action: 'set_availability',
      product_ids: productIds,
      is_available: Boolean(isAvailable),
    },
  })
}

export async function deleteMenuItem(productId) {
  return apiRequest('/api/menu.php', {
    method: 'POST',
    body: {
      action: 'delete_item',
      product_id: productId,
    },
  })
}

// ---------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------
export async function fetchOrders({ from, date } = {}) {
  const params = new URLSearchParams()
  if (date) params.set('date', date)
  else if (from) params.set('from', from)
  const query = params.toString()
  const result = await apiRequest(`/api/orders.php${query ? `?${query}` : ''}`, {
    method: 'GET',
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.orders ?? [],
  }
}

export async function createOrder(payload) {
  return apiRequest('/api/orders.php', {
    method: 'POST',
    body: { action: 'create_order', ...payload },
  })
}

export async function setOrderStatus(orderId, status) {
  const result = await apiRequest('/api/orders.php', {
    method: 'POST',
    body: { action: 'set_status', order_id: orderId, status },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.order ?? null,
  }
}

export async function deleteOrder(orderId) {
  const result = await apiRequest('/api/orders.php', {
    method: 'POST',
    body: { action: 'delete_order', order_id: orderId },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data ?? { deleted: true, order_id: orderId },
  }
}

// ---------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------
export async function fetchInventory() {
  const result = await apiRequest('/api/inventory.php', { method: 'GET' })
  if (result.error) return result
  return {
    ...result,
    data: {
      items: result.data?.items ?? [],
      movements: result.data?.movements ?? [],
    },
  }
}

export async function saveInventoryItem(payload) {
  const result = await apiRequest('/api/inventory.php', {
    method: 'POST',
    body: { action: 'save_item', ...payload },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.item ?? null,
  }
}

export async function setInventoryItemActive(itemId, isActive) {
  const result = await apiRequest('/api/inventory.php', {
    method: 'POST',
    body: { action: 'set_active', item_id: itemId, is_active: Boolean(isActive) },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.item ?? null,
  }
}

export async function recordInventoryMovement(payload) {
  return apiRequest('/api/inventory.php', {
    method: 'POST',
    body: { action: 'record_movement', ...payload },
  })
}

// ---------------------------------------------------------------------
// Settings (Owner only)
// ---------------------------------------------------------------------
export async function fetchCashierPinSettings() {
  const result = await apiRequest('/api/settings.php', { method: 'GET' })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.cashier_pin ?? null,
  }
}

export async function updateCashierPin({ pin, invalidateSessions = false }) {
  const result = await apiRequest('/api/settings.php', {
    method: 'POST',
    body: {
      action: 'update_cashier_pin',
      pin,
      invalidate_sessions: Boolean(invalidateSessions),
    },
  })
  if (result.error) return result
  return {
    ...result,
    data: result.data?.cashier_pin ?? null,
  }
}
