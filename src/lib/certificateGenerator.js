import { createHash } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';

// Cachés en memoria del proceso para evitar lecturas de disco y re-compresión de PNG/fuentes en cada descarga
const fontBytesCache = new Map();
const baseTemplatePdfCache = new Map();
const MAX_TEMPLATE_CACHE_ENTRIES = 20;

function setBoundedCache(cache, key, value, maxEntries = MAX_TEMPLATE_CACHE_ENTRIES) {
  if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

/**
 * Convierte un color hexadecimal '#RRGGBB' a componentes rgb(r, g, b) de pdf-lib (0 a 1).
 */
export function hexToRgb(hex = '#0b1b2b') {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Divide un texto en líneas centradas sin cortar palabras según un ancho máximo.
 */
export function wrapTextIntoLines(text, font, fontSize, maxWidth) {
  if (!text || !font) return [];
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const testWidth = font.widthOfTextAtSize(testLine, fontSize);
    if (testWidth > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

/**
 * Corrige automáticamente textos con problemas de codificación (mojibake)
 * habituales en importaciones de Excel / CSV mal interpretados como ANSI / Latin-1.
 * Ejemplo: "VinculaciÃ³n" -> "Vinculación", "A³" -> "ó", "Ã¡" -> "á"
 */
export function fixMojibake(text) {
  if (!text || typeof text !== 'string') return text || '';

  let fixed = text;

  // Intento de decodificación por buffer si contiene secuencias multibyte corrompidas
  try {
    if (/[\u00C0-\u00FF]/.test(fixed) && /Ã|Â|â/.test(fixed)) {
      const decoded = Buffer.from(fixed, 'latin1').toString('utf8');
      if (decoded && !decoded.includes('\uFFFD')) {
        fixed = decoded;
      }
    }
  } catch (e) {
    // Si falla la conversión por buffer, continuar con los reemplazos directos
  }

  // Reemplazo de combinaciones clásicas de mojibake en español
  fixed = fixed
    .replace(/Ã¡/g, 'á')
    .replace(/Ã©/g, 'é')
    .replace(/Ã­/g, 'í')
    .replace(/Ã³/g, 'ó')
    .replace(/Ãº/g, 'ú')
    .replace(/Ã±/g, 'ñ')
    .replace(/Ã/g, 'Á')
    .replace(/Ã‰/g, 'É')
    .replace(/Ã/g, 'Í')
    .replace(/Ã“/g, 'Ó')
    .replace(/Ãš/g, 'Ú')
    .replace(/Ã‘/g, 'Ñ')
    .replace(/Ã¼/g, 'ü')
    .replace(/Ãœ/g, 'Ü')
    .replace(/A³|a³/g, 'ó')
    .replace(/A¡|a¡/g, 'á')
    .replace(/A©|a©/g, 'é')
    .replace(/A±|a±/g, 'ñ')
    .replace(/Aº|aº/g, 'ú')
    .replace(/Â°/g, '°');

  return fixed.trim();
}

/**
 * Configuración por defecto para el estampado de datos sobre la plantilla.
 */
export const DEFAULT_CERTIFICATE_CONFIG = {
  // Dimensiones base si no se proporciona plantilla (A4 horizontal: 842 x 595 pt)
  defaultWidth: 842,
  defaultHeight: 595,

  // Base URL para el QR
  baseUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://acs-unmsm.org/es/verificar',

  // Configuración estándar (para seminarios, webinars y talleres)
  name: {
    yPercent: 49,          // 49% desde la parte inferior
    fontSize: 32,
    colorHex: '#0b1b2b',   // Azul oscuro institucional
    fontFamily: 'bold',
  },

  event: {
    enabled: true,
    yPercent: 37,
    fontSize: 16,
    colorHex: '#334155',
    fontFamily: 'medium',
    maxWidthPercent: 75,
  },

  date: {
    enabled: true,
    yPercent: 25,
    fontSize: 13,
    colorHex: '#64748b',
    fontFamily: 'regular',
  },

  qr: {
    xPercent: 82,          // Esquina inferior derecha
    yPercent: 9,
    sizePercent: 14,
  },

  codeText: {
    enabled: true,
    xPercent: 82,
    yPercent: 5.5,
    fontSize: 8.5,
    colorHex: '#475569',
    fontFamily: 'regular',
  },

  // Configuración exclusiva para certificados de reconocimiento a miembros del capítulo
  reconocimiento: {
    enabled: true,
    // Nombre del participante en Niconne
    name: {
      fontSize: 76,
      scaleWithCanvas: true, // Escala proporcionalmente si la plantilla es 2000x1414
      colorHex: '#412BFD',   // Color primario del sitio web
      fontFamily: 'niconne',
      y: 705,
    },
    // Párrafo de mérito en fuente Garamond (estilo elegante coincidente con Advisor / Presidente)
    paragraph: {
      fontSize: 16.5,
      colorHex: '#1e293b',
      fontFamily: 'garamond',
      y: 565,
      lineHeight: 56,
      maxWidth: 1480,
    },
    // Recuadro blanco para tapar completamente las líneas negras del marco superior derecho (2000x1414)
    // y QR más pequeño centrado dentro de esa área
    qrCover: {
      x: 1480,
      y: 873,
      width: 362,
      height: 362,
    },
    qr: {
      x: 1617,
      y: 1031,
      size: 235,
    },
    // Cuadro blanco que borra con precisión milimétrica solo el texto con corchetes [cargo], [area], [fecha]
    // ajustado estrictamente al área de texto para no tapar firmas ni bordes (x: [300, 1700], y: [456, 602])
    eraser: {
      x: 300,
      y: 456,
      width: 1400,
      height: 146,
    },
  },
};

/**
 * Normaliza el nombre de un evento para buscar archivos de plantilla.
 */
export function slugifyEventName(name = '') {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .trim();
}

/**
 * Determina si un certificado corresponde al tipo "Reconocimiento".
 */
export function isRecognitionCertificate(cert = {}, templateName = '') {
  if (!cert) return false;
  if (cert.isRecognition === true) return true;

  const typeStr = String(cert.tipo || '').toLowerCase();
  const areaStr = String(cert.area || '').toLowerCase();
  const eventStr = String(cert.evento || '').toLowerCase();
  const tName = String(templateName || '').toLowerCase();
  const certPlantilla = String(cert.plantilla || '').toLowerCase();

  // Si tiene asignada columna miembro, cargo o periodo
  if (cert.miembro || cert.cargo || cert.periodo) return true;

  if (/reconocimiento|directiva|miembro/i.test(typeStr)) return true;
  if (/reconocimiento/i.test(areaStr)) return true;
  if (/reconocimiento/i.test(eventStr)) return true;
  if (/reconocimiento|prueba/i.test(tName)) return true;
  if (/reconocimiento|prueba/i.test(certPlantilla)) return true;

  return false;
}

/**
 * Busca de forma inteligente la plantilla que corresponde al evento.
 */
export function findTemplateForEvent(eventOrCert = '', projectRoot = process.cwd()) {
  const searchDirs = [
    path.join(/*turbopackIgnore: true*/ projectRoot, 'certificados_plantillas'),
    path.join(/*turbopackIgnore: true*/ projectRoot, 'public', 'certificados', 'plantillas'),
    path.join(/*turbopackIgnore: true*/ projectRoot, 'public', 'certificados'),
  ];

  let eventName = '';
  let forcedPlantilla = '';
  let isReco = false;

  if (typeof eventOrCert === 'object' && eventOrCert !== null) {
    eventName = eventOrCert.evento || eventOrCert.nombre_evento || '';
    forcedPlantilla = eventOrCert.plantilla || '';
    isReco = isRecognitionCertificate(eventOrCert);
  } else {
    eventName = String(eventOrCert || '');
    isReco = isRecognitionCertificate({ evento: eventName });
  }

  const fullSlug = slugifyEventName(eventName);
  const firstWord = fullSlug.split('-')[0];

  for (const dir of searchDirs) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) continue;

    // 0. Plantilla explícita si se indicó
    if (forcedPlantilla) {
      for (const ext of ['', '.png', '.jpg', '.jpeg']) {
        const full = path.join(/*turbopackIgnore: true*/ dir, `${forcedPlantilla}${ext}`);
        if (fs.existsSync(/*turbopackIgnore: true*/ full)) {
          const buf = fs.readFileSync(/*turbopackIgnore: true*/ full);
          buf.matchedName = path.basename(full);
          return buf;
        }
      }
    }

    // 1. Si es de reconocimiento, preferir reconocimiento.png o prueba.png
    if (isReco) {
      for (const recoName of ['reconocimiento.png', 'reconocimiento.jpg', 'prueba.png', 'prueba.jpg']) {
        const full = path.join(/*turbopackIgnore: true*/ dir, recoName);
        if (fs.existsSync(/*turbopackIgnore: true*/ full)) {
          const buf = fs.readFileSync(/*turbopackIgnore: true*/ full);
          buf.matchedName = path.basename(full);
          return buf;
        }
      }
    }

    // 2. Coincidencia por slug completo: ej. nanotecnologia-aplicada.png
    if (fullSlug) {
      for (const ext of ['png', 'jpg', 'jpeg']) {
        const full = path.join(/*turbopackIgnore: true*/ dir, `${fullSlug}.${ext}`);
        if (fs.existsSync(/*turbopackIgnore: true*/ full)) {
          const buf = fs.readFileSync(/*turbopackIgnore: true*/ full);
          buf.matchedName = path.basename(full);
          return buf;
        }
      }
    }

    // 3. Coincidencia por primera palabra clave: ej. polimeros.png
    if (firstWord && firstWord.length > 3) {
      for (const ext of ['png', 'jpg', 'jpeg']) {
        const keyp = path.join(/*turbopackIgnore: true*/ dir, `${firstWord}.${ext}`);
        if (fs.existsSync(/*turbopackIgnore: true*/ keyp)) {
          const buf = fs.readFileSync(/*turbopackIgnore: true*/ keyp);
          buf.matchedName = path.basename(keyp);
          return buf;
        }
      }
    }

    // 4. Búsqueda por coincidencia parcial en nombres de archivo
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ dir);
      for (const file of files) {
        const lower = file.toLowerCase();
        if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
          if (firstWord && firstWord.length > 3 && lower.includes(firstWord)) {
            const buf = fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, file));
            buf.matchedName = file;
            return buf;
          }
        }
      }
    } catch (e) {
      // Ignorar errores de lectura
    }

    // 5. Plantilla general por defecto
    const defaultNames = isReco
      ? ['reconocimiento.png', 'reconocimiento.jpg', 'plantilla.png', 'plantilla.jpg', 'template.png']
      : ['estandar.png', 'estandar.jpg', 'plantilla.png', 'plantilla.jpg', 'template.png'];
    for (const defName of defaultNames) {
      const defPath = path.join(/*turbopackIgnore: true*/ dir, defName);
      if (fs.existsSync(/*turbopackIgnore: true*/ defPath)) {
        const buf = fs.readFileSync(/*turbopackIgnore: true*/ defPath);
        buf.matchedName = defName;
        return buf;
      }
    }
  }

  return null;
}

