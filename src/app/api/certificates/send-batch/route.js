import { NextResponse } from 'next/server';
import { certificateMailer, cleanSignature, mailFailure, validAddress, verifyStaffUser } from '@/src/lib/certificateMail';
import { limitedBody } from '@/src/lib/requestLimits';

export const runtime = 'nodejs';
export const maxDuration = 120;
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

export async function POST(request) {
  try {
    const user = await verifyStaffUser(request, supabaseServer);
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await limitedBody(request, { scope: 'certificate-mail-' + user.id, bytes: 65536, perMinute: 12 });
    if (body instanceof Response) return body;
    const { items = [], subjectTemplate, messageTemplate, senderKey = 'events', senderName = '', signatureHtml = '' } = body || {};

    if (!Array.isArray(items) || !items.length || items.length > 5 || !['events','hr'].includes(senderKey)
      || [subjectTemplate, messageTemplate, senderName, signatureHtml].some(v => v != null && typeof v !== 'string')
      || /[\r\n]/.test(subjectTemplate || '') || /[\r\n]/.test(senderName)
      || items.some(row => !row || typeof row.nombre !== 'string' || !row.nombre.trim() ||
        typeof row.evento !== 'string' || !row.evento.trim() || /[\r\n]/.test(row.nombre + row.evento))) {
      return NextResponse.json({ error: 'Revisa el nombre completo, el evento y el remitente.' }, { status: 400 });
    }

    const transporter = certificateMailer(senderKey);
    const senderEmail = transporter.user;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://acs-unmsm.org/es/verificar';
    const results = [];

    for (const item of items) {
      const email = String(item.email || '').trim();
      const nombre = String(item.nombre || '').trim();
      const evento = String(item.evento || '').trim();

      if (!validAddress(email)) {
        results.push({ email, nombre, ok: false, error: 'Correo inválido' });
        continue;
      }

      let stage = 'lookup';
      try {
        // Buscar certificado real en Supabase para obtener id_certificado y datos completos
        const literal = value => value.replace(/[\\%_]/g, char => '\\' + char);
        let query = supabaseServer.from('certificados').select('*')
          .ilike('nombre_persona', literal(nombre)).ilike('evento', literal(evento));
        if (item.dni) query = query.eq('documento_identidad', String(item.dni).trim());
        const {data, error} = await query.limit(2);
        if (error) throw error;
        const certRecord = data?.length === 1 ? data[0] : null;

        if (!certRecord) {
          results.push({
            email,
            nombre,
            ok: false,
            error: 'No hay una coincidencia única. Revisa nombre, evento y DNI.',
          });
          continue;
        }

        stage = 'template';
        const templateBuffer = await getTemplateBuffer(certRecord);
        if (!templateBuffer) throw new Error('Missing template');
        stage = 'pdf';
        const pdfBytes = await generateCertificatePdf({
          cert: certRecord,
          templateBuffer,
          projectRoot: process.cwd(),
        });

        stage = 'compose';
        const certId = certRecord.id_certificado || certRecord.id || '';
        const verifyLink = `${siteUrl.replace(/\/$/, '')}/${encodeURIComponent(certId)}`;
        const finalName = certRecord.nombre_persona || nombre;
        const finalEvent = certRecord.evento || evento || 'nuestro evento';

        const subject = (subjectTemplate || 'Tu certificado de {evento} — ACS UNMSM')
          .replace(/\{nombre\}/gi, finalName)
          .replace(/\{evento\}/gi, finalEvent).replace(/[\r\n]/g, ' ');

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
            .replace(/\n/g, '<br>');
          htmlBody = `<div style="font-family: Arial, sans-serif; font-size: 14px; color: #1e293b; line-height: 1.5;">${escapedText}<br><br>${cleanSignature(signatureHtml)}</div>`;
        }

        const message = {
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
        };
        stage = 'smtp';
        await transporter.sendMail(message);

        results.push({ email, nombre: finalName, ok: true, id_certificado: certId });
      } catch (error) {
        console.error('certificate-mail', {
          stage, senderKey,
          code: /^[A-Z0-9_]{2,32}$/.test(error?.code) ? error.code : 'UNKNOWN',
          status: Number.isInteger(error?.responseCode) ? error.responseCode : undefined,
        });
        results.push({ email, nombre, ok: false, error: mailFailure(stage, error) });
      }
    }

    const sent = results.filter(row => row.ok).length;
    let historySaved = false;
    try {
      const { error } = await supabaseServer.from('certificados_envios').insert({
        evento: [...new Set(items.map(row => row.evento.trim()))].join(', '),
        remitente: senderEmail, enviado_por: user.email,
        total_enviados: sent, total_fallidos: results.length - sent,
      });
      historySaved = !error;
    } catch { /* Un fallo del historial no debe provocar un reenvío. */ }
    return NextResponse.json({ results, historySaved });
  } catch (error) {
    console.error('Error en send-batch:', error.code || error.name);
    return NextResponse.json(
      { error: 'No se pudo iniciar el envío. Revisa la configuración del servidor.' },
      { status: 500 }
    );
  }
}
