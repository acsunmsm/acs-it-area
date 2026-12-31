// src/app/[lang]/dashboard/page.js
'use client';

import Image from 'next/image';
import useAuth from '@/src/hooks/useAuth';
import { Link, useRouter } from '@/src/i18n/navigation';
import {
  FiLogOut,
  FiCalendar,
  FiFileText,
  FiUsers,
  FiUserPlus,
  FiSend,
  FiChevronRight,
  FiAward,
} from 'react-icons/fi';
import ui from '../portal.module.css';
import { useEffect, useState } from 'react';
import EventoForm from '../../../components/EventoForm';
import Footer from '../../../components/Footer';
import { supabase } from '@/src/lib/supabaseClient';

import EventModal from '../../../components/EventModal';
import Navbar from '../../../components/Navbar';
import NewsModal from '../../../components/NewsModal';
import NoticiaForm from '../../../components/NoticiaForm';
import SendCertificatesModal from '../../../components/SendCertificatesModal';

export default function DashboardPage() {
  // Obtiene la sesión actual y el estado de carga desde el hook
  const { staffSession: session, loading } = useAuth();
  const router = useRouter();

  // Estados para mostrar/ocultar formularios o modales
  const [showEventForm, setShowEventForm] = useState(false);
  const [showNewsForm, setShowNewsForm] = useState(false);
  const [showSendCertsModal, setShowSendCertsModal] = useState(false);

  useEffect(() => {
    // Si todavía está cargando la sesión, no hace nada
    if (loading) return;

    // Si no hay sesión activa, redirige al login
    if (!session) {
      router.push('/login');
    }
  }, [session, loading, router]);

  if (loading)
    return (
      <div className={ui.loading} role="status">
        Verificando sesión…
      </div>
    );
  if (!session) return null;

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) alert('No se pudo cerrar la sesión. Inténtalo de nuevo.');
  }
  const groups = [
    {
      title: 'Publicaciones',
      actions: [
        [FiCalendar, 'Crear evento', () => setShowEventForm(true)],
        [FiFileText, 'Publicar noticia', () => setShowNewsForm(true)],
      ],
    },
    {
      title: 'Participantes',
      actions: [
        [FiUsers, 'Inscritos por evento', '/dashboard/event-registrations'],
        [FiUserPlus, 'Registrar usuario', '/register'],
      ],
    },
    {
      title: 'Certificados',
      actions: [
        [FiSend, 'Enviar por correo', () => setShowSendCertsModal(true)],
        [FiAward, 'Verificar certificados', '/verificar'],
      ],
    },
  ];

  return (
    <div className={ui.staff}>
      <Navbar />
      <main>
        <div className={ui.banner}>
          <div className={ui.inner}>
            <h1>Panel de gestión</h1>
            <p>{session.user.email}</p>
            <button type="button" className={ui.logout} onClick={logout}>
              <FiLogOut />
              Cerrar sesión
            </button>
            <Image src="/assets/img/otto-celebra.png" alt="" width={230} height={190} priority />
          </div>
        </div>
        <div className={ui.groups}>
          {groups.map((group) => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              {group.actions.map(([Icon, label, action]) => {
                const content = (
                  <>
                    <Icon aria-hidden />
                    <span>{label}</span>
                    <FiChevronRight aria-hidden />
                  </>
                );
                return typeof action === 'string' ? (
                  <Link key={label} href={action}>
                    {content}
                  </Link>
                ) : (
                  <button type="button" key={label} onClick={action}>
                    {content}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </main>
      <div className={ui.dialogs}>
        <SendCertificatesModal show={showSendCertsModal} onClose={() => setShowSendCertsModal(false)} />

        <EventModal
          show={showEventForm}
          onClose={() => setShowEventForm(false)}
          title="Crear Nuevo Evento"
        >
          <EventoForm />
        </EventModal>

        <NewsModal
          show={showNewsForm}
          onClose={() => setShowNewsForm(false)}
          title="Publicar Nueva Noticia"
        >
          <NoticiaForm
            onSave={() => {
              setShowNewsForm(false);
              router.push('/news');
            }}
            onCancel={() => setShowNewsForm(false)}
          />
        </NewsModal>
      </div>
      <Footer />
    </div>
  );
}
