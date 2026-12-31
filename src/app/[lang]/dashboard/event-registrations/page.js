// src/app/[lang]/dashboard/event-registrations/page.js
'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabaseClient';
import useAuth from '@/src/hooks/useAuth';
import { Link, useRouter } from '@/src/i18n/navigation';
import { FiArrowLeft, FiCalendar, FiClock, FiMapPin } from 'react-icons/fi';
import ui from '../../portal.module.css';
import Footer from '../../../../components/Footer';
import Navbar from '../../../../components/Navbar';
import RegistrationsModal from '../../../../components/RegistrationsModal'; // Importa el nuevo componente modal

export default function EventRegistrationsPage() {
  const { staffSession: session, loading } = useAuth();
  const router = useRouter();

  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [error, setError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false); // Nuevo estado para controlar el modal

  // Redirección si no hay sesión
  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.push('/login');
    }
  }, [session, loading, router]);

  useEffect(() => {
    if (!session) return;
    async function fetchEvents() {
      try {
        const { data, error } = await supabase
          .from('eventos') // Tu tabla de eventos
          .select('id, titulo, fecha, hora, modalidad'); // Columnas que necesitas
        if (error) throw error;
        setEvents(data);
      } catch (err) {
        console.error('Error fetching events:', err.message);
        setError('Error al cargar los eventos. Inténtalo de nuevo.');
      } finally {
        setLoadingEvents(false);
      }
    }
    fetchEvents();
  }, [session]);

  const fetchRegistrations = async (eventId) => {
    setLoadingRegistrations(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('event_registrations') // Tu tabla de registros de eventos
        .select(
          'id,event_id,full_name,email,id_document,organization,position,major,phone_number,is_member,member_id,image_use_content,following_social_media,registered_at',
        ) // Consulta compacta
        .eq('event_id', eventId); // La columna que relaciona registros con eventos

      if (error) throw error;
      setRegistrations(data);
    } catch (err) {
      console.error('Error fetching registrations:', err.message);
      setError('Error al cargar los registros. Inténtalo de nuevo.');
    } finally {
      setLoadingRegistrations(false);
    }
  };

  const handleEventSelect = async (event) => {
    setSelectedEvent(event);
    await fetchRegistrations(event.id); // Espera a que los registros se carguen
    setIsModalOpen(true); // Abre el modal después de cargar los registros
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setRegistrations([]); // Opcional: Limpiar registros al cerrar el modal
    setSelectedEvent(null); // Opcional: Limpiar evento seleccionado
  };

  const filteredEvents = events.filter((event) => {
    const eventTitle = event.titulo || '';
    return eventTitle.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Si estás en estado de carga inicial o sin sesión, muestra un mensaje
  if (loading || !session) {
    return <div className={ui.loading}>Verificando sesión o redirigiendo...</div>;
  }

  return (
    <>
      <Navbar />
      <main className={ui.staff + ' ' + ui.registrations}>
        <div className={ui.inner}>
          <Link href="/dashboard" className={ui.back}>
            <FiArrowLeft /> Panel de gestión
          </Link>
          <h1>Inscritos por evento</h1>
          <p className="page-description">
            Selecciona un evento para ver la lista de usuarios registrados y descargarla.
          </p>

          {error && <p className="error-message">{error}</p>}

          <div>
            <input
              type="search"
              aria-label="Buscar evento por título"
              placeholder="Buscar evento por título..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {loadingEvents ? (
            <p className="loading-text">Cargando eventos...</p>
          ) : (
            <div>
              <h3>Eventos disponibles</h3>
              <div>
                {filteredEvents.length > 0 ? (
                  filteredEvents.map((event) => (
                    <div key={event.id} onClick={() => handleEventSelect(event)} className={ui.eventRow}>
                      <h4>{event.titulo || '[Sin Título]'}</h4>
                      <p className={ui.eventDetail}>
                        <span>
                          <FiCalendar />
                        </span>{' '}
                        {event.fecha
                          ? new Date(
                              event.fecha.length === 10 ? event.fecha + 'T00:00:00' : event.fecha,
                            ).toLocaleDateString('es-PE')
                          : 'Sin fecha'}
                      </p>
                      <p className={ui.eventDetail}>
                        <span>
                          <FiClock />
                        </span>{' '}
                        {event.hora}
                      </p>
                      <p className={ui.eventDetail}>
                        <span>
                          <FiMapPin />
                        </span>{' '}
                        {event.modalidad?.toLowerCase() === 'en persona'
                          ? 'presencial'
                          : event.modalidad?.toLowerCase()}
                      </p>
                      <button type="button" aria-label={`Ver inscritos de ${event.titulo}`}>
                        Ver inscritos
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="no-data-message">No se encontraron eventos.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {isModalOpen && selectedEvent && (
        <RegistrationsModal
          selectedEvent={selectedEvent}
          registrations={registrations}
          onClose={handleCloseModal}
          loadingRegistrations={loadingRegistrations}
          error={error}
        />
      )}

      <Footer />
    </>
  );
}
