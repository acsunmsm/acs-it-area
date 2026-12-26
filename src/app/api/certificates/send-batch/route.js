import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { supabaseServer } from '@/src/lib/supabase-server';
import { generateCertificatePdf, findTemplateForEvent, isRecognitionCertificate } from '@/src/lib/certificateGenerator';

const templateCache = new Map();

async function getTemplateBuffer(targetCert) {
  try {
    const localTemplate = findTemplateForEvent(targetCert, process.cwd());
    if (localTemplate) return localTemplate;
  } catch (e) {
    // Continuar con Supabase Storage
  }

  const isReco = isRecognitionCertificate(targetCert);
  const defaultFile = isReco ? 'reconocimiento.png' : 'estandar.png';
  const cacheKey = targetCert?.plantilla || defaultFile;

  if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);

  try {
    const bucketsToTry = ['certificados', 'eventos', 'noticias'];
    const p = String(targetCert?.plantilla || '').trim();
    const filesToTry = p
      ? [p, `${p}.png`, `${p}.jpg`, `certificados/${p}`, `certificados/${p}.png`, `plantillas/${p}`, `plantillas/${p}.png`, defaultFile]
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
            templateCache.set(cacheKey, buf);
            return buf;
          }
        } catch (e) {
          // Continuar
        }
      }
    }
  } catch (err) {
    console.warn('No se pudo descargar plantilla desde Supabase Storage:', err.message);
  }

  return null;
}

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

function createTransporter(senderKey = 'events') {
  const host = process.env.CERT_MAIL_HOST || process.env.MAIL_HOST;
  const port = parseInt(process.env.CERT_MAIL_PORT || process.env.MAIL_PORT || '465', 10);

  let user;
  let pass;
  if (senderKey === 'hr') {
    user = process.env.HR_MAIL_USER || process.env.CERT_MAIL_USER || process.env.MAIL_USER;
    pass = process.env.HR_MAIL_PASS || process.env.CERT_MAIL_PASS || process.env.MAIL_PASS;
  } else {
    user = process.env.EVENTS_MAIL_USER || process.env.CERT_MAIL_USER || process.env.MAIL_USER;
    pass = process.env.EVENTS_MAIL_PASS || process.env.CERT_MAIL_PASS || process.env.MAIL_PASS;
  }

  if (!host || !user || !pass) {
    throw new Error('Faltan variables SMTP (MAIL_HOST, MAIL_USER, MAIL_PASS o EVENTS_MAIL_*/HR_MAIL_*) en el servidor.');
  }

  return {
    user,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
      },
    }),
  };
}

export async function POST(request) {
  try {
    const user = await verifyStaffUser(request);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json();
    const { items = [], subjectTemplate, messageTemplate, senderKey = 'events', senderName = '', signatureHtml = '' } = body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'No se recibieron destinatarios.' }, { status: 400 });
    }

    const { user: senderEmail, transporter } = createTransporter(senderKey);
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://acs-unmsm.org/es/verificar';
    const results = [];

    for (const item of items.slice(0, 10)) {
      const email = String(item.email || '').trim();
      const nombre = String(item.nombre || '').trim();
      const evento = String(item.evento || '').trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        results.push({ email, nombre, ok: false, error: 'Correo inválido' });
        continue;
      }

      try {
        // Buscar certificado real en Supabase para obtener id_certificado y datos completos
        let certRecord = null;
        if (item.dni) {
          const { data } = await supabaseServer
            .from('certificados')
            .select('*')
            .eq('documento_identidad', String(item.dni).trim())
            .ilike('evento', `%${evento}%`)
            .limit(1);
          if (data?.length) certRecord = data[0];
        }

        if (!certRecord && nombre) {
          let query = supabaseServer
            .from('certificados')
            .select('*')
            .ilike('nombre_persona', `%${nombre}%`);
          if (evento) query = query.ilike('evento', `%${evento}%`);
          const { data } = await query.limit(1);
          if (data?.length) certRecord = data[0];
        }

        if (!certRecord) {
          results.push({
            email,
            nombre,
            ok: false,
            error: 'No encontrado en la tabla certificados de Supabase',
          });
          continue;
        }

        const templateBuffer = await getTemplateBuffer(certRecord);
        const pdfBytes = await generateCertificatePdf({
          cert: certRecord,
          templateBuffer,
          projectRoot: process.cwd(),
        });

        const certId = certRecord.id_certificado || certRecord.id || '';
        const verifyLink = `${siteUrl.replace(/\/$/, '')}/${encodeURIComponent(certId)}`;
        const finalName = certRecord.nombre_persona || nombre;
        const finalEvent = certRecord.evento || evento || 'nuestro evento';

        const subject = (subjectTemplate || 'Tu certificado de {evento} — ACS UNMSM')
          .replace(/\{nombre\}/gi, finalName)
          .replace(/\{evento\}/gi, finalEvent);

        const defaultMsg =
          `¡Hola ${finalName}!\n\n` +
          `Muchas gracias por participar en ${finalEvent}. Adjuntamos tu certificado oficial en formato PDF.\n\n` +
          `Puedes validar su autenticidad escaneando el código QR del certificado o ingresando directamente a nuestra página web:\n${verifyLink}\n\n` +
          `¡Gracias por ser parte de la comunidad ACS UNMSM Student Chapter!`;

        const textBody = messageTemplate
          ? messageTemplate
              .replace(/\{nombre\}/gi, finalName)
              .replace(/\{evento\}/gi, finalEvent)
              .replace(/\{link\}/gi, verifyLink)
          : defaultMsg;

        const safeFileName = `Certificado_${finalName.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().replace(/\s+/g, '_')}.pdf`;
        const cleanSenderName = String(senderName || '').replace(/["<>]/g, '').trim() || 'ACS UNMSM Student Chapter';

        let htmlBody;
        if (signatureHtml && String(signatureHtml).trim()) {
          const escapedText = textBody
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
            .replace(/\n/g, '<br>');
          htmlBody = `<div style="font-family: Arial, sans-serif; font-size: 14px; color: #1e293b; line-height: 1.5;">${escapedText}<br><br>${signatureHtml}</div>`;
        }

        await transporter.sendMail({
          from: `"${cleanSenderName}" <${senderEmail}>`,
          to: email,
          subject,
          text: textBody,
          ...(htmlBody ? { html: htmlBody } : {}),
          attachments: [
            {
              filename: safeFileName,
              content: Buffer.from(pdfBytes),
              contentType: 'application/pdf',
            },
          ],
        });

        results.push({ email, nombre: finalName, ok: true, id_certificado: certId });
      } catch (err) {
        results.push({ email, nombre, ok: false, error: err.message || 'Error al enviar' });
      }
    }

    return NextResponse.json({ senderEmail, results });
  } catch (error) {
    console.error('Error en send-batch:', error);
    return NextResponse.json(
      { error: error.message || 'Error interno al enviar certificados' },
      { status: 500 }
    );
  }
}
