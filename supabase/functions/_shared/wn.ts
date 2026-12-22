// Edge Function'ların ortak kısmı: yönetici istemcisi, CORS, hata biçimi.
// Beklenen hatalar 200 ile { error: 'i18n_anahtarı' } olarak döner; arayüz bunu WN.t ile gösterir.
import { createClient } from 'npm:@supabase/supabase-js@2';

const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ??
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const emailFor = (username: string) => `${username.toLowerCase()}@users.wordnerd.local`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export class Fail extends Error {}

export function serve(handler: (body: Record<string, string>, req: Request) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return Response.json({ error: 'err_bad_request' }, { status: 405, headers: CORS });
    try {
      const raw = await req.json().catch(() => null);
      const body = Object.fromEntries(
        Object.entries(raw ?? {}).filter(([, v]) => typeof v === 'string' && v.length <= 500),
      ) as Record<string, string>;
      return Response.json(await handler(body, req), { headers: CORS });
    } catch (e) {
      if (e instanceof Fail) return Response.json({ error: e.message }, { headers: CORS });
      console.error(e); // istek gövdesi (şifre) günlüğe yazılmaz
      return Response.json({ error: 'err_server' }, { status: 500, headers: CORS });
    }
  });
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export async function limit(kind: string, key: string, max: number, seconds: number) {
  if (!await rpc<boolean>('take_attempt', { kind, key, max_count: max, window_seconds: seconds })) {
    throw new Fail('err_rate_limit');
  }
}

export const clientIp = (req: Request) =>
  req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'bilinmiyor';

export function checkPassword(password = '', repeat = '') {
  if ([...password].length < 6) throw new Fail('err_password_short');
  if (new TextEncoder().encode(password).length > 72) throw new Fail('err_password_long'); // bcrypt sınırı
  if (password !== repeat) throw new Fail('err_password_match');
}
