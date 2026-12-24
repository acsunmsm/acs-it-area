import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName } from 'pdf-lib';
import sharp from 'sharp';
import { generateCertificatePdf } from '../src/lib/certificateGenerator.js';

for (const cargo of [null, 'Presidenta']) {
  test('PDF con fondo y Niconne para ' + (cargo ? 'reconocimiento' : 'asistencia'), async () => {
    const templateBuffer = await sharp({
      create: { width: 2000, height: 1414, channels: 3, background: '#ffffff' },
    }).png().toBuffer();
    const bytes = await generateCertificatePdf({
      cert: { nombre_persona: 'María Núñez', evento: 'Química', horas: 2, cargo, id_certificado: 'TEST' },
      templateBuffer,
    });
    const pdf = await PDFDocument.load(bytes);
    const page = pdf.getPage(0);
    assert.deepEqual(page.getSize(), { width: 2000, height: 1414 });
    const resources = page.node.Resources();
    assert.ok(resources.lookup(PDFName.of('XObject')).keys().length);
    const fonts = resources.lookup(PDFName.of('Font'));
    const names = fonts.keys().map(key => fonts.lookup(key).get(PDFName.of('BaseFont')).toString());
    assert.ok(names.some(name => name.includes('Niconne')));
  });
}
