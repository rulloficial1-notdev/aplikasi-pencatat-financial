/**
 * Cloudflare Pages Function: POST /api/scan-receipt
 *
 * Menerima foto struk (data URL base64) dari aplikasi Catatanku ID, memverifikasi
 * Firebase ID token pengguna, lalu meminta Groq Vision (`qwen/qwen3.8-27b`) membaca
 * struk dan mengembalikan JSON terstruktur. Bila GROQ_API_KEY kosong/gagal dan
 * GEMINI_API_KEY tersedia, otomatis memakai Gemini Vision sebagai cadangan.
 *
 * Secret / env yang dipakai:
 *   - GROQ_API_KEY       (utama)  -> `npx wrangler pages secret put GROQ_API_KEY --project-name=catatanku-id`
 *   - GROQ_VISION_MODEL  (opsional, default qwen/qwen3.8-27b)
 *   - GEMINI_API_KEY     (opsional cadangan)
 *   - GEMINI_MODEL       (opsional, default gemini-2.5-flash)
 *   - FIREBASE_PROJECT_ID (opsional, default catatanku-id)
 */

interface Env {
  GROQ_API_KEY?: string;
  GROQ_VISION_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  FIREBASE_PROJECT_ID?: string;
}

type PagesContext = {
  request: Request;
  env: Env;
};

const DEFAULT_PROJECT_ID = 'catatanku-id';
const DEFAULT_GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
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
/* Prompt, parsing JSON, Groq Vision & Gemini Vision cadangan          */
/* ------------------------------------------------------------------ */

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isReceipt: { type: 'BOOLEAN' },
    txType: { type: 'STRING', enum: ['expense', 'income', 'transfer'] },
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
    'Kamu adalah asisten pencatat keuangan Indonesia. Baca foto struk/nota/bukti transfer mobile banking/e-wallet ini dengan teliti.',
    `Tanggal hari ini: ${today}.`,
    'TUGAS UTAMA: baca SELURUH isi struk baris per baris, bukan hanya totalnya.',
    'Aturan wajib:',
    '- Kembalikan HANYA 1 objek JSON valid tanpa teks tambahan atau markdown.',
    '- Kunci JSON wajib persis:',
    '  {"isReceipt":boolean,"txType":"expense"|"income"|"transfer","merchant":string,"date":"YYYY-MM-DD"|"","currency":"IDR"|"USD"|"SGD"|"MYR"|"JPY"|"EUR","total":number,"subtotal":number,"tax":number,"serviceCharge":number,"discount":number,"paymentMethod":string,"category":string,"confidence":"high"|"medium"|"low","warnings":string[],"items":[{"name":string,"qty":number,"price":number,"category":string}]}',
    '- isReceipt=false jika foto bukan struk/nota/bukti transaksi/mutasi.',
    '- txType: "income" jika foto adalah bukti uang masuk / transfer masuk / dana diterima / top-up masuk / gaji / QRIS masuk; "transfer" jika transfer antar rekening/dompet milik sendiri; default "expense" untuk belanja/pembayaran.',
    '- total = jumlah akhir yang benar-benar dibayar atau diterima (setelah pajak, service, diskon). JANGAN ambil uang tunai yang diberikan atau kembalian.',
    '- Angka Indonesia memakai titik sebagai pemisah ribuan (25.000 = 25000). Kembalikan angka murni tanpa titik/koma ribuan.',
    '- date format YYYY-MM-DD. Jika tahun 2 digit, anggap 20xx. Kosongkan "" jika tidak ada.',
    '- merchant = nama toko/restoran atau nama pengirim/penerima singkat dan rapi (contoh: "Indomaret Sudirman" atau "Transfer dari Budi").',
    `- category WAJIB salah satu dari: ${categories.join(', ')}. Jika txType="income", gunakan kategori pemasukan (mis. Gaji, Bonus, Freelance, Hadiah, Lainnya) jika tersedia.`,
    'ATURAN "items" (SANGAT PENTING — jangan diringkas):',
    '- "items" WAJIB berisi SETIAP baris barang/jasa yang tercetak di struk, urut dari atas ke bawah. Jangan hanya ambil beberapa item, jangan gabungkan beberapa baris jadi satu.',
    '- JANGAN masukkan baris yang bukan barang: total, subtotal, pajak/PPN, service charge, diskon, kembalian, tunai, poin, nomor struk, alamat, ucapan terima kasih.',
    '- Jika baris berbentuk "2 x 5.000", maka qty=2 dan price=10000 (price SELALU total baris, bukan harga satuan).',
    '- Jika baris hanya menampilkan harga satuan tanpa qty, qty=1 dan price=harga yang tercetak.',
    '- Jika satu baris berisi beberapa item sekaligus, pecah menjadi beberapa entri item.',
    '- name = nama barang apa adanya di struk, tanpa harga dan tanpa qty, maksimal 50 karakter.',
    '- price harus angka positif. Jika harga barang tidak tercetak sama sekali, JANGAN dikarang — lewati baris itu.',
    '- Baca sampai item TERAKHIR di struk, sekalipun struknya panjang (boleh lebih dari 30 item).',
    '- Untuk setiap item, isi name, qty, price, dan category dari daftar yang sama.',
    '- Jika struk tidak punya daftar barang (mis. bukti transfer/bukti top-up), kembalikan "items": [].',
    `- paymentMethod: tulis metode bayar/bank yang tertera (QRIS, GoPay, OVO, DANA, ShopeePay, Debit BCA, BRI, Mandiri, Tunai, dll). Dompet pengguna: ${wallets.join(', ') || '-'}.`,
    '- currency default "IDR" kecuali jelas mata uang lain.',
    '- confidence="low" jika foto buram/terpotong/tulisan tangan; tambahkan alasan singkat Bahasa Indonesia di warnings.',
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