/**
 * Dibuja un fondo predeterminado elegante en caso de que no haya plantilla PNG/JPG subida.
 */
function drawFallbackDesign(page, width, height, fonts) {
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.98, 0.98, 0.99),
  });

  page.drawRectangle({
    x: 18,
    y: 18,
    width: width - 36,
    height: height - 36,
    borderColor: rgb(0, 0.33, 0.65),
    borderWidth: 2.5,
  });

  page.drawRectangle({
    x: 26,
    y: 26,
    width: width - 52,
    height: height - 52,
    borderColor: rgb(1, 0.83, 0),
    borderWidth: 1,
  });

  const institution = 'AMERICAN CHEMICAL SOCIETY • STUDENT CHAPTER UNMSM';
  const instWidth = fonts.medium.widthOfTextAtSize(institution, 11);
  page.drawText(institution, {
    x: (width - instWidth) / 2,
    y: height - 60,
    size: 11,
    font: fonts.medium,
    color: rgb(0, 0.33, 0.65),
  });

  const title = 'CERTIFICADO DE PARTICIPACIÓN';
  const titleWidth = fonts.bold.widthOfTextAtSize(title, 26);
  page.drawText(title, {
    x: (width - titleWidth) / 2,
    y: height - 105,
    size: 26,
    font: fonts.bold,
    color: rgb(0.04, 0.1, 0.17),
  });

  const subtitle = 'El Capítulo Estudiantil ACS UNMSM otorga la presente constancia a:';
  const subWidth = fonts.regular.widthOfTextAtSize(subtitle, 13);
  page.drawText(subtitle, {
    x: (width - subWidth) / 2,
    y: height - 145,
    size: 13,
    font: fonts.regular,
    color: rgb(0.28, 0.38, 0.47),
  });
}

