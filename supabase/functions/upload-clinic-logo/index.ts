import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

const MAX_BYTES = 2 * 1024 * 1024

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return toHex(hash)
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message))
}

async function uploadToR2(params: {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  objectKey: string
  contentType: string
  body: Uint8Array
}) {
  const host = `${params.accountId}.r2.cloudflarestorage.com`
  const endpoint = `https://${host}/${params.bucket}/${params.objectKey}`

  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const region = 'auto'
  const service = 's3'

  const payloadHash = await sha256Hex(params.body)
  const canonicalHeaders =
    `content-type:${params.contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date'

  const canonicalRequest = [
    'PUT',
    `/${params.bucket}/${params.objectKey}`,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const kDate = await hmacSha256(
    new TextEncoder().encode(`AWS4${params.secretAccessKey}`),
    dateStamp,
  )
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  const kSigning = await hmacSha256(kService, 'aws4_request')
  const signature = toHex(await hmacSha256(kSigning, stringToSign))

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`

  const res = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      'Content-Type': params.contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: params.body,
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Falha ao enviar para o R2 (${res.status}): ${errText}`)
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Não autenticado.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return new Response(JSON.stringify({ error: 'Sessão inválida.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const formData = await req.formData()
    const clinicId = String(formData.get('clinicId') ?? '').trim()
    const file = formData.get('file')

    if (!clinicId || !(file instanceof File)) {
      return new Response(JSON.stringify({ error: 'clinicId e file são obrigatórios.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: hasAccess, error: accessError } = await supabase.rpc('has_tenant_access', {
      p_clinic_id: clinicId,
      p_roles: ['owner', 'admin'],
    })

    if (accessError || !hasAccess) {
      return new Response(JSON.stringify({ error: 'Sem permissão para esta clínica.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const ext = ALLOWED_TYPES[file.type]
    if (!ext) {
      return new Response(JSON.stringify({ error: 'Formato inválido. Use PNG, JPG, WebP ou SVG.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (file.size > MAX_BYTES) {
      return new Response(JSON.stringify({ error: 'Arquivo excede o limite de 2 MB.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const accountId = Deno.env.get('R2_ACCOUNT_ID')
    const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID')
    const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY')
    const bucket = Deno.env.get('R2_BUCKET_NAME') || 'pediflow-media'
    const rawPublicUrl = (Deno.env.get('R2_PUBLIC_URL') || '').replace(/\/+$/, '')
    const publicBaseUrl = rawPublicUrl.replace(
      'pub-47b8d83848414e569dd9637c0fb4711b6ecb73e9.r2.dev',
      'pub-47b8d83848414e569dd9637c07581646.r2.dev',
    )

    if (!accountId || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
      return new Response(
        JSON.stringify({ error: 'Credenciais do R2 não configuradas nas secrets da Edge Function.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const objectKey = `clinics/${clinicId}/logo-${Date.now()}.${ext}`
    const bytes = new Uint8Array(await file.arrayBuffer())

    await uploadToR2({
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket,
      objectKey,
      contentType: file.type,
      body: bytes,
    })

    return new Response(
      JSON.stringify({
        url: `${publicBaseUrl}/${objectKey}`,
        key: objectKey,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao enviar logotipo.'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
