// Oturum açmış kullanıcının hesap işlemleri. Hepsi mevcut şifreyi ister; misafir yalnızca ayrılabilir.
import { admin, checkPassword, Fail, limit, rpc, serve } from '../_shared/wn.ts';

serve(async (body, req) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) throw new Fail('err_session');

  const { data: me, error } = await admin.from('profiles').select('role, is_demo').eq('id', user.id).single();
  if (error) throw error;
  if (me.role === 'guest') {
    if (body.action !== 'leave') throw new Fail('msg_guest_only');
    const { error } = await admin.auth.admin.deleteUser(user.id); // çıkan misafir, oyunlarıyla birlikte silinir
    if (error) throw error;
    return { ok: true };
  }
  if (me.is_demo) throw new Fail('err_demo_fixed');

  await limit('account', user.id, 10, 900);
  if (!await rpc<boolean>('password_ok', { user_id: user.id, plain: body.current ?? '' })) {
    throw new Fail('err_current_password');
  }

  switch (body.action) {
    case 'password': {
      checkPassword(body.password, body.password2);
      const { error } = await admin.auth.admin.updateUserById(user.id, { password: body.password });
      if (error) throw error;
      return { ok: true }; // bütün oturumlar kapandı; istemci yeni şifreyle yeniden girer
    }
    case 'username': {
      const failed = await rpc<string | null>('rename_user', { user_id: user.id, new_name: (body.username ?? '').trim() });
      if (failed) throw new Fail(failed);
      return { ok: true };
    }
    case 'recovery':
      return { code: await rpc<string>('new_recovery_code', { user_id: user.id }) };
    case 'delete': {
      if (me.role === 'admin') throw new Fail('err_bad_request');
      const { error } = await admin.auth.admin.deleteUser(user.id); // profil ve bağlı veriler cascade ile silinir
      if (error) throw error;
      return { ok: true };
    }
  }
  throw new Fail('err_bad_request');
});
