// Hesap açar ve kurtarma kodunu bir kez döner. Oturumu istemci, aynı şifreyle kendisi açar.
import { admin, checkPassword, clientIp, emailFor, Fail, limit, rpc, serve } from '../_shared/wn.ts';

serve(async (body, req) => {
  if (!await rpc<boolean>('registration_open')) throw new Fail('err_registration_closed');
  const username = (body.username ?? '').trim();
  const error = await rpc<string | null>('username_error', { name: username });
  if (error) throw new Fail(error);
  checkPassword(body.password, body.password2);
  await limit('register', clientIp(req), 40, 3600); // aynı ağdaki bir sınıf kayıt olabilmeli

  const { data, error: failed } = await admin.auth.admin.createUser({
    email: emailFor(username),
    password: body.password,
    email_confirm: true,
    user_metadata: { username },
    app_metadata: { role: 'user' },
  });
  if (failed) {
    // Aynı anda gelen iki kayıttan ikincisi buraya düşer.
    if (await rpc<string | null>('username_error', { name: username })) throw new Fail('err_username_taken');
    throw failed;
  }
  return { code: await rpc<string>('new_recovery_code', { user_id: data.user.id }) };
});
