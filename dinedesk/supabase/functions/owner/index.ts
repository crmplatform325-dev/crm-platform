// Creates and deletes restaurant logins. The service key stays on the server.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });
const check = (r: any) => { if (r.error) throw r.error; return r.data; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const user = check(await db.auth.getUser(token)).user;
    if (!check(await db.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle())) throw new Error('Not allowed');
    const body = await req.json();

    if (body.action === 'create') {
      const { name, email, password, phone, plan, fee, paid_until } = body;
      if (!name || !email || !paid_until || String(password).length < 8) throw new Error('Name, email, date and an 8+ character password are required');
      const login = check(await db.auth.admin.createUser({ email, password, email_confirm: true })).user;
      let rid;
      try {
        rid = check(await db.from('restaurants').insert({ name, email, phone, plan, fee, paid_until }).select('id').single()).id;
        check(await db.from('members').insert({ user_id: login.id, restaurant_id: rid }));
      } catch (e) {
        if (rid) await db.from('restaurants').delete().eq('id', rid);
        await db.auth.admin.deleteUser(login.id);
        throw e;
      }
    } else if (body.action === 'delete') {
      const members = check(await db.from('members').select('user_id').eq('restaurant_id', body.id));
      check(await db.from('restaurants').delete().eq('id', body.id));
      for (const m of members) {
        const isOwner = check(await db.from('platform_owners').select('user_id').eq('user_id', m.user_id).maybeSingle());
        if (!isOwner) check(await db.auth.admin.deleteUser(m.user_id));
      }
    } else throw new Error('Unknown action');
    return reply({ ok: true });
  } catch (e) {
    return reply({ error: (e as Error).message });
  }
});
