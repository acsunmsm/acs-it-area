import CopyIdButton from './CopyIdButton';
import Navbar from '@/src/components/Navbar';
import Footer from '@/src/components/Footer';
import Image from 'next/image';
import { Link } from '@/src/i18n/navigation';
import { getTranslations } from 'next-intl/server';
import { supabaseServer } from '@/src/lib/supabase-server';
import { findCertificatesByDni, isCertificatePdfEnabled } from '@/src/lib/certificates';
import { FiArrowLeft, FiCheckCircle, FiSearch } from 'react-icons/fi';
import ui from '../../portal.module.css';

// ---------- Metadata dinámica ----------
export async function generateMetadata({ params }) {
  const { lang } = await params;
  const t = await getTranslations({ locale: lang, namespace: 'verificar' });

  return {
    title: t('metaTitle'),
    robots: { index: false, follow: false },
    description: t('metaDescription'),
  };
}

// ---------- Componente principal ----------
export default async function VerificarCertificado({ params }) {
  const { lang, id } = await params;
  const t = await getTranslations({ locale: lang, namespace: 'verificar' });

  const certificados = await findCertificatesByDni(supabaseServer, id);

  // Determinar si se encontraron certificados
  const isValid = certificados.length > 0;
  const hasMultiple = certificados.length > 1;

  return (
    <>
      <Navbar />
      <main className={ui.results}>
        <div className={ui.banner}>
          <div className={ui.inner}>
            <Link className={ui.back} href={isValid ? '/verificar' : '/resources'}>
              <FiArrowLeft />
              {t(isValid ? 'verifyAnother' : 'backToResources')}
            </Link>
            <h1>
              {isValid ? t(hasMultiple ? 'successTitleMultiple' : 'successTitle') : t('errorTitle')}
            </h1>
            <p>
              {isValid
                ? hasMultiple
                  ? t('successMessageMultiple', { count: certificados.length }) +
                    ' ' +
                    certificados[0].nombre_persona
                  : t('successMessage')
                : t('errorMessage')}
            </p>
            <Image
              src={isValid ? '/assets/img/otto-celebra.png' : '/assets/img/otto-piensa.png'}
              alt=""
              width={210}
              height={185}
              priority
            />
          </div>
        </div>
        <div className={ui.records}>
          {isValid ? (
            certificados.map((cert, index) => (
              <article className={ui.record} key={cert.id_certificado || index}>
                <div className={ui.verified}>
                  <FiCheckCircle />
                  {hasMultiple ? t('certificateNumber', { index: index + 1 }) : t('statusVerified')}
                </div>
                <h2>{cert.evento || t('labelEvento')}</h2>
                <dl>
                  {Object.entries({
                    labelNombre: cert.nombre_persona,
                    labelFecha: cert.fecha,
                    labelHoras: cert.horas,
                    labelArea: cert.area,
                    labelId: cert.id_certificado,
                  }).map(([label, value]) => (
                    <div key={label}>
                      <dt>{t(label)}</dt>
                      <dd>
                        {value ?? '—'}
                        {label === 'labelId' && value && <CopyIdButton idText={value} />}
                      </dd>
                    </div>
                  ))}
                </dl>
                {isCertificatePdfEnabled(cert) && (
                  <a
                    href={`/api/certificates/${encodeURIComponent(cert.id_certificado || id)}/download?cert_id=${encodeURIComponent(cert.id_certificado || '')}`}
                    className={ui.primary}
                    download
                  >
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    <span>{t('downloadCertificate')}</span>
                  </a>
                )}
              </article>
            ))
          ) : (
            <section className={ui.record}>
              <h2>
                {t('searchedCode')} · {id}
              </h2>
              <p>{t('errorHint')}</p>
              <Link className={ui.primary} href="/verificar">
                <FiSearch />
                {t('verifyAnother')}
              </Link>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
