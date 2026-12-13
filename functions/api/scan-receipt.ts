/**
 * Cloudflare Pages Function: POST /api/scan-receipt
 *
 * Menerima foto struk (data URL base64) dari aplikasi Catatanku ID, memverifikasi
 * Firebase ID token pengguna, lalu meminta Gemini Vision membaca struk dan
 * mengembalikan JSON terstruktur. API key Gemini hanya tersimpan di secret server
 * (GEMINI_API_KEY) dan tidak pernah dikirim ke browser / APK.
 *
 * Secret / env yang dipakai:
 *   - GEMINI_API_KEY   (wajib)  -> `npx wrangler pages secret put GEMINI_API_KEY --project-name=catatanku-id`
 *   - GEMINI_MODEL     (opsional, default gemini-2.5-flash)
 *   - FIREBASE_PROJECT_ID (opsional, default catatanku-id)
 */

interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  FIREBASE_PROJECT_ID?: string;
}

type PagesContext = {
  request: Request;
  env: Env;
};

const DEFAULT_PROJECT_ID = 'catatanku-id';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_IMAGE_BASE64_CHARS = 4_000_000; // ~3 MB biner
const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const ALLOWED_ORIGIN_PATTERNS: RegExp[] = [
  /^https:\/\/localhost$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^capacitor:\/\/localhost$/,
  /^https:\/\/([a-z0-9-]+\.)?catatanku-id[a-z0-9-]*\.pages\.dev$/,
  /^https:\/\/([a-z0-9-]+\.)*catatanku\.(id|my\.id|web\.id)$/,
];

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
  return {
    'Access-Control-Allow-Origin': allowed ? origin! : 'https://localhost',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

/* ------------------------------------------------------------------ */
/* Verifikasi Firebase ID Token (RS256) memakai WebCrypto              */
/* ------------------------------------------------------------------ */

type Jwk = JsonWebKey & { kid?: string };
let cachedJwks: { keys: Jwk[]; expiresAt: number } | null = null;

async function getGoogleJwks(): Promise<Jwk[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now) return cachedJwks.keys;
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error('Gagal mengambil kunci verifikasi Google.');
  const data = (await res.json()) as { keys?: Jwk[] };
  const cacheControl = res.headers.get('Cache-Control') || '';
  const maxAge = Number(/max-age=(\d+)/.exec(cacheControl)?.[1] || 3600);
  cachedJwks = { keys: data.keys || [], expiresAt: now + maxAge * 1000 };
  return cachedJwks.keys;
}

function base64UrlToBytes(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJsonPart(part: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part))) as Record<string, unknown>;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<string> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Token tidak valid.');
  const header = decodeJsonPart(parts[0]);
  const payload = decodeJsonPart(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Algoritma token tidak didukung.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec) throw new Error('Sesi login kedaluwarsa.');
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) throw new Error('Token belum berlaku.');
  if (payload.aud !== projectId) throw new Error('Token bukan untuk aplikasi ini.');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Penerbit token salah.');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Token tanpa pengguna.');

  const keys = await getGoogleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Kunci token tidak dikenal.');
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    base64UrlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) throw new Error('Tanda tangan token tidak valid.');
  return payload.sub;
}

/* ------------------------------------------------------------------ */
/* Prompt & schema Gemini                                              */
/* ------------------------------------------------------------------ */

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isReceipt: { type: 'BOOLEAN' },
    merchant: { type: 'STRING' },
    date: { type: 'STRING', description: 'Format YYYY-MM-DD, kosong jika tidak terbaca' },
    currency: { type: 'STRING', description: 'Kode ISO: IDR, USD, SGD, MYR, JPY, EUR' },
    total: { type: 'NUMBER' },
    subtotal: { type: 'NUMBER' },
    tax: { type: 'NUMBER' },
    serviceCharge: { type: 'NUMBER' },
    discount: { type: 'NUMBER' },
    paymentMethod: { type: 'STRING' },
    category: { type: 'STRING' },
    confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
    warnings: { type: 'ARRAY', items: { type: 'STRING' } },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          qty: { type: 'NUMBER' },
          price: { type: 'NUMBER', description: 'Total harga baris (qty x harga satuan)' },
          category: { type: 'STRING' },
        },
        required: ['name', 'price'],
      },
    },
  },
  required: ['isReceipt', 'total', 'confidence'],
};

