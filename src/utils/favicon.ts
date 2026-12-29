export function applyClinicFavicon(logoUrl?: string | null) {
  if (typeof document === 'undefined') return

  const existing = document.head.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]')
  existing.forEach((node) => node.remove())

  const cleanUrl = logoUrl?.trim()
  if (!cleanUrl) return

  const link = document.createElement('link')
  link.rel = 'icon'
  link.dataset.clinicFavicon = 'true'
  link.href = cleanUrl
  document.head.appendChild(link)
}
