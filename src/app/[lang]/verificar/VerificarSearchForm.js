'use client';

import { useState, useRef, useTransition } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from '@/src/i18n/navigation';
import { FiSearch, FiX, FiAlertCircle, FiCreditCard } from 'react-icons/fi';
import ui from '../portal.module.css';

export default function VerificarSearchForm() {
  const t = useTranslations('verificar');
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const field = useRef(null);
  const [dni, setDni] = useState('');
  const [error, setError] = useState(false);

  function submit(e) {
    e.preventDefault();
    if (!/^\d{8}$/.test(dni)) {
      setError(true);
      field.current.focus();
      return;
    }
    if (!pending) startTransition(() => router.push('/verificar/' + dni));
  }
  return (
    <form onSubmit={submit} aria-busy={pending}>
      <label htmlFor="documentNumber">{t('inputLabel')}</label>
      <div className={ui.search}>
        <div className={ui.field}>
          <FiCreditCard aria-hidden />
          <input
            ref={field}
            id="documentNumber"
            inputMode="numeric"
            readOnly={pending}
            autoComplete="off"
            placeholder={t('inputPlaceholder')}
            value={dni}
            aria-invalid={error}
            aria-describedby={error ? 'doc-error' : 'doc-help'}
            onChange={(e) => {
              setDni(e.target.value.replace(/\s/g, ''));
              setError(false);
            }}
          />
          {dni && !pending && (
            <button
              type="button"
              aria-label={locale === 'es' ? 'Borrar DNI' : 'Clear DNI'}
              onClick={() => {
                setDni('');
                setError(false);
                field.current.focus();
              }}
            >
              <FiX />
            </button>
          )}
        </div>
        <button type="submit" disabled={pending} className={ui.primary}>
          <FiSearch size={19} />
          {pending ? (locale === 'es' ? 'Consultando…' : 'Searching…') : t('submitButton')}
        </button>
      </div>
      {error && (
        <p id="doc-error" className={ui.error} role="alert">
          <FiAlertCircle />
          {t('emptyCodeError')}
        </p>
      )}
    </form>
  );
}
