import type { CSSProperties } from 'react'

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = parseHex(hexA)
  const b = parseHex(hexB)
  if (!a || !b) return hexA
  const wA = 1 - weightB
  const r = Math.round(a[0] * wA + b[0] * weightB)
  const g = Math.round(a[1] * wA + b[1] * weightB)
  const bl = Math.round(a[2] * wA + b[2] * weightB)
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Gera variáveis CSS dinâmicas completas a partir da cor principal e secundária do tenant,
 * garantindo que primary-dark, primary-light e superfícies secundárias acompanhem o tema escolhido.
 */
export function buildTenantThemeStyle(
  primaryColor?: string | null,
  secondaryColor?: string | null,
): CSSProperties | undefined {
  const vars: Record<string, string> = {}

  if (primaryColor && parseHex(primaryColor)) {
    vars['--color-primary'] = primaryColor
    vars['--color-primary-dark'] = mixHex(primaryColor, '#000000', 0.22)
    vars['--color-primary-light'] = mixHex(primaryColor, '#FFFFFF', 0.86)
  }

  if (secondaryColor && parseHex(secondaryColor)) {
    vars['--color-secondary'] = secondaryColor
    vars['--color-bg-secondary'] = mixHex(secondaryColor, '#FFFFFF', 0.82)
    vars['--color-border'] = mixHex(secondaryColor, '#FFFFFF', 0.68)
    vars['--color-border-strong'] = mixHex(secondaryColor, '#FFFFFF', 0.48)
  }

  return Object.keys(vars).length > 0 ? (vars as CSSProperties) : undefined
}
