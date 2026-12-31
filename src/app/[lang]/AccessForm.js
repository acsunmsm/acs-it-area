'use client';
import { useState, useEffect } from 'react';
import { useLocale } from 'next-intl';
import { FiMail, FiLock, FiEye, FiEyeOff, FiArrowLeft, FiArrowRight } from 'react-icons/fi';
import { Link, useRouter } from '@/src/i18n/navigation';
import { supabase } from '@/src/lib/supabaseClient';
import Navbar from '@/src/components/Navbar';
import PortalArt from './PortalArt';
import ui from './portal.module.css';

export default function AccessForm({ register = false }) {
  const router = useRouter();
  const es = useLocale() === 'es';
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const title = register
    ? es
      ? 'Registrar usuario'
      : 'Register user'
    : es
      ? 'Iniciar sesión'
      : 'Sign in';
  useEffect(() => {
    if (register) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' || !session) return;
      if (['admin', 'organizer'].includes(session.user?.app_metadata?.chapter_role))
        router.replace('/dashboard');
      else
        setMessage(
          es
            ? 'Tu cuenta no tiene acceso al panel de organización.'
            : 'Your account does not have access to the dashboard.',
        );
    });
    return () => data.subscription.unsubscribe();
  }, [register, router, es]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const credentials = { email: fields.get('email').trim(), password: fields.get('password') };
    setBusy(true);
    setMessage('');
    try {
      const { error } = await (register
        ? supabase.auth.signUp(credentials)
        : supabase.auth.signInWithPassword(credentials));
      if (error)
        setMessage(
          error.code === 'invalid_credentials' && es
            ? 'Revisa el correo y la contraseña.'
            : error.message,
        );
      else if (register)
        setMessage(
          es
            ? 'Revisa tu correo para confirmar el registro.'
            : 'Check your inbox to confirm registration.',
        );
    } catch {
      setMessage(
        es ? 'No se pudo conectar. Inténtalo de nuevo.' : 'Connection failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Navbar />
      <main className={ui.surface}>
        <div className={ui.split}>
          <div className={ui.auth}>
            <Link className={ui.back} href={register ? '/login' : '/'}>
              <FiArrowLeft />
              {register
                ? es
                  ? 'Volver al acceso'
                  : 'Back to sign in'
                : es
                  ? 'Volver al inicio'
                  : 'Back to home'}
            </Link>
            <h1>{title}</h1>
            <p>
              {register
                ? es
                  ? 'Crea una cuenta de ACS UNMSM. El acceso al panel requiere autorización.'
                  : 'Create an ACS UNMSM account. Dashboard access requires authorization.'
                : es
                  ? 'Accede al panel de ACS UNMSM con tu cuenta autorizada.'
                  : 'Access the ACS UNMSM dashboard with your authorized account.'}
            </p>
            <form onSubmit={submit}>
              <label htmlFor="email">{es ? 'Correo electrónico' : 'Email'}</label>
              <div className={ui.field}>
                <FiMail />
                <input
                  type="email"
                  autoComplete="username"
                  name="email"
                  id="email"
                  placeholder={es ? 'tu@correo.com' : 'you@example.com'}
                  required
                  disabled={busy}
                />
              </div>
              <label htmlFor="password">{es ? 'Contraseña' : 'Password'}</label>
              <div className={ui.field}>
                <FiLock />
                <input
                  type={visible ? 'text' : 'password'}
                  name="password"
                  id="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  required
                  disabled={busy}
                />
                <button
                  type="button"
                  aria-label={
                    visible
                      ? es
                        ? 'Ocultar contraseña'
                        : 'Hide password'
                      : es
                        ? 'Mostrar contraseña'
                        : 'Show password'
                  }
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <FiEyeOff /> : <FiEye />}
                </button>
              </div>
              {message && (
                <p role="status" className={ui.error}>
                  {message}
                </p>
              )}
              <button disabled={busy} className={ui.primary} type="submit">
                {busy ? (es ? 'Procesando…' : 'Working…') : title}
                <FiArrowRight size={19} />
              </button>
            </form>
          </div>
          <PortalArt access />
        </div>
      </main>
    </>
  );
}