function parseAiJsonText(rawText: string): unknown {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const withoutFence = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(withoutFence);
  } catch {
    const start = withoutFence.indexOf('{');
    const end = withoutFence.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(withoutFence.slice(start, end + 1));
    }
    throw new Error('JSON_PARSE_FAILED');
  }
}

async function callGroqVision(
  apiKey: string,
  model: string,
  imageDataUrl: string,
  prompt: string,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; code: string; message: string }> {
  let res: Response;
  try {
    res = await fetch(GROQ_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
        max_tokens: 4096,
      }),
    });
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'AI_UNREACHABLE',
      message: 'Server Groq AI tidak bisa dihubungi.',
    };
  }

  if (!res.ok) {
    const status = res.status === 429 ? 429 : 502;
    return {
      ok: false,
      status,
      code: status === 429 ? 'AI_RATE_LIMITED' : 'AI_FAILED',
      message:
        status === 429
          ? 'Kuota Groq AI sedang penuh, coba sebentar lagi.'
          : 'Groq AI gagal membaca struk, coba lagi.',
    };
  }

  const payload = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const content = payload.choices?.[0]?.message?.content || '';
  try {
    return { ok: true, data: parseAiJsonText(content) };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'AI_BAD_OUTPUT',
      message: 'Hasil Groq AI tidak terbaca, coba foto ulang.',
    };
  }
}

async function callGeminiVision(
  apiKey: string,
  model: string,
  mimeType: string,
  base64Data: string,
  prompt: string,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; code: string; message: string }> {
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let res: Response;
  try {
    res = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64Data } }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
    });
  } catch {
    return { ok: false, status: 502, code: 'AI_UNREACHABLE', message: 'Server AI tidak bisa dihubungi.' };
  }

  if (!res.ok) {
    const status = res.status === 429 ? 429 : 502;
    return {
      ok: false,
      status,
      code: status === 429 ? 'AI_RATE_LIMITED' : 'AI_FAILED',
      message:
        status === 429
          ? 'Kuota AI sedang penuh, coba lagi sebentar lagi.'
          : 'AI gagal membaca struk, coba lagi.',
    };
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  try {
    return { ok: true, data: parseAiJsonText(text) };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'AI_BAD_OUTPUT',
      message: 'Hasil AI tidak terbaca, coba foto ulang.',
    };
  }
}

export const onRequestOptions = async ({ request }: PagesContext): Promise<Response> =>
  new Response(null, { status: 204, headers: corsHeaders(request.headers.get('Origin')) });

export const onRequestPost = async ({ request, env }: PagesContext): Promise<Response> => {
  const origin = request.headers.get('Origin');

  if (!env.GROQ_API_KEY && !env.GEMINI_API_KEY) {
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

  const prompt = buildPrompt(
    categories.length ? categories : ['Makan', 'Transport', 'Jajan', 'Keperluan', 'Game', 'Lainnya'],
    wallets,
    today,
  );
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const normalizedDataUrl = `data:${mimeType};base64,${match[2]}`;

  let lastError: { status: number; code: string; message: string } | null = null;

  if (env.GROQ_API_KEY) {
    const groqModel = (env.GROQ_VISION_MODEL || DEFAULT_GROQ_VISION_MODEL).trim();
    const groqRes = await callGroqVision(env.GROQ_API_KEY, groqModel, normalizedDataUrl, prompt);
    if (groqRes.ok) {
      return json({ ok: true, source: 'ai', provider: 'groq', result: groqRes.data }, 200, origin);
    }
    lastError = groqRes;
  }

  if (env.GEMINI_API_KEY) {
    const geminiModel = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).replace(/[^a-zA-Z0-9.\-]/g, '');
    const geminiRes = await callGeminiVision(env.GEMINI_API_KEY, geminiModel, mimeType, match[2], prompt);
    if (geminiRes.ok) {
      return json({ ok: true, source: 'ai', provider: 'gemini', result: geminiRes.data }, 200, origin);
    }
    lastError = geminiRes;
  }

  return json(
    {
      error: lastError?.code || 'AI_FAILED',
      message: lastError?.message || 'AI gagal membaca struk, coba lagi.',
    },
    lastError?.status || 502,
    origin,
  );
};