function buildPrompt(categories: string[], wallets: string[], today: string): string {
  return [
    'Kamu adalah asisten pencatat keuangan Indonesia. Baca foto struk/nota/bukti transfer ini dengan teliti.',
    `Tanggal hari ini: ${today}.`,
    'Aturan:',
    '- isReceipt=false jika foto bukan struk/nota/bukti pembayaran.',
    '- total = jumlah akhir yang benar-benar dibayar (setelah pajak, service, diskon). JANGAN ambil uang tunai yang diberikan atau kembalian.',
    '- Angka Indonesia memakai titik sebagai pemisah ribuan (25.000 = 25000). Kembalikan angka murni tanpa pemisah.',
    '- date format YYYY-MM-DD. Jika tahun 2 digit, anggap 20xx. Kosongkan jika tidak ada.',
    '- merchant = nama toko/restoran singkat dan rapi (contoh: "Indomaret Sudirman").',
    `- category WAJIB salah satu dari: ${categories.join(', ')}.`,
    '- Untuk setiap item, pilih category dari daftar yang sama.',
    `- paymentMethod: tulis metode bayar yang tertera (QRIS, GoPay, OVO, DANA, ShopeePay, Debit BCA, Kartu Kredit, Tunai, dll). Dompet pengguna: ${wallets.join(', ') || '-'}.`,
    '- currency default IDR kecuali jelas mata uang lain.',
    '- confidence=low jika foto buram/terpotong/tulisan tangan; tambahkan alasan singkat Bahasa Indonesia di warnings.',
  ].join('\n');
}

function sanitizeStringList(value: unknown, max = 40): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, max);
}

export const onRequestOptions = async ({ request }: PagesContext): Promise<Response> =>
  new Response(null, { status: 204, headers: corsHeaders(request.headers.get('Origin')) });

export const onRequestPost = async ({ request, env }: PagesContext): Promise<Response> => {
  const origin = request.headers.get('Origin');

  if (!env.GEMINI_API_KEY) {
    return json(
      { error: 'AI_NOT_CONFIGURED', message: 'Fitur scan AI belum dikonfigurasi di server.' },
      503,
      origin,
    );
  }

  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return json({ error: 'UNAUTHENTICATED', message: 'Masuk akun dulu untuk memakai scan AI.' }, 401, origin);
  }
  try {
    await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID);
  } catch (err) {
    return json(
      { error: 'UNAUTHENTICATED', message: err instanceof Error ? err.message : 'Token tidak valid.' },
      401,
      origin,
    );
  }

  let body: { image?: unknown; categories?: unknown; wallets?: unknown; today?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'BAD_REQUEST', message: 'Format permintaan tidak valid.' }, 400, origin);
  }

  const image = typeof body.image === 'string' ? body.image : '';
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!match) {
    return json({ error: 'BAD_IMAGE', message: 'Foto struk tidak valid.' }, 400, origin);
  }
  if (match[2].length > MAX_IMAGE_BASE64_CHARS) {
    return json({ error: 'IMAGE_TOO_LARGE', message: 'Ukuran foto terlalu besar.' }, 413, origin);
  }

  const categories = sanitizeStringList(body.categories);
  const wallets = sanitizeStringList(body.wallets, 20);
  const today =
    typeof body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
      ? body.today
      : new Date().toISOString().slice(0, 10);

  const model = (env.GEMINI_MODEL || DEFAULT_MODEL).replace(/[^a-zA-Z0-9.\-]/g, '');
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  let geminiRes: Response;
  try {
    geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: buildPrompt(categories.length ? categories : ['Makan', 'Transport', 'Jajan', 'Keperluan', 'Game', 'Lainnya'], wallets, today) },
              { inline_data: { mime_type: match[1] === 'image/jpg' ? 'image/jpeg' : match[1], data: match[2] } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
  } catch {
    return json({ error: 'AI_UNREACHABLE', message: 'Server AI tidak bisa dihubungi.' }, 502, origin);
  }

  if (!geminiRes.ok) {
    const status = geminiRes.status === 429 ? 429 : 502;
    return json(
      {
        error: status === 429 ? 'AI_RATE_LIMITED' : 'AI_FAILED',
        message:
          status === 429
            ? 'Kuota AI sedang penuh, coba lagi sebentar lagi.'
            : 'AI gagal membaca struk, coba lagi.',
      },
      status,
      origin,
    );
  }

  const data = (await geminiRes.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return json({ error: 'AI_BAD_OUTPUT', message: 'Hasil AI tidak terbaca, coba foto ulang.' }, 502, origin);
  }

  return json({ ok: true, source: 'ai', result: parsed }, 200, origin);
};
