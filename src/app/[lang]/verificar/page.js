import Navbar from '@/src/components/Navbar';
import Footer from '@/src/components/Footer';
import { getTranslations } from 'next-intl/server';
import VerificarSearchForm from './VerificarSearchForm';
import { Link } from '@/src/i18n/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import PortalArt from '../PortalArt';
import ui from '../portal.module.css';

// ---------- Metadata dinámica ----------
export async function generateMetadata({ params }) {
  const { lang } = await params;
  const t = await getTranslations({ locale: lang, namespace: 'verificar' });

  return {
    title: `${t('title')} – ACS UNMSM`,
    description: t('metaDescription'),
  };
}

export default async function VerificarPage({ params }) {
  const { lang } = await params;
  const t = await getTranslations({ locale: lang, namespace: 'verificar' });

  return (
    <>
      <Navbar />
      <main className={ui.surface}>
        <div className={ui.split}>
          <div>
            <Link className={ui.back} href="/resources">
              <FiArrowLeft />
              {t('backToResources')}
            </Link>
            <h1>{t('title')}</h1>
            <p id="doc-help">{t('searchSubtitle')}</p>
            <VerificarSearchForm />
          </div>
          <PortalArt />
        </div>
      </main>
      <Footer />
    </>
  );
}
