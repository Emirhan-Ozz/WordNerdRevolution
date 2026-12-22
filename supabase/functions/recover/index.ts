// Kurtarma koduyla yeni şifre belirler ve kodu yeniler. Hesabın bütün oturumları kapanır.
import { admin, checkPassword, clientIp, Fail, limit, rpc, serve } from '../_shared/wn.ts';

serve(async (body, req) => {
  checkPassword(body.password, body.password2);
  await limit('recover-ip', clientIp(req), 60, 900);
  const found = await rpc<{ user_id?: string; error?: string }>('check_recovery', {
    name: body.username ?? '',
    code: body.code ?? '',
  });
  if (!found.user_id) throw new Fail(found.error ?? 'err_reset_invalid');

  const { error } = await admin.auth.admin.updateUserById(found.user_id, { password: body.password });
  if (error) throw error;
  return { code: await rpc<string>('new_recovery_code', { user_id: found.user_id }) };
});
