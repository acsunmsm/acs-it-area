import { NextResponse } from 'next/server';
import { supabaseServer } from '@/src/lib/supabase-server';

import { verifyStaffUser } from '@/src/lib/certificateMail';

export async function GET(request) {
  try {
    const user = await verifyStaffUser(request, supabaseServer);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { data, error } = await supabaseServer
      .from('certificados_envios')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ history: [], tableMissing: error.code === '42P01', error: 'Historial no disponible' });
    }

    return NextResponse.json({ history: data || [] });
  } catch {
    return NextResponse.json({ error: 'Historial no disponible' }, { status: 500 });
  }
}
