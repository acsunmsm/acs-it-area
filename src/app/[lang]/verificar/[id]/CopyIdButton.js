'use client';

import { useState } from 'react';
import { FaCopy, FaCheck } from 'react-icons/fa';
import styles from '../../portal.module.css';
import { useLocale } from 'next-intl';

export default function CopyIdButton({ idText }) {
  const es = useLocale() === 'es';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(idText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(es ? 'Copia el código' : 'Copy the code', idText);
    }
  };

  return (
    <button type="button" onClick={handleCopy} className={styles.copy} aria-live="polite">
      {copied ? <FaCheck size={11} /> : <FaCopy size={11} />}
      <span>{copied ? (es ? 'Copiado' : 'Copied') : es ? 'Copiar' : 'Copy'}</span>
    </button>
  );
}
