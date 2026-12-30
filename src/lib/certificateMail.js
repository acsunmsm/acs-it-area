import nodemailer from 'nodemailer';
import sanitizeHtml from 'sanitize-html';

export async function verifyStaffUser(request, db) {
  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return null;
  const {data, error} = await db.auth.getUser(token);
  const user = data?.user;
  return !error && user?.id && ['admin','organizer'].includes(user.app_metadata?.chapter_role) ? user : null;
}

export function validAddress(value) {
  return typeof value === 'string' && value.length <= 254 &&
    /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
}

export function cleanSignature(value) {
  return sanitizeHtml(value, {
    allowedTags: ['b','strong','em','i','p','br','div','span','a','table','tbody','tr','td','img'],
    allowedAttributes: {a:['href'],img:['src','alt','width','height']},
    allowedSchemes: ['https','mailto'], allowProtocolRelative: false,
    exclusiveFilter: frame => frame.tag === 'img' && !/^https:\/\/(www\.)?acs-unmsm\.org\//i.test(frame.attribs.src || ''),
  });
}

export function mailFailure(stage, error) {
  const messages = {
    lookup: 'Falló la consulta del certificado en Supabase.',
    template: 'No se pudo cargar la plantilla del certificado.',
    pdf: 'No se pudo generar el PDF del certificado.',
    compose: 'No se pudo preparar el mensaje o su adjunto.',
  };
  if (messages[stage]) return messages[stage] + ' No se inició el envío.';
  const code = error?.code;
  const status = Number(error?.responseCode);
  const suffix = Number.isInteger(status) && status >= 400 && status < 600 ? ' (SMTP ' + status + ')' : '';
  if (code === 'EAUTH') return 'El servidor rechazó la autenticación del remitente' + suffix + '.';
  if (error?.command === 'RCPT TO') return 'El servidor rechazó el destinatario' + suffix + '. Revisa el correo.';
  if (error?.command === 'MAIL FROM') return 'El servidor rechazó el remitente' + suffix + '.';
  if (suffix) return 'El servidor rechazó el mensaje' + suffix + '.';
  if (['EDNS','ETLS','ECONNECTION'].includes(code) || error?.command === 'CONN') {
    return 'No se pudo establecer la conexión SMTP. Revisa el servidor de correo.';
  }
  return 'No se pudo confirmar el envío. Revisa el historial de entregas antes de reintentar.';
}

export function certificateMailer(senderKey, env = process.env) {
  if (!['hr', 'events'].includes(senderKey)) throw new Error('Invalid sender');
  const prefix = senderKey === 'hr' ? 'HR' : 'EVENTS';
  const user = env[prefix + '_MAIL_USER'];
  if (!validAddress(user)) throw new Error('Invalid sender');
  const host = env.CERT_MAIL_HOST || env.MAIL_HOST;
  const port = Number(env.CERT_MAIL_PORT || env.MAIL_PORT || 465);
  const pass = env[prefix + '_MAIL_PASS'];
  if (!host || !pass || ![465,587].includes(port)) {
    throw new Error('Invalid SMTP settings');
  }
  const transport = nodemailer.createTransport({
    host, port, secure:port === 465, requireTLS:true, auth:{user,pass},
    tls:{rejectUnauthorized:true, minVersion:'TLSv1.2'},
    disableFileAccess:true, disableUrlAccess:true,
    connectionTimeout:8000, greetingTimeout:8000, socketTimeout:15000,
  });
  return {user, sendMail: message => transport.sendMail(message)};
}
