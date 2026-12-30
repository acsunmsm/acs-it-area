import nodemailer from 'nodemailer';
import {generateKeyPairSync,verify} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStaffUser, certificateMailer, cleanSignature, mailFailure, validAddress} from '../src/lib/certificateMail.js';

test('El servicio firma el destinatario, modo y PDF, sin reintentar una entrega incierta', async t => {
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const env={VERCEL_ENV:'production', HR_MAIL_USER:'hr@example.org'};
  assert.throws(()=>certificateMailer('hr',env));
  env.CERT_RELAY_PRIVATE_KEY=privateKey.export({type:'pkcs8',format:'der'}).toString('base64');
  const mailer=certificateMailer('hr',env);
  const jobs=[];
  t.mock.method(globalThis,'fetch',async (url,{headers,body,redirect})=>{
    assert.equal(url,'https://mail.acs-unmsm.org/acs-certificates-v1.php');
    assert.equal(redirect,'error');
    const signature=Buffer.from(headers['X-ACS-Signature'],'base64');
    assert.ok(verify('sha256',Buffer.from(body),publicKey,signature));
    const job=JSON.parse(body);
    assert.equal(job.from,mailer.user);
    assert.equal(job.to,'test@example.org');
    assert.match(Buffer.from(job.mime,'base64').toString(),/application\/pdf/);
    jobs.push(job);
    return Response.json({result:'checked'});
  });
  const message={from:mailer.user,to:'test@example.org',text:'Test',attachments:[{filename:'test.pdf',content:Buffer.from('test')}]};
  await mailer.check(message);
  await assert.rejects(mailer.sendMail(message),{code:'EUNKNOWN'});
  assert.deepEqual(jobs.map(j=>j.mode),['check','send']);
  assert.notEqual(jobs[0].id,jobs[1].id);
});

test('Distingue errores previos, rechazo SMTP y entrega incierta sin filtrar datos', () => {
  for (const stage of ['lookup','template','pdf','compose']) {
    assert.match(mailFailure(stage, new Error('privado')), /No se inició/);
  }
  assert.match(mailFailure('smtp',{command:'RCPT TO', responseCode:550}), /destinatario.*550/);
  assert.match(mailFailure('smtp',{code:'EAUTH'}), /autenticación/);
  const timeout = mailFailure('smtp',{code:'ETIMEDOUT',command:'DATA',message:'privado'});
  assert.match(timeout,/antes de reintentar/);
  assert.doesNotMatch(timeout,/privado/);
});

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