/**
 * Lee y cachea en memoria los bytes de una fuente para no repetir lecturas de disco.
 */
async function getCachedFontBytes(filePath) {
  if (fontBytesCache.has(filePath)) {
    return fontBytesCache.get(filePath);
  }
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      const bytes = await fs.promises.readFile(/*turbopackIgnore: true*/ filePath);
      fontBytesCache.set(filePath, bytes);
      return bytes;
    }
  } catch (err) {
    console.warn(`No se pudo cargar la fuente ${filePath}:`, err.message);
  }
  fontBytesCache.set(filePath, null);
  return null;
}

/**
 * Incrusta en `doc` únicamente las familias de fuente solicitadas, usando caché de bytes.
 */
async function loadSelectiveFonts(doc, projectRoot, neededFamilies = []) {
  const roots = Array.from(
    new Set([process.cwd(), projectRoot, path.resolve(process.cwd(), '..')].filter(Boolean))
  );

  const familyFileMap = {
    bold: ['stolzl_bold.otf'],
    medium: ['stolzl_medium.otf'],
    regular: ['stolzl_regular.otf'],
    niconne: ['niconne_regular.ttf'],
    youngest: ['the_youngest.otf', 'youngest.otf'],
    garamond: ['eb_garamond.ttf'],
    eb_garamond: ['eb_garamond.ttf'],
    advisor: ['eb_garamond.ttf'],
    serif: ['eb_garamond.ttf'],
  };

  const isValidFontBytes = (bytes) => {
    if (!bytes || bytes.length < 1024) return false;
    const tag = Buffer.from(bytes.subarray(0, 4)).toString('ascii');
    const magic = Buffer.from(bytes.subarray(0, 4)).readUInt32BE(0);
    return tag === 'OTTO' || tag === 'true' || tag === 'wOFF' || tag === 'wOF2' || magic === 0x00010000;
  };

  const loaded = {};

  for (const family of Array.from(new Set([...neededFamilies, 'regular', 'niconne']))) {
    const files = familyFileMap[family] || familyFileMap.regular;
    let embedded = null;

    for (const fileName of files) {
      for (const root of roots) {
        const fullPath = path.join(/*turbopackIgnore: true*/ root, 'public', 'fonts', fileName);
        const raw = await getCachedFontBytes(fullPath);
        if (!raw) continue;
        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
        if (!isValidFontBytes(bytes)) {
          console.error('[fonts] invalid font bytes:', fullPath, bytes.length);
          continue;
        }
        try {
          embedded = await doc.embedFont(bytes);
          break;
        } catch (err) {
          console.error('[fonts] embedFont error:', fullPath, err?.message || err);
        }
      }
      if (embedded) break;
    }

    if (!embedded) {
      console.error('[fonts] missing in runtime:', family, files);
    }
    loaded[family] = embedded;
  }

  const fallbackRegular =
    loaded.regular ||
    Object.values(loaded).find(Boolean) ||
    (await doc.embedFont(StandardFonts.Helvetica));

  const fallbackBold = loaded.bold || fallbackRegular;
  const fallbackSerif = loaded.garamond || loaded.eb_garamond || (await doc.embedFont(StandardFonts.TimesRoman));

  const fallbacks = {
    bold: fallbackBold,
    medium: fallbackRegular,
    regular: fallbackRegular,
    niconne: fallbackRegular,
    youngest: fallbackRegular,
    garamond: fallbackSerif,
    eb_garamond: fallbackSerif,
    advisor: fallbackSerif,
    serif: fallbackSerif,
  };

  return new Proxy(loaded, {
    get(target, prop) {
      if (typeof prop !== 'string') return target[prop];
      return target[prop] || fallbacks[prop] || fallbackRegular;
    },
  });
}

