export function getPortalFromLocation(location = typeof window !== 'undefined' ? window.location : null) {
  if (!location) return 'pos'
  const pathname = location.pathname || '/'
  const hash = location.hash || ''
  if (pathname === '/admin' || pathname.startsWith('/admin/') || hash === '#admin') {
    return 'admin'
  }
  return 'pos'
}

export function resolvePortalAccess(portal, access) {
  if (!access || access.status === 'checking') return 'checking'
  if (access.status === 'error') return 'error'
  if (access.status !== 'granted' || (access.role !== 'owner' && access.role !== 'cashier')) {
    return 'denied'
  }
  if (portal === 'admin') {
    return access.role === 'owner' ? 'admin' : 'cashier_in_admin'
  }
  return access.role === 'cashier' ? 'pos' : 'owner_in_pos'
}

export function isMissingRoleColumnError(message) {
  if (typeof message !== 'string') return false
  const lower = message.toLowerCase()
  return lower.includes('role') && (lower.includes('does not exist') || lower.includes('schema cache'))
}
