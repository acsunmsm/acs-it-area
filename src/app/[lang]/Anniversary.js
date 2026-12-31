'use client';

import { useState } from 'react';
import { isSoldOut } from '@/src/lib/eventRegistration';
import SoldOut from '@/src/components/SoldOut';
import { FiArrowUpRight, FiAward, FiChevronDown, FiMapPin, FiUsers, FiVideo } from 'react-icons/fi';
import styles from './anniversary.module.css';

const base = '/assets/img/aniversario-2027/';

export default function Anniversary({ days, lang }) {
  const [selected, select] = useState(0);
  const es = lang === 'es';
  const labels = es ? ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const day = days[selected];
  return (
    <section id="aniversario" aria-labelledby="anniversary-title" className={styles.week}>
      <div className={styles.program}>
        <div className={styles.heading}>
          <h2 id="anniversary-title">{es ? 'Cronograma' : 'Schedule'}</h2>
          <span>{es ? 'Todas las actividades son gratuitas' : 'All activities are free'}</span>
        </div>
        <div className={styles.dates} role="group" aria-label={es ? 'Día de enero de 2027' : 'Day in January 2027'}>
          {labels.map((label, i) => (
            <button type="button" key={label} aria-pressed={selected === i}
              aria-controls="daily-program" onClick={() => select(i)}>
              {label}<b>0{i + 4}</b>
            </button>
          ))}
        </div>
        <div id="daily-program" aria-live="polite">
          <div key={selected} className={styles.day}>
            <div className={styles.heading}>
              <h3>{day.title}</h3>
              <small>{es ? 'Hora de Lima' : 'Lima time'}</small>
            </div>
            {day.sessions.map(session => (
              <details key={session.title}>
                <summary>
                  <span className={styles.time}>{session.time}</span>
                  <span className={styles.description}>
                    <strong>{session.title}</strong>
                    {session.subtitle}
                    <span className={styles.meta}>
                        {isSoldOut(session.id) && <SoldOut />}
                      <span>{selected === 0 ? <FiVideo aria-hidden /> : <FiMapPin aria-hidden />}{session.place}</span>
                      {session.capacity && <span><FiUsers aria-hidden />{session.capacity} {es ? 'personas' : 'people'}</span>}
                      {session.certificate && <span><FiAward aria-hidden />{es ? 'Con certificado' : 'Certificate'}</span>}
                    </span>
                  </span>
                  <FiChevronDown className={styles.chevron} aria-hidden />
                </summary>
                <ul>{session.topics.map(topic => <li key={topic}>{topic}</li>)}</ul>
              </details>
            ))}
            <a href={base + (selected + 1) + '.jpg'} target="_blank" rel="noopener noreferrer">
              {es ? 'Ver afiche del día' : 'View daily poster'} <FiArrowUpRight aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