/**
 * Genera o recupera de caché un PDF base con la plantilla ya embebida para evitar
 * decodificar/recomprimir la imagen PNG/JPG en cada descarga.
 */
async function loadBaseTemplateDocument(templateBuffer) {
  const cacheKey = createHash('sha256').update(templateBuffer).digest('hex');

  let basePdfBytes = baseTemplatePdfCache.get(cacheKey);
  if (!basePdfBytes) {
    const baseDoc = await PDFDocument.create();
    let bgImage;
    try {
      bgImage = await baseDoc.embedPng(templateBuffer);
    } catch (ePng) {
      bgImage = await baseDoc.embedJpg(templateBuffer);
    }
    const basePage = baseDoc.addPage([bgImage.width, bgImage.height]);
    basePage.drawImage(bgImage, {
      x: 0,
      y: 0,
      width: bgImage.width,
      height: bgImage.height,
    });
    basePdfBytes = await baseDoc.save();
    setBoundedCache(baseTemplatePdfCache, cacheKey, basePdfBytes);
  }

  return await PDFDocument.load(basePdfBytes);
}

/**
 * Dibuja un código QR 100% vectorial directamente sobre la página PDF
 * sin generar ni incrustar imágenes PNG ni codificar en Base64.
 */
function drawVectorQrCode(page, verifyUrl, { x, y, size, margin = 1 }) {
  const qr = QRCode.create(verifyUrl, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const totalModules = moduleCount + margin * 2;
  const moduleSize = size / totalModules;

  // Fondo blanco sólido
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color: rgb(1, 1, 1),
  });

  const black = rgb(0, 0, 0);
  // Pequeño solapamiento para evitar líneas subpíxel entre módulos en visores PDF
  const overlap = Math.min(0.15, moduleSize * 0.04);

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        page.drawRectangle({
          x: x + (margin + col) * moduleSize,
          y: y + size - (margin + row + 1) * moduleSize,
          width: moduleSize + overlap,
          height: moduleSize + overlap,
          color: black,
        });
      }
    }
  }
}

/**
 * Genera un PDF de certificado para un registro dado.
 */
