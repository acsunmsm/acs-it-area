import { NextResponse } from 'next/server';
import { supabaseServer } from '@/src/lib/supabase-server';
import { findCertificatesByDni, isCertificatePdfEnabled } from '@/src/lib/certificates';
import { generateCertificatePdf, findTemplateForEvent, isRecognitionCertificate } from '@/src/lib/certificateGenerator';

// Caché en memoria por clave de plantilla para evitar re-descargar de Supabase en cada petición
const templateCache = new Map();

async function getTemplateBuffer(targetCert) {
  // 1. Intentar leer desde el disco local primero (por ejemplo en entorno local)
  try {
    const localTemplate = findTemplateForEvent(targetCert, process.cwd());
    if (localTemplate) return localTemplate;
  } catch (e) {
    // Continuar con Supabase Storage
  }

  const isReco = isRecognitionCertificate(targetCert);
  const defaultFile = isReco ? 'reconocimiento.png' : 'estandar.png';
  const cacheKey = targetCert?.plantilla || defaultFile;

  // 2. Si ya está en la memoria caché del servidor, reutilizarla inmediatamente
  const cached = templateCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.buffer;

  // 3. Descargar desde Supabase Storage (en producción / Vercel sin exponer firmas en Git)
  try {
    const bucketsToTry = ['certificados', 'eventos', 'noticias'];
    const p = String(targetCert?.plantilla || '').trim();
    const filesToTry = p
      ? [
          p,
          `${p}.png`,
          `${p}.jpg`,
          `certificados/${p}`,
          `certificados/${p}.png`,
          `plantillas/${p}`,
          `plantillas/${p}.png`,
          defaultFile,
        ]
      : isReco
        ? ['reconocimiento.png', 'certificados/reconocimiento.png', 'plantillas/reconocimiento.png']
        : ['estandar.png', 'estandar.jpg', 'estandar', 'certificados/estandar.png', 'plantillas/estandar.png'];

    for (const bucket of bucketsToTry) {
      for (const filePath of filesToTry) {
        try {
          const { data, error } = await supabaseServer.storage.from(bucket).download(filePath);
          if (!error && data) {
            const arrayBuffer = await data.arrayBuffer();
            const buf = Buffer.from(arrayBuffer);
            buf.matchedName = filePath.split('/').pop() || defaultFile;
            if (templateCache.size >= 20) templateCache.delete(templateCache.keys().next().value);
            templateCache.set(cacheKey, { buffer: buf, expires: Date.now() + 300000 });
            return buf;
          }
        } catch (e) {
          // Continuar con el siguiente intento
        }
      }
    }
  } catch (err) {
    console.warn('⚠️ No se pudo descargar la plantilla desde Supabase Storage:', err.message);
  }

  return null;
}

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const cleanId = decodeURIComponent(id || '').trim();

    if (!cleanId) {
      return NextResponse.json({ error: 'Identificador no proporcionado' }, { status: 400 });
    }

    // Obtener los certificados correspondientes (por DNI o por id_certificado)
    const certificados = await findCertificatesByDni(supabaseServer, cleanId);

    if (!certificados || certificados.length === 0) {
      return NextResponse.json({ error: 'Certificado no encontrado' }, { status: 404 });
    }

    // Si viene un parámetro ?cert_id=... en la URL, seleccionar ese específico
    const { searchParams } = new URL(request.url);
    const specificCertId = searchParams.get('cert_id');

    let targetCert = certificados[0];
    if (specificCertId) {
      const match = certificados.find((c) => String(c.id_certificado) === specificCertId);
      if (!match) return NextResponse.json({ error: 'Certificado no encontrado' }, { status: 404 });
      targetCert = match;
    }

    // Validar si el certificado tiene la generación en PDF habilitada
    if (!isCertificatePdfEnabled(targetCert)) {
      return NextResponse.json(
        { error: 'La descarga de este certificado en formato PDF aún no está habilitada.' },
        { status: 403 }
      );
    }

    // Obtener la plantilla oficial (desde disco local o desde Supabase Storage)
    const templateBuffer = await getTemplateBuffer(targetCert);

    // Generar el PDF
    const pdfBytes = await generateCertificatePdf({
      cert: targetCert,
      templateBuffer,
      projectRoot: process.cwd(),
    });

    const sanitizePart = (text = '', maxLen = 50) =>
      String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_\- ]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, maxLen)
        .replace(/_+$/, '');

    const formatShortDate = (raw = '') => {
      const str = String(raw || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      if (!str) return '';

      // 1. ISO YYYY-MM-DD
      const iso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (iso) {
        return `${iso[3].padStart(2, '0')}-${iso[2].padStart(2, '0')}-${iso[1].slice(-2)}`;
      }

      // 2. DD/MM/YYYY or DD-MM-YY
      const dmy = str.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
      if (dmy) {
        return `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3].slice(-2)}`;
      }

      // 3. "día 01 de octubre de 2026"
      const months = {
        enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
        julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10', noviembre: '11', diciembre: '12',
        january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
        july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
      };
      const textMatch = str.match(/(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+|del\s+)?(\d{2,4})/);
      if (textMatch && months[textMatch[2]]) {
        return `${textMatch[1].padStart(2, '0')}-${months[textMatch[2]]}-${textMatch[3].slice(-2)}`;
      }

      return sanitizePart(raw, 20);
    };

    const rawAreaClean = String(targetCert.area || '')
      .replace(/^asistencia\s+(?:a\s+la\s+|al\s+|a\s+|en\s+)?/i, '')
      .trim();

    const rawType = isRecognitionCertificate(targetCert)
      ? 'Reconocimiento'
      : rawAreaClean || targetCert.tipo || 'Certificado';

    const safeType = sanitizePart(rawType, 25) || 'Certificado';
    const safeName = sanitizePart(targetCert.nombre_persona || 'Participante', 50) || 'Participante';
    const safeDate = formatShortDate(targetCert.fecha || targetCert.periodo || '');

    const fileName = safeDate
      ? `${safeType}-${safeName}-${safeDate}.pdf`
      : `${safeType}-${safeName}.pdf`;

    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error generando certificado en API:', error);
    return NextResponse.json(
      { error: 'Error al generar el certificado en PDF' },
      { status: 500 }
    );
  }
}

