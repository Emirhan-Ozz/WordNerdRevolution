// Misafir hesabı açar. Şifre rastgeledir ve yalnızca istemcinin oturum açması için bir kez döner.
import { admin, clientIp, emailFor, Fail, limit, rpc, serve } from '../_shared/wn.ts';

serve(async (_body, req) => {
  await limit('guest', clientIp(req), 60, 3600); // aynı ağdaki bir sınıf girebilmeli
  const password = crypto.randomUUID();
  for (let i = 0; i < 3; i++) { // aynı adı iki kişi aynı anda alırsa yeniden dene
    const username = await rpc<string | null>('free_guest_name');
    if (!username) break;
    const { error } = await admin.auth.admin.createUser({
      email: emailFor(username),
      password,
      email_confirm: true,
      user_metadata: { username },
      app_metadata: { role: 'guest' },
    });
    if (!error) return { username, password };
    console.error(error);
  }
  throw new Fail('err_server');
});
