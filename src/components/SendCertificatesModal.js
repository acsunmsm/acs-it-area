'use client';

import { useEffect, useState } from 'react';
import { read as readXlsx, utils as xlsxUtils } from 'xlsx';
import { supabase } from '@/src/lib/supabaseClient';

const DEFAULT_SUBJECT = 'Tu certificado de {evento} — ACS UNMSM Student Chapter';
const DEFAULT_MESSAGE =
  '¡Hola {nombre}!\n\n' +
  'Muchas gracias por participar en {evento}. Adjuntamos tu certificado oficial en formato PDF.\n\n' +
  'Puedes validar su autenticidad escaneando el código QR del certificado o ingresando directamente a nuestra página web:\n{link}\n\n' +
  '¡Gracias por ser parte de la comunidad ACS UNMSM Student Chapter!';

export default function SendCertificatesModal({ show, onClose }) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [senderKey, setSenderKey] = useState('events');
  const [senderName, setSenderName] = useState('');
  const [signatureHtml, setSignatureHtml] = useState('');
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, ok: 0, fail: 0 });
  const [results, setResults] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState('');

  const loadHistory = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch('/api/certificates/send-history', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json();
      if (json.tableMissing) {
        setHistoryError('Aún no existe la tabla "certificados_envios" en Supabase.');
      } else {
        setHistoryError('');
        setHistory(json.history || []);
      }
    } catch {
      // Ignorar
    }
  };

  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(loadHistory, 0);
    return () => clearTimeout(timer);
  }, [show]);

  if (!show) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResults([]);
    setProgress({ done: 0, total: 0, ok: 0, fail: 0 });

    const buf = await file.arrayBuffer();
    const wb = readXlsx(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const raw = xlsxUtils.sheet_to_json(sheet);

    const parsed = raw
      .map((r) => {
        const email = String(r.correo || r.email || r.Correo || r.Email || '').trim();
        const nombre = String(r.nombre || r.nombre_persona || r.Nombre || r.Nombres || '').trim();
        const evento = String(r.evento || r.Evento || r.event || '').trim();
        const dni = String(r.dni || r.documento_identidad || r.DNI || '').trim();
        return { email, nombre, evento, dni };
      })
      .filter((r) => r.email || r.nombre);

    setRows(parsed);
  };

  const handleSend = async () => {
    if (rows.length === 0 || sending) return;
    setSending(true);
    setResults([]);
    const total = rows.length;
    let done = 0;
    let ok = 0;
    let fail = 0;
    let historySaved = true;
    const allResults = [];

    try {
      const batchSize = 5;
      for (let i = 0; i < rows.length; i += batchSize) {
        const {
          data: { session: current },
        } = await supabase.auth.getSession();
        if (!current?.access_token) throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
        const batch = rows.slice(i, i + batchSize);
        const res = await fetch('/api/certificates/send-batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current.access_token}`,
          },
          body: JSON.stringify({
            items: batch,
            subjectTemplate: subject,
            messageTemplate: message,
            senderKey,
            senderName,
            signatureHtml,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Error enviando lote');
        }

        if (!data.historySaved) historySaved = false;
        const batchResults = data.results || [];
        batchResults.forEach((r) => {
          if (r.ok) ok++;
          else fail++;
          allResults.push(r);
        });
        done += batch.length;
        setProgress({ done, total, ok, fail });
        setResults([...allResults]);
      }

      if (!historySaved)
        alert('El historial quedó incompleto. Revisa los resultados antes de reenviar.');
      await loadHistory();
    } catch (err) {
      alert(err.message || 'Ocurrió un error al enviar.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="send-cert-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Enviar Certificados por Correo"
    >
      <div className="send-cert-modal">
        <div className="send-cert-header">
          <h2>Enviar certificados</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="send-cert-close"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="send-cert-body">
          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-sender">
              Remitente
            </label>
            <select
              id="cert-sender"
              className="send-cert-input"
              value={senderKey}
              onChange={(e) => setSenderKey(e.target.value)}
              disabled={sending}
            >
              <option value="events">Coordinación de Eventos</option>
              <option value="hr">Talento Humano</option>
            </select>
          </div>

          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-signer">
              Nombre del firmante (opcional)
            </label>
            <input
              id="cert-signer"
              type="text"
              className="send-cert-input"
              placeholder="Nombre y área"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              disabled={sending}
            />
          </div>

          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-file">
              Lista de destinatarios (<code>.xlsx</code> o <code>.csv</code>) con columnas:{' '}
              <strong>correo</strong>, <strong>nombre</strong>, <strong>evento</strong> (opcional:{' '}
              <code>dni</code>)
            </label>
            <input
              id="cert-file"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              disabled={sending}
            />
            {fileName && (
              <p className="send-cert-meta">
                Archivo: <strong>{fileName}</strong> — {rows.length} destinatarios detectados
              </p>
            )}
          </div>

          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-subject">
              Asunto del correo
            </label>
            <input
              id="cert-subject"
              type="text"
              className="send-cert-input"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={sending}
            />
          </div>

          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-message">
              Mensaje (variables: <code>{'{nombre}'}</code>, <code>{'{evento}'}</code>,{' '}
              <code>{'{link}'}</code>)
            </label>
            <textarea
              id="cert-message"
              rows={5}
              className="send-cert-textarea"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={sending}
            />
          </div>

          <div className="send-cert-section">
            <label className="send-cert-label" htmlFor="cert-signature">
              Firma en HTML (opcional)
            </label>
            <textarea
              id="cert-signature"
              rows={3}
              className="send-cert-textarea"
              placeholder="<table>...</table> o <div>...</div>"
              value={signatureHtml}
              onChange={(e) => setSignatureHtml(e.target.value)}
              disabled={sending}
            />
          </div>

          {progress.total > 0 && (
            <div className="send-cert-progress" role="status">
              <p>
                <progress value={progress.done} max={progress.total} aria-label="Progreso del envío" />
                {progress.done} de {progress.total} · Enviados {progress.ok} · Fallidos {progress.fail}
              </p>
            </div>
          )}

          {results.some((r) => !r.ok) && (
            <div className="send-cert-errors">
              <strong>Errores detectados:</strong>
              <ul>
                {results
                  .filter((r) => !r.ok)
                  .map((r, idx) => (
                    <li key={idx}>
                      {r.nombre || r.email} ({r.email}): {r.error}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <div className="send-cert-actions">
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || rows.length === 0}
              className="send-cert-btn-primary"
            >
              {sending
                ? `Enviando (${progress.done}/${progress.total})...`
                : rows.length === 1
                  ? 'Enviar 1 certificado'
                  : `Enviar ${rows.length} certificados`}
            </button>
          </div>

          <hr className="send-cert-divider" />

          <div className="send-cert-history">
            <h3>Historial de envíos</h3>
            {historyError ? (
              <p className="send-cert-hint">{historyError}</p>
            ) : history.length === 0 ? (
              <p className="send-cert-hint">Aún no hay envíos registrados.</p>
            ) : (
              <div className="send-cert-table-wrap">
                <table className="send-cert-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Evento</th>
                      <th>Enviados</th>
                      <th>Fallidos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td>{new Date(h.created_at).toLocaleString('es-PE')}</td>
                        <td>{h.evento}</td>
                        <td>{h.total_enviados}</td>
                        <td>{h.total_fallidos}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <style jsx>{`
        .send-cert-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1200;
          padding: 1rem;
        }
        .send-cert-modal {
          background: #fff;
          border-radius: 12px;
          width: min(100%, 720px);
          max-height: 90vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
        }
        .send-cert-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem 1.4rem;
          border-bottom: 1px solid #e2e8f0;
        }
        .send-cert-header h2 {
          margin: 0;
          font-size: 1.2rem;
          color: #0f172a;
        }
        .send-cert-close {
          background: none;
          border: none;
          font-size: 1.6rem;
          cursor: pointer;
          color: #64748b;
        }
        .send-cert-body {
          padding: 1.2rem 1.4rem;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 1.3rem;
        }
        .send-cert-label {
          display: block;
          font-size: 0.9rem;
          font-weight: 600;
          margin-bottom: 0.4rem;
          color: #1e293b;
        }
        .send-cert-input,
        .send-cert-textarea {
          width: 100%;
          padding: 0.6rem 0.75rem;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          font-size: 0.92rem;
        }
        .send-cert-meta,
        .send-cert-hint {
          margin: 0.4rem 0 0;
          font-size: 0.85rem;
          color: #475569;
        }
        .send-cert-progress progress {
          width: 100%;
          accent-color: #412bfd;
          display: block;
          margin-bottom: 0.6rem;
        }
        .send-cert-progress {
          background: #f1f5f9;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          font-size: 0.9rem;
        }
        .send-cert-errors {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #991b1b;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          font-size: 0.85rem;
        }
        .send-cert-errors ul {
          margin: 0.4rem 0 0;
          padding-left: 1.2rem;
        }
        .send-cert-actions {
          display: flex;
          justify-content: flex-end;
        }
        .send-cert-btn-primary {
          background: #412bfd;
          color: #fff;
          border: none;
          padding: 0.7rem 1.3rem;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
        }
        .send-cert-btn-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .send-cert-divider {
          border: 0;
          border-top: 1px solid #e2e8f0;
          margin: 0.5rem 0;
        }
        .send-cert-history h3 {
          margin: 0 0 0.5rem;
          font-size: 1rem;
          color: #0f172a;
        }
        .send-cert-table-wrap {
          overflow-x: auto;
          overscroll-behavior: contain;
        }
        .send-cert-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.85rem;
        }
        .send-cert-table th,
        .send-cert-table td {
          text-align: left;
          padding: 0.45rem 0.6rem;
          border-bottom: 1px solid #e2e8f0;
        }
      `}</style>
    </div>
  );
}
