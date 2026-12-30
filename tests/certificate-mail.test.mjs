import nodemailer from 'nodemailer';
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStaffUser, certificateMailer, cleanSignature, validAddress} from '../src/lib/certificateMail.js';

test('Solo roles asignados por el servidor y sesiones válidas', async () => {
  const req = new Request('https://example.org', {headers:{authorization:'Bearer test'}});
  for (const role of ['admin','organizer','guest',null]) {
    const user = {id:'1', app_metadata:{chapter_role:role}, user_metadata:{chapter_role:'admin'}};
    const db = {auth:{getUser:async () => ({data:{user}})}};
    assert.equal(Boolean(await verifyStaffUser(req, db)), ['admin','organizer'].includes(role));
  }
  assert.equal(await verifyStaffUser(new Request(req.url), {}), null);
  assert.equal(await verifyStaffUser(req, {auth:{getUser:async()=>({error:true})}}), null);
});

test('Destino único y firma sin scripts ni imágenes externas', () => {
  assert.equal(validAddress('a@example.org,b@example.org'),false);
  assert.equal(validAddress('a@example.org'),true);
  assert.equal(cleanSignature('<b>ACS</b><script>bad()</script><img src="https://example.org/x">'),'<b>ACS</b>');
});

test('SMTP separa las credenciales y exige TLS para ambos remitentes', t => {
  const env = {MAIL_HOST:'mail.example.org', EVENTS_MAIL_USER:'events@example.org',
    EVENTS_MAIL_PASS:'events-test', HR_MAIL_USER:'hr@example.org', HR_MAIL_PASS:'hr-test'};
  const mock = t.mock.method(nodemailer, 'createTransport', () => ({}));
  for (const [key,port] of [['events',465],['hr',587]]) {
    const sender = certificateMailer(key, {...env, MAIL_PORT:port});
    const [options] = mock.mock.calls.at(-1).arguments;
    assert.equal(sender.user, key + '@example.org');
    assert.deepEqual(options.auth, {user:sender.user, pass:key + '-test'});
    assert.equal(options.secure, port === 465);
    assert.equal(options.requireTLS, true);
    assert.equal(options.tls.rejectUnauthorized, true);
  }
  assert.throws(() => certificateMailer('other',env));
  assert.throws(() => certificateMailer('hr',{...env,HR_MAIL_PASS:''}));
  assert.throws(() => certificateMailer('events',{...env,MAIL_PORT:25}));
});
