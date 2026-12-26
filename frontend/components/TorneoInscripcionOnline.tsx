'use client';

import React, { useEffect, useState } from 'react';
import { Trophy, X, Upload, CheckCircle2, CreditCard, Landmark } from 'lucide-react';

interface Props {
  subdomain: string;
  torneoId: number;
  torneoNombre: string;
  modalidad: string;
  precioInscripcion: number;
  cuposDisponibles: number;
  mpActivo?: boolean;
}

export default function TorneoInscripcionOnline({
  subdomain,
  torneoId,
  torneoNombre,
  modalidad,
  precioInscripcion,
  cuposDisponibles,
  mpActivo = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [restricciones, setRestricciones] = useState('');
  const [metodoPago, setMetodoPago] = useState<'mercadopago' | 'transferencia'>('transferencia');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [equipoId, setEquipoId] = useState<number | null>(null);
  const [datosTransferencia, setDatosTransferencia] = useState<{
    banco_nombre?: string;
    banco_cbu?: string;
    banco_alias?: string;
    banco_titular?: string;
    monto?: number;
  } | null>(null);
  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [comprobanteEnviado, setComprobanteEnviado] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('comprobante');
    if (!token) return;
    fetch(`/api/torneos/inscripcion/${encodeURIComponent(token)}`, {
      headers: { Accept: 'application/json', 'X-Tenant-ID': subdomain },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.data?.id) {
          setEquipoId(res.data.id);
          if (res.datos_transferencia) {
            setDatosTransferencia(res.datos_transferencia);
          }
          setOpen(true);
        }
      })
      .catch(() => {});
  }, [subdomain]);

  const resetAndClose = () => {
    setOpen(false);
    setComprobanteEnviado(false);
    setDatosTransferencia(null);
    setEquipoId(null);
    setComprobanteFile(null);
    setError('');
    setNombre('');
    setEmail('');
    setTelefono('');
    setRestricciones('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/torneos/${torneoId}/inscribirse-online`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Tenant-ID': subdomain,
        },
        body: JSON.stringify({
          nombre,
          contacto_email: email || undefined,
          contacto_telefono: telefono || undefined,
          restricciones_horarias: restricciones || undefined,
          metodo_pago: metodoPago,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'No se pudo completar la inscripción.');
        return;
      }

      if (data.init_point) {
        window.location.href = data.init_point;
        return;
      }

      setEquipoId(data.data?.id ?? null);
      if (data.datos_transferencia) {
        setDatosTransferencia(data.datos_transferencia);
      } else {
        setComprobanteEnviado(true);
      }
    } catch {
      setError('Error de conexión al registrar la inscripción.');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadComprobante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipoId || !comprobanteFile) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('comprobante', comprobanteFile);
      const res = await fetch(`/api/torneos/equipos/${equipoId}/comprobante`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Tenant-ID': subdomain,
        },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Error al subir el comprobante.');
        return;
      }
      setComprobanteEnviado(true);
    } catch {
      setError('Error de conexión al subir el comprobante.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {cuposDisponibles > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg transition"
        >
          <Trophy className="w-4 h-4" />
          Inscribirme Online
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Inscripción: {torneoNombre}</h3>
              <button
                type="button"
                onClick={resetAndClose}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-3 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                {error}
              </div>
            )}

            {comprobanteEnviado ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <p className="font-bold text-white">¡Inscripción registrada!</p>
                <p className="text-xs text-slate-400">
                  Tu comprobante quedó en revisión. El club confirmará tu lugar a la brevedad.
                </p>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
                >
                  Cerrar
                </button>
              </div>
            ) : datosTransferencia ? (
              <form onSubmit={handleUploadComprobante} className="space-y-4">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                  <p className="font-bold text-amber-400">Datos para Transferencia (${Number(datosTransferencia.monto || 0).toLocaleString()})</p>
                  {datosTransferencia.banco_nombre && <p>Banco: {datosTransferencia.banco_nombre}</p>}
                  {datosTransferencia.banco_titular && <p>Titular: {datosTransferencia.banco_titular}</p>}
                  {datosTransferencia.banco_cbu && <p>CBU: {datosTransferencia.banco_cbu}</p>}
                  {datosTransferencia.banco_alias && <p>Alias: {datosTransferencia.banco_alias}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Adjuntar Comprobante (JPG, PNG, PDF)
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    required
                    onChange={(e) => setComprobanteFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !comprobanteFile}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  {loading ? 'Subiendo...' : 'Enviar Comprobante'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {modalidad === 'individual' ? 'Tu Nombre Completo' : 'Nombre del Equipo / Pareja'}
                  </label>
                  <input
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder={modalidad === 'individual' ? 'Ej: Juan Pérez' : 'Ej: Los Galácticos'}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jugador@email.com"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">WhatsApp</label>
                    <input
                      type="text"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="1144556677"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Restricciones horarias (opcional)
                  </label>
                  <input
                    type="text"
                    value={restricciones}
                    onChange={(e) => setRestricciones(e.target.value)}
                    placeholder="Ej: Solo después de las 19 hs"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>

                {precioInscripcion > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Medio de Pago (${Number(precioInscripcion).toLocaleString()})
                    </label>
                    <div className={`grid ${mpActivo ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                      <button
                        type="button"
                        onClick={() => setMetodoPago('transferencia')}
                        className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-semibold ${
                          metodoPago === 'transferencia'
                            ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5" />
                        Transferencia
                      </button>
                      {mpActivo && (
                        <button
                          type="button"
                          onClick={() => setMetodoPago('mercadopago')}
                          className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-semibold ${
                            metodoPago === 'mercadopago'
                              ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Mercado Pago
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-50"
                >
                  {loading ? 'Procesando...' : 'Confirmar Inscripción'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
