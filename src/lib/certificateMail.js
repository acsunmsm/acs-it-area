import nodemailer from 'nodemailer';
import sanitizeHtml from 'sanitize-html';
import { createHash } from 'node:crypto';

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

export function certificateMailer(senderKey, env = process.env) {
  const prefix = senderKey === 'hr' ? 'HR' : 'EVENTS';
  const user = env[prefix + '_MAIL_USER'] || env.CERT_MAIL_USER || env.MAIL_USER;
  if (!validAddress(user)) throw new Error('Invalid sender');
  if (env.CERT_MAIL_PROVIDER === 'resend') {
    if (!env.RESEND_API_KEY) throw new Error('Missing provider key');
    return {user, async sendMail(message) {
      const attachment = message.attachments[0];
      const key = createHash('sha256').update(JSON.stringify([message.from,message.to,message.subject,message.text,message.html,message.certId])).digest('hex');
      const response = await fetch('https://api.resend.com/emails', {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer ' + env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
        body: JSON.stringify({
          from:message.from, to:[message.to], subject:message.subject, text:message.text, html:message.html,
          attachments:[{filename:attachment.filename,content:attachment.content.toString('base64')}],
        }),
      });
      if (!response.ok || !(await response.json()).id) throw new Error('Mail delivery rejected');
    }};
  }
  const host = env.CERT_MAIL_HOST || env.MAIL_HOST;
  const port = Number(env.CERT_MAIL_PORT || env.MAIL_PORT || 465);
  const pass = env[prefix + '_MAIL_PASS'] || env.CERT_MAIL_PASS || env.MAIL_PASS;
  if ((env.CERT_MAIL_PROVIDER && env.CERT_MAIL_PROVIDER !== 'smtp') || !host || !pass || ![465,587].includes(port)) {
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