export async function generateCertificatePdf({
  cert = {},
  templateBuffer = null,
  config = {},
  projectRoot = process.cwd(),
}) {
  const mergedConfig = {
    ...DEFAULT_CERTIFICATE_CONFIG,
    ...config,
    reconocimiento: {
      ...DEFAULT_CERTIFICATE_CONFIG.reconocimiento,
      ...(config.reconocimiento || {}),
    },
  };

  // Buscar plantilla específica para el evento o la plantilla general
  let effectiveTemplate = templateBuffer;
  let templateName = templateBuffer?.matchedName || '';

  if (!effectiveTemplate) {
    effectiveTemplate = findTemplateForEvent(cert, projectRoot);
    if (effectiveTemplate?.matchedName) {
      templateName = effectiveTemplate.matchedName;
    }
  }

  // Detectar si aplica el estilo de reconocimiento antes de incrustar fuentes
  const isRecognition =
    Boolean(config.forceRecognition) ||
    isRecognitionCertificate(cert, templateName);

  // Crear o clonar documento desde caché de plantilla
  let doc;
  let page;
  let pageWidth = mergedConfig.defaultWidth;
  let pageHeight = mergedConfig.defaultHeight;
  let usedFallbackDesign = false;

  if (effectiveTemplate) {
    try {
      doc = await loadBaseTemplateDocument(effectiveTemplate);
      page = doc.getPage(0);
      const size = page.getSize();
      pageWidth = size.width;
      pageHeight = size.height;
    } catch (errImg) {
      console.warn('No se pudo procesar la imagen de plantilla, usando diseño base:', errImg.message);
      doc = await PDFDocument.create();
      page = doc.addPage([pageWidth, pageHeight]);
      usedFallbackDesign = true;
    }
  } else {
    doc = await PDFDocument.create();
    page = doc.addPage([pageWidth, pageHeight]);
    usedFallbackDesign = true;
  }

  doc.registerFontkit(fontkit);

  // Cargar e incrustar únicamente las fuentes necesarias para este certificado
  const usesTemplateLayout = isRecognition || !usedFallbackDesign;
  const neededFamilies = usesTemplateLayout
    ? [
      mergedConfig.reconocimiento.name?.fontFamily || 'niconne',
      mergedConfig.reconocimiento.paragraph?.fontFamily || 'garamond',
    ]
    : [
      'bold',
      'medium',
      'regular',
      mergedConfig.name?.fontFamily || 'bold',
      ...(mergedConfig.event?.enabled ? [mergedConfig.event?.fontFamily || 'medium'] : []),
      ...(mergedConfig.date?.enabled ? [mergedConfig.date?.fontFamily || 'regular'] : []),
      ...(mergedConfig.codeText?.enabled ? [mergedConfig.codeText?.fontFamily || 'regular'] : []),
    ];

  const fonts = await loadSelectiveFonts(doc, projectRoot, neededFamilies);

  if (usedFallbackDesign) {
    drawFallbackDesign(page, pageWidth, pageHeight, fonts);
  }

  // =========================================================================
  // CASO 1 y 2: CERTIFICADO CON PLANTILLA (Reconocimiento y Estándar)
  // =========================================================================
  if (usesTemplateLayout) {
    const recoConfig = mergedConfig.reconocimiento;
    const scaleX = pageWidth / 2000;
    const scaleY = pageHeight / 1414;
    const uniformScale = Math.min(scaleX, scaleY);

    // 1. Tapar el recuadro negro superior derecho con blanco y estampar el QR más pequeño centrado
    // El recuadro negro en la plantilla 2000x1414 está en x:[1487, 1837] (w:350) e y:[880, 1229] (h:349)
    const certId = cert.id_certificado || cert.id || 'ACS-DEMO';
    const verifyUrl = `${mergedConfig.baseUrl.replace(/\/$/, '')}/${encodeURIComponent(certId)}`;

    const coverX = recoConfig.qrCover?.x ?? 1480;
    const coverY = recoConfig.qrCover?.y ?? 873;
    const coverW = recoConfig.qrCover?.width ?? 362;
    const coverH = recoConfig.qrCover?.height ?? 362;

    page.drawRectangle({
      x: coverX * scaleX,
      y: coverY * scaleY,
      width: coverW * scaleX,
      height: coverH * scaleY,
      color: rgb(1, 1, 1),
    });

    const baseQrSize = recoConfig.qr?.size ?? 235;
    const qrTargetSize = baseQrSize * uniformScale;

    // Centrar el QR dentro del área tapada (o usar coordenadas explícitas si se configuraron)
    const qrTargetX = (recoConfig.qr?.x ?? (coverX + (coverW - baseQrSize) / 2)) * scaleX;
    const qrTargetY = (recoConfig.qr?.y ?? (coverY + (coverH - baseQrSize) / 2)) * scaleY;

    drawVectorQrCode(page, verifyUrl, {
      x: qrTargetX,
      y: qrTargetY,
      size: qrTargetSize,
      margin: 1,
    });

    // 2. Limpiar texto estático con corchetes [cargo], [area], [fecha] de la plantilla
    // Ajustado quirúrgicamente al área de texto para no tapar firmas ni bordes laterales
    const eraserX = (recoConfig.eraser?.x ?? 300) * scaleX;
    const eraserY = (recoConfig.eraser?.y ?? 456) * scaleY;
    const eraserW = (recoConfig.eraser?.width ?? 1400) * scaleX;
    const eraserH = (recoConfig.eraser?.height ?? 146) * scaleY;

    page.drawRectangle({
      x: eraserX,
      y: eraserY,
      width: eraserW,
      height: eraserH,
      color: rgb(1, 1, 1),
    });

    // 3. Estampar Nombre del Participante en Niconne y Color Primario #412BFD
    const recoNameFont = fonts[recoConfig.name?.fontFamily] || fonts.niconne || fonts.bold;
    const baseNameSize = recoConfig.name?.fontSize ?? 95;
    // Si se especifica explícitamente scaleWithCanvas: true se escala, si no, se usa el tamaño exacto en puntos configurado
    const effectiveNameSize =
      recoConfig.name?.scaleWithCanvas === true && pageWidth > 1200
        ? baseNameSize * (pageWidth / 1400)
        : baseNameSize;

    const nombrePersona = fixMojibake((cert.nombre_persona || 'Nombre del Participante').trim());
    const nameWidth = recoNameFont.widthOfTextAtSize(nombrePersona, effectiveNameSize);
    const nameX = (pageWidth - nameWidth) / 2;
    const nameY = (recoConfig.name?.y ?? 705) * scaleY;

    page.drawText(nombrePersona, {
      x: Math.max(20, nameX),
      y: nameY,
      size: effectiveNameSize,
      font: recoNameFont,
      color: hexToRgb(recoConfig.name?.colorHex || '#412BFD'),
    });

    // 4. Estampar Párrafo de Mérito en fuente "The Youngest" (tamaño 17.1 pt base)
    const recoTextFont = fonts[recoConfig.paragraph?.fontFamily] || fonts.youngest || fonts.regular;
    const baseParaSize = recoConfig.paragraph?.fontSize ?? 17.1;
    const effectiveParaSize =
      pageWidth > 1200 ? baseParaSize * (pageWidth / 842) : baseParaSize;

    // Resolver rol/cargo: se usa lo que dice en 'cargo' (o 'miembro')
    let rawCargo = fixMojibake(String(cert.cargo || cert.miembro || cert.rol || cert.puesto || '').trim());
    let rawArea = fixMojibake(String(cert.area || '').trim());

    // Si no vino cargo pero el área contiene el cargo directivo (ej. "Presidente", "Tesorero")
    if (!rawCargo && rawArea) {
      if (/^(presidente|presidenta|vicepresidente|vicepresidenta|secretari[oa]\s+general|tesorer[oa]|tesorer[ií]a)/i.test(rawArea)) {
        rawCargo = rawArea;
        rawArea = '';
      }
    }
    if (!rawCargo) rawCargo = 'Miembro';

    // Normalizar Tesorería -> Tesorero en el cargo si es necesario
    if (/^tesorer[ií]a$/i.test(rawCargo)) {
      rawCargo = 'Tesorero';
    }

    // Si en cargo viene "Secretario de [Área]" y área está vacía, extraer el área y dejar solo "Secretario"
    const matchSecDe = rawCargo.match(/^(secretari[oa])\s+(?:de\s+la\s+|de\s+el\s+|del\s+|de\s+)(.+)$/i);
    if (matchSecDe) {
      rawCargo = matchSecDe[1].charAt(0).toUpperCase() + matchSecDe[1].slice(1).toLowerCase();
      if (!rawArea) {
        rawArea = matchSecDe[2];
      }
    }

    // Ajustar cargoClean (agregar "Activo" solo a roles generales que no sean directivos ni coordinadores)
    let cargoClean = rawCargo.trim();
    if (!/activo|activa|director|directora|presidente|presidenta|vicepresidente|vicepresidenta|secretari[oa]|tesorer[oa]|tesorer[ií]a|asesor|asesora|coordinador|coordinadora|subcoordinador|subcoordinadora|vocal|fiscal|honorari[oa]/i.test(cargoClean)) {
      cargoClean = `${cargoClean} Activo`;
    }

    // Detectar cargos que NO llevan área (Presidente/a, Vicepresidente/a, Tesorero/a/Tesorería, Secretario/a General)
    const isSinArea =
      /^(presidente|presidenta|vicepresidente|vicepresidenta|secretari[oa](\/[ao])?\s+general|tesorer[oa]|tesorer[ií]a)$/i.test(cargoClean) ||
      /^(presidente|presidenta|vicepresidente|vicepresidenta|secretari[oa](\/[ao])?\s+general|tesorer[oa]|tesorer[ií]a)$/i.test(String(cert.area || '').trim());

    // Limpiar área: eliminar "Secretario de ", "Secretaria de ", "Coordinador de ", "Voluntario de ", "Área de ", etc.
    let areaClean = rawArea
      .replace(/^(sub[- ]?coordinador[as]?(\/[as])?|coordinador[as]?(\/[as])?|voluntari[oa]s?(\/[oa])?|director[as]?(\/[as])?|secretari[oa]s?(\/[oa])?|secretar[ií]a|tesorer[oa]s?(\/[oa])?|tesorer[ií]a)\s*(de\s+la\s+|de\s+el\s+|del\s+|de\s+|:\s*)?/i, '')
      .replace(/^área\s*(de\s+la\s+|de\s+el\s+|del\s+|de\s+)?/i, '')
      .replace(/^area\s*(de\s+la\s+|de\s+el\s+|del\s+|de\s+)?/i, '')
      .trim();

    const fechaClean = fixMojibake(String(cert.periodo || cert.fecha || '2025 - 2026').trim());

    const maxParaWidth = (recoConfig.paragraph?.maxWidth ?? 1480) * scaleX;
    let lines = [];

    if (cert.descripcion || cert.texto) {
      lines = wrapTextIntoLines(
        cert.descripcion || cert.texto,
        recoTextFont,
        effectiveParaSize,
        maxParaWidth
      );
    } else if (isRecognition) {
      // Si es Presidente/a, Tesorero/a, Secretario/a General, etc., o no hay área, se elimina "en el área de "
      const areaPhrase = (isSinArea || !areaClean) ? '' : ` en el área de ${areaClean}`;
      const fullText = `Por su destacada y comprometida participación como ${cargoClean} del capítulo estudiantil ACS UNMSM${areaPhrase}, durante el periodo ${fechaClean}, demostrando excelencia y dedicación.`;

      lines = wrapTextIntoLines(
        fullText,
        recoTextFont,
        effectiveParaSize,
        maxParaWidth
      );
    } else {
      // Formato Estándar (Webinars, Talleres, Conferencias, etc. sin cargo)
      const areaBase = fixMojibake(String(cert.area || '').trim())
        .replace(/^asistencia\s+(?:a\s+la\s+|al\s+|a\s+|en\s+)?/i, '')
        .trim();
      const areaText = areaBase
        ? areaBase.charAt(0).toLowerCase() + areaBase.slice(1)
        : 'evento';

      const line1 = `Por su asistencia y participación en el ${areaText}`;

      const rawEvento = fixMojibake(String(cert.evento || cert.nombre_evento || '').trim());
      const eventoLines = rawEvento
        ? wrapTextIntoLines(
          /^[“"«].*[”"»]\.?$/.test(rawEvento) ? rawEvento : `“${rawEvento}”.`,
          recoTextFont,
          effectiveParaSize,
          maxParaWidth
        )
        : [];

      const fechaStd = fixMojibake(String(cert.fecha || cert.periodo || '').trim());
      const fechaPhrase = fechaStd ? `, llevado a cabo el ${fechaStd}` : '';

      const rawCreditaje = fixMojibake(String(cert.creditaje || cert.horas || '').trim())
        .replace(/\bcreditaje\b/gi, 'creditaje');
      let creditajePhrase = '';
      if (rawCreditaje) {
        if (/^creditaje\b/i.test(rawCreditaje)) {
          creditajePhrase = `, con un ${rawCreditaje}`;
        } else if (/^\d+$/.test(rawCreditaje)) {
          creditajePhrase = `, con un creditaje de ${rawCreditaje} ${Number(rawCreditaje) === 1 ? 'hora académica' : 'horas académicas'}`;
        } else {
          creditajePhrase = `, con un creditaje de ${rawCreditaje}`;
        }
      }

      const orgText = `Organizado por el ACS UNMSM Student Chapter${fechaPhrase}${creditajePhrase}.`;
      const orgLines = wrapTextIntoLines(orgText, recoTextFont, effectiveParaSize, maxParaWidth);

      lines = [line1, ...eventoLines, ...orgLines];
    }

    const baseStartY = (recoConfig.paragraph?.y ?? 565) * scaleY;
    const baseLineSpacing = (recoConfig.paragraph?.lineHeight ?? 56) * scaleY;
    // Si el texto estándar ocupa 4+ líneas, subir ligeramente el inicio y ajustar el interlineado para mantener buena separación sin tocar firmas
    const startY = !isRecognition && lines.length >= 4 ? baseStartY + 17 * scaleY : baseStartY;
    const lineSpacing = !isRecognition && lines.length >= 4 ? 45 * scaleY : baseLineSpacing;
    const paraColor = hexToRgb(recoConfig.paragraph?.colorHex || '#1e293b');

    lines.forEach((line, lineIdx) => {
      const lineWidth = recoTextFont.widthOfTextAtSize(line, effectiveParaSize);
      const lineX = (pageWidth - lineWidth) / 2;
      const lineY = startY - lineIdx * lineSpacing;

      page.drawText(line, {
        x: Math.max(20, lineX),
        y: lineY,
        size: effectiveParaSize,
        font: recoTextFont,
        color: paraColor,
      });
    });

    return await doc.save();
  }

  // =========================================================================
  // CASO FALLBACK (Sin imagen de plantilla, diseño A4 generado)
  // =========================================================================

  // 1. Estampar Nombre del Participante (Centrado horizontalmente)
  const nombrePersona = (cert.nombre_persona || 'Nombre del Participante').trim();
  const nameFont = fonts[mergedConfig.name.fontFamily || 'bold'] || fonts.bold;
  const nameSize = mergedConfig.name.fontSize || 32;
  const nameWidth = nameFont.widthOfTextAtSize(nombrePersona, nameSize);
  const nameX = (pageWidth - nameWidth) / 2;
  const nameY = (pageHeight * (mergedConfig.name.yPercent || 49)) / 100;

  page.drawText(nombrePersona, {
    x: Math.max(20, nameX),
    y: nameY,
    size: nameSize,
    font: nameFont,
    color: hexToRgb(mergedConfig.name.colorHex || '#0b1b2b'),
  });

  // 2. Estampar Nombre del Evento (si está habilitado)
  if (mergedConfig.event.enabled && cert.evento) {
    const eventText = cert.evento.trim();
    const eventFont = fonts[mergedConfig.event.fontFamily || 'medium'] || fonts.medium;
    const eventSize = mergedConfig.event.fontSize || 16;
    const eventWidth = eventFont.widthOfTextAtSize(eventText, eventSize);
    const eventX = (pageWidth - eventWidth) / 2;
    const eventY = (pageHeight * (mergedConfig.event.yPercent || 37)) / 100;

    page.drawText(eventText, {
      x: Math.max(20, eventX),
      y: eventY,
      size: eventSize,
      font: eventFont,
      color: hexToRgb(mergedConfig.event.colorHex || '#334155'),
    });
  }

  // 3. Estampar Fecha u Horas (si está habilitado)
  if (mergedConfig.date.enabled && (cert.fecha || cert.horas)) {
    const parts = [];
    if (cert.fecha) parts.push(cert.fecha.trim());
    if (cert.horas) parts.push(`${cert.horas} ${/hora/i.test(cert.horas) ? '' : 'horas'}`.trim());
    const dateText = parts.join(' • ');

    const dateFont = fonts[mergedConfig.date.fontFamily || 'regular'] || fonts.regular;
    const dateSize = mergedConfig.date.fontSize || 13;
    const dateWidth = dateFont.widthOfTextAtSize(dateText, dateSize);
    const dateX = (pageWidth - dateWidth) / 2;
    const dateY = (pageHeight * (mergedConfig.date.yPercent || 25)) / 100;

    page.drawText(dateText, {
      x: Math.max(20, dateX),
      y: dateY,
      size: dateSize,
      font: dateFont,
      color: hexToRgb(mergedConfig.date.colorHex || '#64748b'),
    });
  }

  // 4. Generar y Estampar Código QR Oficial (vectorial)
  const certId = cert.id_certificado || cert.id || 'ACS-DEMO';
  const verifyUrl = `${mergedConfig.baseUrl.replace(/\/$/, '')}/${encodeURIComponent(certId)}`;

  const qrSide = (pageHeight * (mergedConfig.qr.sizePercent || 14)) / 100;
  const qrX = (pageWidth * (mergedConfig.qr.xPercent || 82)) / 100;
  const qrY = (pageHeight * (mergedConfig.qr.yPercent || 9)) / 100;

  drawVectorQrCode(page, verifyUrl, {
    x: qrX,
    y: qrY,
    size: qrSide,
    margin: 1,
  });

  // 5. Estampar código textual debajo del QR
  if (mergedConfig.codeText.enabled && certId) {
    const codeText = certId.length > 20 ? `${certId.substring(0, 18)}…` : certId;
    const codeFont = fonts[mergedConfig.codeText.fontFamily || 'regular'] || fonts.regular;
    const codeSize = mergedConfig.codeText.fontSize || 8;
    const codeWidth = codeFont.widthOfTextAtSize(codeText, codeSize);
    const codeX = qrX + (qrSide - codeWidth) / 2;
    const codeY = (pageHeight * (mergedConfig.codeText.yPercent || 5.5)) / 100;

    page.drawText(codeText, {
      x: codeX,
      y: codeY,
      size: codeSize,
      font: codeFont,
      color: hexToRgb(mergedConfig.codeText.colorHex || '#475569'),
    });
  }

  return await doc.save();
}
