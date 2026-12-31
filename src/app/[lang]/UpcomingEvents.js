'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { FiArrowRight, FiCalendar, FiChevronDown } from 'react-icons/fi';
import { Link } from '@/src/i18n/navigation';
import { supabase } from '@/src/lib/supabaseClient';
import { isSoldOut, registrationHref } from '@/src/lib/eventRegistration';
import SoldOut from '@/src/components/SoldOut';
import PublicationImage from '@/src/components/PublicationImage';
import styles from './upcoming.module.css';

// El editor guarda HTML. Extraemos solo texto sin insertar su marcado en la página.
function descriptionText(html) {
  if (!html) return '';
  const template = document.createElement('template');
  template.innerHTML = html;
  const content = template.content;
  content.querySelectorAll('script, style, iframe, noscript').forEach(node => node.remove());
  content.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
  content.querySelectorAll('li').forEach(node => node.prepend('• '));
  content.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6').forEach(node => node.append('\n'));
  return content.textContent.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export default function UpcomingEvents() {
  const [events, setEvents] = useState([]);
  const locale = useLocale();
  const t = useTranslations();

  useEffect(() => {
    let request;
    async function refresh() {
      request?.abort();
      if (document.hidden) return;
      const controller = new AbortController();
      request = controller;
      const { data, error } = await supabase
        .from('eventos')
        .select('id,titulo,fecha_programada,hora,modalidad,imagen_url,descripcion')
        .eq('inscription', true)
        .gte('fecha_programada', new Date().toISOString())
        .order('fecha_programada')
        .abortSignal(controller.signal);

      if (!controller.signal.aborted && !error) {
        const now = Date.now();
        setEvents(data.filter(event => Date.parse(event.fecha_programada) >= now)
          .map(event => ({ ...event, descripcion: descriptionText(event.descripcion) })));
      }
    }
    refresh();
    const interval = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // Retirar el evento al empezar, aunque la siguiente consulta tarde o falle.
  useEffect(() => {
    if (!events.length) return;
    const delay = Date.parse(events[0].fecha_programada) - Date.now() + 1;
    if (delay > 2147483647) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setEvents(current => current.filter(event => Date.parse(event.fecha_programada) >= now));
    }, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [events]);

  if (!events.length) return null;
  const language = locale === 'es' ? 'es-PE' : 'en-US';
  const date = new Intl.DateTimeFormat(language, {
    timeZone: 'America/Lima', day: 'numeric', month: 'long', year: 'numeric',
  });
  const time = new Intl.DateTimeFormat(language, {
    timeZone: 'America/Lima', hour: 'numeric', minute: '2-digit', hour12: true,
  });

  return (
    <section className={styles.agenda} aria-labelledby="open-events">
      <h2 id="open-events">{t('homePage.openEvents')}</h2>
      {events.map(event => {
        const start = new Date(event.fecha_programada);
        const path = '/events/' + event.id;
        return (
          <article key={event.id}>
            {event.imagen_url && (
              <PublicationImage src={event.imagen_url} sizes="(max-width: 640px) 88vw, 220px" alt="" />
            )}
            <div className={styles.info}>
              <time dateTime={event.fecha_programada}>
                <FiCalendar aria-hidden />
                {date.format(start)}{event.hora && ' · ' + time.format(start)}
              </time>
              <h3><Link href={path + '/details'}>{event.titulo}</Link></h3>
              {event.modalidad && <p>{event.modalidad}</p>}
            </div>
            {isSoldOut(event.id) ? <SoldOut /> : <Link href={registrationHref(event.id)} className={styles.register}
              aria-label={t('events.registerButton') + ' · ' + event.titulo}>
              {t('events.registerButton')} <FiArrowRight aria-hidden />
            </Link>}
            {event.descripcion && (
              <details className={styles.description}>
                <summary>
                  <span>{t('homePage.showDescription')}</span>
                  <span>{t('homePage.hideDescription')}</span>
                  <FiChevronDown aria-hidden />
                </summary>
                <p>{event.descripcion}</p>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
