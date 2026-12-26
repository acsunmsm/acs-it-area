import { NextResponse } from 'next/server';
import { supabaseServer } from '@/src/lib/supabase-server';

async function verifyStaffUser(request) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const { data, error } = await supabaseServer.auth.getUser(token);
  if (error || !data?.user) return null;

  const role = data.user.app_metadata?.chapter_role;
  if (!['admin', 'organizer'].includes(role)) return null;
  return data.user;
}

export async function GET(request) {
  try {
    const user = await verifyStaffUser(request);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { data, error } = await supabaseServer
      .from('certificados_envios')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ history: [], tableMissing: error.code === '42P01', error: error.message });
    }

    return NextResponse.json({ history: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await verifyStaffUser(request);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json();
    const { evento, remitente, total_enviados, total_fallidos } = body || {};

    const { data, error } = await supabaseServer
      .from('certificados_envios')
      .insert([
        {
          evento: evento || 'Varios eventos',
          remitente: remitente || process.env.CERT_MAIL_USER || process.env.MAIL_USER || 'cpanel',
          total_enviados: Number(total_enviados) || 0,
          total_fallidos: Number(total_fallidos) || 0,
          enviado_por: user.email || '',
        },
      ])
      .select();

    if (error) {
      return NextResponse.json({ saved: false, error: error.message }, { status: 200 });
    }

    return NextResponse.json({ saved: true, record: data?.[0] || null });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
