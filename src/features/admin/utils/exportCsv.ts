function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""')
  return `"${escaped}"`
}

export function buildCsvContent(headers: string[], rows: string[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(';')
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell ?? '')).join(';'))
  // BOM UTF-8 (\uFEFF) garante acentuação correta ao abrir no Excel
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`
}

export function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
