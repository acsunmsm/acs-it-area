import Image from 'next/image';
import { FiArrowDown } from 'react-icons/fi';
import styles from './anniversaryHero.module.css';

export default function AnniversaryHero({ lang }) {
  const es = lang === 'es';
  return (
    <section className={styles.hero} aria-labelledby="anniversary-hero-title">
      <div className={styles.backdrop}>
        <Image src="/assets/img/aniversario-2027/capitulo.jpg" alt="" fill preload sizes="100vw" />
      </div>
      <div className={styles.content}>
        <p className={styles.date}>{es ? '4 al 8 de enero de 2027' : 'January 4–8, 2027'}</p>
        <h1 id="anniversary-hero-title">{es ? '2.º aniversario' : '2nd anniversary'}</h1>
        <p>{es ? 'Unidos por la química. Dos años de impacto.' : 'United by chemistry. Two years of impact.'}</p>
        <a href="#aniversario">{es ? 'Ver cronograma' : 'View schedule'} <FiArrowDown aria-hidden /></a>
      </div>
    </section>
  );
}
