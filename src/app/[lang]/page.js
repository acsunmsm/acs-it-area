import Navbar from '@/src/components/Navbar';
import HeroCarousel from '@/src/components/HeroCarousel';
import UpcomingEvents from './UpcomingEvents';
import Anniversary from './Anniversary';
import AnniversaryHero from './AnniversaryHero';
import { anniversaryWeek } from './anniversaryWeek';
import Footer from '@/src/components/Footer';
import AwardsSection from '@/src/components/AwardsSection';
import MascotaBot from '@/src/components/MascotaBot';
import { getTranslations } from 'next-intl/server';
import Image from 'next/image';
import { Link } from '@/src/i18n/navigation';
import styles from './home-community.module.css';

// Cambiar a false al finalizar la semana para restaurar la portada habitual.
const showAnniversary = true;

const acsChapters = [
  {
    logo: 'uni.png',
    nameKey: 'uni',
    fallbackName: 'ACS UNI',
  },
  {
    logo: 'peru.png',
    nameKey: 'peru',
    fallbackName: 'ACS Perú',
  },
];

const companyAllies = [
  { logo: 'annsullivan.png', name: 'Centro Ann Sullivan' },
  { logo: 'cerseufqiq.png', name: 'CERSEU FQIQ' },
  { logo: 'copeiq.png', name: 'COPEIQ' },
  { logo: 'inaquia.png', name: 'Inaquia' },
  { logo: 'koalysion.png', name: 'Koalysion' },
];

export default async function HomePage({ params }) {
  const { lang } = await params;
  const t = await getTranslations({ locale: lang, namespace: 'homePage' });

  const about = await getTranslations({ locale: lang, namespace: 'about' });

  return (
    <main>
      <Navbar />
      {showAnniversary ? (
        <>
          <AnniversaryHero lang={lang} />
          <Anniversary days={anniversaryWeek(lang)} lang={lang} />
        </>
      ) : <HeroCarousel />}
      <UpcomingEvents />

      <section className={styles.updates} aria-labelledby="updates-title">
        <div className={styles.updatesInner}>
          <h2 id="updates-title">{t('updates')}</h2>
          <article className={styles.canvasFeature}>
            <div className={styles.canvasCopy}>
              <h3>Atomic Canvas</h3>
              <p>{t('canvasDescription')}</p>
              <a href="https://acsunmsm.github.io/Quimimmmmcant/" className={styles.canvasLink}>
                {t('canvasAction')} <span aria-hidden="true">↗</span>
              </a>
            </div>
            <Image className={styles.canvasPhoto} src="/assets/img/carbonitomediapipe.jpg"
              width={2048} height={2048} sizes="(max-width: 720px) 88vw, (max-width: 1280px) 40vw, 490px"
              alt={t('canvasAlt')} />
          </article>
        </div>
      </section>

      <section id="conocenos" className={styles.welcome} aria-labelledby="welcome-title">
        <div className={styles.welcomeLayout}>
          <div className={styles.welcomeCopy}>
            <h2 id="welcome-title">
              {t.rich('welcome', { chapter: name => <span>{name}</span> })}
            </h2>
            <p>{t('welcomeIntro')}</p>
            <p>{t('welcomeInvitation')}</p>
            <Link href="/contact" locale={lang} className={styles.contactLink}>
              <span>{t('welcomeContact')}</span> <span aria-hidden="true">→</span>
            </Link>
          </div>
          <figure className={styles.workshop}>
            <Image
              src="/assets/img/fondosinicio/WhatsApp Image 2026-10-11 at 7.48.29 PM.jpeg"
              width={1280}
              height={720}
              sizes="(max-width: 800px) 88vw, (max-width: 1380px) 48vw, 650px"
              alt={t('workshopAlt')}
            />
            <figcaption>{t('workshopCaption')}</figcaption>
          </figure>
        </div>
      </section>

      <section id="nosotros" className={styles.about} aria-labelledby="about-title">
        <div className={styles.aboutLayout}>
          <div>
            <h2 id="about-title">{about('title')}</h2>
            <p>{about('intro')}</p>
          </div>
          <div className={styles.purpose}>
            {['mission', 'vision'].map(key => (
              <div key={key}>
                <h3>{about(key + 'Title')}</h3>
                <p>{about(key + 'Text')}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.accreditation} aria-labelledby="accreditation-title">
        <div className={styles.accreditationInner}>
          <div>
            <h2 id="accreditation-title">{t('accreditationTitle')}</h2>
            <p>{t('accreditationText')}</p>
          </div>
          <a className={styles.accreditationDocument} href="/assets/img/Senaju.jpg" target="_blank" rel="noopener noreferrer" aria-label={t('accreditationAlt')}>
            <Image src="/assets/img/Senaju.jpg" width={1241} height={1755} sizes="(max-width: 800px) 78vw, 340px" alt={t('accreditationAlt')} />
          </a>
        </div>
      </section>

      {/* Reconocimientos Internacionales & Premios */}
      <AwardsSection />

      <section id="capitulos-aliados" className={styles.allies} aria-labelledby="allies-title">
        <div className={styles.alliesInner}>
          <div className={styles.alliesHeader}>
            <div>
              <h2 id="allies-title">{t('alliedChapters')}</h2>
              <p>{t('alliesIntro')}</p>
            </div>
            <Image
              className={styles.societyLogo}
              src="/assets/img/Logo10.svg"
              width={368}
              height={137}
              alt="American Chemical Society"
            />
          </div>
          {/* Capítulos Aliados ACS (cuadrícula fija de 3) */}
          <ul className={styles.chapterList}>
            {acsChapters.map(({ logo, nameKey, fallbackName }) => (
              <li key={logo}>
                <Image
                  src={`/assets/img/aliados/${logo}`}
                  width={320}
                  height={180}
                  sizes="(max-width: 64rem) 80vw, 320px"
                  alt={t(`chapterNames.${nameKey}`) || fallbackName}
                />
              </li>
            ))}
          </ul>

          {/* Empresas e Instituciones Aliadas (carrusel continuo) */}
          <div className={styles.companyAlliesBlock}>
            <div className={styles.companyAlliesHeader}>
              <h3 id="company-allies-title">{t('companyAlliesTitle')}</h3>
            </div>

            <div className={styles.alliesViewport}>
              <div className={styles.alliesTrack}>
                {[0, 1].map(copy => (
                  <ul className={styles.alliesRow} key={copy} aria-hidden={copy === 1 ? true : undefined}>
                    {companyAllies.map(({ logo, name }) => (
                      <li key={logo}>
                        <Image
                          src={`/assets/img/aliados/${logo}`}
                          width={320}
                          height={180}
                          sizes="(max-width: 600px) 160px, 220px"
                          alt={copy === 0 ? name : ''}
                        />
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
      <Footer />

      {/* Asistente de bienvenida (mascota Carbonito). Abajo a la izquierda
          para no chocar con el botón de WhatsApp de la derecha. */}
      <MascotaBot />
    </main>
  );
}
