import { useTranslations } from 'next-intl';
import styles from './SoldOut.module.css';

export default function SoldOut() {
  const t = useTranslations('events');
  return <span className={styles.label}>{t('soldOut')}</span>;
}
