import { supabase } from '@/services/supabase/client'

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
const ALLOWED_EXT_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}
const MAX_FILE_BYTES = 2 * 1024 * 1024 // 2 MB

function resolveMimeType(file: File): string | null {
  if (ALLOWED_TYPES.includes(file.type)) return file.type
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return ALLOWED_EXT_MAP[ext] ?? null
}

function fileToResizedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo SVG.'))
      reader.readAsDataURL(file)
      return
    }

    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      const maxDim = 256
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(objectUrl)
        reject(new Error('Não foi possível processar a imagem.'))
        return
      }

      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/webp', 0.88)
      URL.revokeObjectURL(objectUrl)
      resolve(dataUrl)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Arquivo de imagem inválido.'))
    }
    img.src = objectUrl
  })
}

/**
 * Envia o logotipo da clínica para o bucket Cloudflare R2 (`pediflow-media`)
 * através da Edge Function `upload-clinic-logo` (sem expor chaves do R2 no navegador).
 * Caso a Edge Function ainda não esteja publicada, usa fallback local otimizado (256px).
 */
export async function uploadClinicLogoFile(clinicId: string, file: File): Promise<string> {
  const mimeType = resolveMimeType(file)
  if (!mimeType) {
    throw new Error('Formato não suportado. Use PNG, JPG, WebP ou SVG.')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('O arquivo deve ter no máximo 2 MB.')
  }

  const normalizedFile =
    file.type === mimeType ? file : new File([file], file.name, { type: mimeType })

  const formData = new FormData()
  formData.append('clinicId', clinicId)
  formData.append('file', normalizedFile)

  const { data, error } = await supabase.functions.invoke<{ url?: string }>('upload-clinic-logo', {
    body: formData,
  })

  if (!error && data?.url) {
    return data.url
  }

  // Fallback transparente enquanto a Edge Function ou o domínio público do R2 não estiverem publicados
  return fileToResizedDataUrl(normalizedFile)
}
