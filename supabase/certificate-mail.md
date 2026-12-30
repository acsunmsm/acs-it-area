# Envío de certificados en Vercel

1. Ejecutar supabase/certificate-mail-setup.sql en el editor SQL de Supabase antes de desplegar. Requiere certificados_envios existente. Activa el límite compartido y restringe el acceso directo al historial. Si la cuota no está disponible, producción devuelve 503 y no envía.
2. Configurar en Vercel Production las variables privadas EVENTS_MAIL_USER y HR_MAIL_USER con las direcciones institucionales. Mantener NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. Nunca publicar la clave de servicio ni las credenciales con NEXT_PUBLIC_.
3. Configurar MAIL_HOST, MAIL_PORT (465 o 587), EVENTS_MAIL_PASS y HR_MAIL_PASS en producción. El servidor debe tener un certificado TLS válido.
4. Solo admin y organizer en app_metadata.chapter_role pueden enviar o leer el historial.
5. El Excel debe contener correo, nombre completo y evento exacto, y puede incluir dni. Verificar las direcciones antes del envío porque la tabla de certificados no contiene el correo. La interfaz procesa cinco filas por lote, hasta doce solicitudes por minuto por usuario e IP. Mantener la ventana abierta. Si se interrumpe, revisar los resultados antes de reenviar. El historial registra cada lote y la aceptación del proveedor, no la entrega al buzón.
