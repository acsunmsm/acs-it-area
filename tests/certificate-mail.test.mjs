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

test('El proveedor HTTPS recibe el PDF y una clave estable al reintentar', async t => {
  const sender=certificateMailer('events',{CERT_MAIL_PROVIDER:'resend',EVENTS_MAIL_USER:'test@example.org',RESEND_API_KEY:'test'});
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    calls.push(options);
    return Response.json({id:'accepted'});
  });
  const message={certId:'test',from:sender.user,to:'recipient@example.org',subject:'ACS',text:'Hola',attachments:[{filename:'test.pdf',content:Buffer.from('PDF')}]};
  await sender.sendMail(message);
  await sender.sendMail(message);
  assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
  assert.equal(JSON.parse(calls[0].body).attachments[0].content,'UERG');
});
