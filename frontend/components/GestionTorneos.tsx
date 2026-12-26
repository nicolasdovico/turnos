'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Trophy, Plus, Users, Calendar, Share2, CheckCircle2, AlertCircle, DollarSign } from 'lucide-react';

interface DeporteOption {
  id?: number;
  nombre: string;
  slug: string;
}

interface EquipoTorneo {
  id: number;
  capitan_id?: number | null;
  nombre: string;
  jugador_1_nombre?: string;
  jugador_2_nombre?: string;
  jugadores?: Array<{ nombre: string; telefono?: string }>;
  contacto_telefono?: string;
  restricciones_horarias?: string;
  estado_pago?: 'pendiente' | 'senado' | 'en_revision' | 'pagado';
  monto_pagado?: number;
  comprobante_url?: string | null;
  puntos: number;
  partidos_jugados: number;
  partidos_ganados: number;
  partidos_empatados: number;
  partidos_perdidos: number;
  sets_favor: number;
  sets_contra: number;
  diferencia_sets: number;
}

interface PartidoTorneo {
  id: number;
  ronda: number;
  posicion_llave?: number;
  fase?: string;
  cancha_id?: number;
  turno_id?: number;
  fecha?: string;
  hora?: string;
  equipo_local_id?: number;
  equipo_visitante_id?: number;
  ganador_id?: number;
  score_local?: number;
  score_visitante?: number;
  resultado_detalle?: { sets?: Array<{ local: number; visitante: number }> };
  es_walkover?: boolean;
  estado: string;
}

interface Torneo {
  id: number;
  nombre: string;
  slug: string;
  deporte: string;
  modalidad: 'individual' | 'parejas' | 'equipos';
  sistema_puntuacion: 'sets_games' | 'goles_puntos';
  permite_empate: boolean;
  formato: string;
  categoria?: string;
  max_equipos: number;
  precio_inscripcion: number;
  fecha_inicio?: string;
  reglas?: string;
  premios?: string;
  estado: string;
  equipos_count?: number;
  equipos_en_revision_count?: number;
  equipos?: EquipoTorneo[];
  partidos?: PartidoTorneo[];
}

interface GestionTorneosProps {
  subdomain: string;
  token: string | null;
  canchas?: Array<{ id: number; nombre: string }>;
}

export default function GestionTorneos({ subdomain, token, canchas: initialCanchas = [] }: GestionTorneosProps) {
  const [torneos, setTorneos] = useState<Torneo[]>([]);
  const [deportes, setDeportes] = useState<DeporteOption[]>([]);
  const [selectedTorneo, setSelectedTorneo] = useState<Torneo | null>(null);
  const [canchas, setCanchas] = useState<Array<{ id: number; nombre: string }>>(initialCanchas);
  const [editingPartidoId, setEditingPartidoId] = useState<number | null>(null);
  const [progForm, setProgForm] = useState({ cancha_id: '', fecha: '', hora: '' });
  const [slotsDisponibles, setSlotsDisponibles] = useState<Array<{ hora_inicio: string; disponible: boolean; motivo?: string; es_fijo?: boolean }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [resPartidoId, setResPartidoId] = useState<number | null>(null);
  const [resError, setResError] = useState<string>('');
  const [resForm, setResForm] = useState({ score_local: 0, score_visitante: 0 });
  const [setsForm, setSetsForm] = useState([
    { local: '', visitante: '' },
    { local: '', visitante: '' },
    { local: '', visitante: '' },
  ]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingTorneoId, setEditingTorneoId] = useState<number | null>(null);
  const [bajaEquipo, setBajaEquipo] = useState<EquipoTorneo | null>(null);
  const [bajaAccionPago, setBajaAccionPago] = useState<'retener' | 'billetera' | 'devolucion_manual'>('retener');
  const [bajaEmailUsuario, setBajaEmailUsuario] = useState('');
  const [bajaError, setBajaError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [form, setForm] = useState({
    nombre: '',
    deporte: '',
    modalidad: 'parejas' as 'individual' | 'parejas' | 'equipos',
    sistema_puntuacion: 'sets_games' as 'sets_games' | 'goles_puntos',
    permite_empate: false,
    formato: 'eliminacion_directa',
    categoria: 'Libre',
    max_equipos: 8,
    precio_inscripcion: 0,
    fecha_inicio: '',
    reglas: '',
    premios: '',
  });

  const [inscripcion, setInscripcion] = useState({
    nombre: '',
    jugador_1_nombre: '',
    jugador_2_nombre: '',
    contacto_telefono: '',
    restricciones_horarias: '',
  });

  const headers = useCallback(() => ({
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Tenant-ID': subdomain,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }), [subdomain, token]);

  useEffect(() => {
    if (initialCanchas.length > 0) {
      setCanchas(initialCanchas);
    }
  }, [initialCanchas]);

  useEffect(() => {
    if (!editingPartidoId || !progForm.cancha_id || !progForm.fecha) {
      setSlotsDisponibles([]);
      return;
    }
    setLoadingSlots(true);
    fetch(`/api/canchas/${progForm.cancha_id}/disponibilidad?fecha=${progForm.fecha}`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const raw = j?.data?.slots || j?.slots || j?.data || [];
        setSlotsDisponibles(Array.isArray(raw) ? raw : []);
      })
      .catch(() => setSlotsDisponibles([]))
      .finally(() => setLoadingSlots(false));
  }, [editingPartidoId, progForm.cancha_id, progForm.fecha, headers]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, dRes] = await Promise.all([
        fetch('/api/torneos', { headers: headers() }),
        fetch('/api/torneos/deportes-disponibles', { headers: headers() }),
      ]);
      if (tRes.ok) {
        const tJson = await tRes.json();
        setTorneos(tJson.data || []);
      }
      if (dRes.ok) {
        const dJson = await dRes.json();
        const list = dJson.data || [];
        setDeportes(list);
        if (list.length > 0 && !form.deporte) {
          setForm((prev) => ({ ...prev, deporte: list[0].nombre }));
        }
      }
    } catch {
      setFeedback({ type: 'err', msg: 'Error cargando torneos.' });
    } finally {
      setLoading(false);
    }
  }, [headers, form.deporte]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreateTorneo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingTorneoId ? `/api/torneos/${editingTorneoId}` : '/api/torneos';
      const method = editingTorneoId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: headers(),
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Error al guardar torneo');
      setShowCreate(false);
      setEditingTorneoId(null);
      setFeedback({ type: 'ok', msg: editingTorneoId ? 'Torneo actualizado con éxito.' : 'Torneo creado con éxito.' });
      fetchData();
    } catch {
      setFeedback({ type: 'err', msg: 'No se pudo guardar el torneo.' });
    }
  };

  const handleSelectTorneo = async (id: number) => {
    const res = await fetch(`/api/torneos/${id}`, { headers: headers() });
    if (res.ok) {
      const json = await res.json();
      setSelectedTorneo(json.data);
    }
  };

  const handleInscribir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/${selectedTorneo.id}/equipos`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(inscripcion),
    });
    if (res.ok) {
      setInscripcion({ nombre: '', jugador_1_nombre: '', jugador_2_nombre: '', contacto_telefono: '', restricciones_horarias: '' });
      setFeedback({ type: 'ok', msg: 'Inscripción registrada.' });
      handleSelectTorneo(selectedTorneo.id);
    } else {
      setFeedback({ type: 'err', msg: 'No se pudo inscribir (verificá el cupo).' });
    }
  };

  const handleMarcarPagado = async (equipoId: number) => {
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/equipos/${equipoId}/pago`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        estado_pago: 'pagado',
        monto_pagado: selectedTorneo.precio_inscripcion || 0,
        metodo_pago: 'efectivo',
      }),
    });
    if (res.ok) {
      setFeedback({ type: 'ok', msg: 'Pago de inscripción registrado.' });
      handleSelectTorneo(selectedTorneo.id);
    }
  };

  const handleAprobarPago = async (equipoId: number) => {
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/equipos/${equipoId}/aprobar-pago`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ monto_pagado: selectedTorneo.precio_inscripcion || 0 }),
    });
    if (res.ok) {
      setFeedback({ type: 'ok', msg: 'Pago de inscripción aprobado.' });
      handleSelectTorneo(selectedTorneo.id);
    }
  };

  const handleRechazarPago = async (equipoId: number) => {
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/equipos/${equipoId}/rechazar-pago`, {
      method: 'POST',
      headers: headers(),
    });
    if (res.ok) {
      setFeedback({ type: 'ok', msg: 'Comprobante rechazado.' });
      handleSelectTorneo(selectedTorneo.id);
    }
  };

  const handleConfirmarBaja = async () => {
    if (!selectedTorneo || !bajaEquipo) return;
    setBajaError(null);
    try {
      const res = await fetch(`/api/torneos/equipos/${bajaEquipo.id}/baja`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          accion_pago: bajaAccionPago,
          ...(bajaAccionPago === 'billetera' && !bajaEquipo.capitan_id ? { email_usuario: bajaEmailUsuario } : {}),
        }),
      });
      if (res.ok) {
        setBajaEquipo(null);
        setBajaEmailUsuario('');
        setFeedback({ type: 'ok', msg: 'Inscripto dado de baja.' });
        handleSelectTorneo(selectedTorneo.id);
      } else {
        const errJson = await res.json().catch(() => null);
        setBajaError(errJson?.message || `Error ${res.status}: No se pudo dar de baja al inscripto.`);
      }
    } catch {
      setBajaError('Error de conexión al intentar dar de baja al inscripto.');
    }
  };

  const handleGenerarFixture = async () => {
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/${selectedTorneo.id}/generar-fixture`, {
      method: 'POST',
      headers: headers(),
    });
    if (res.ok) {
      setFeedback({ type: 'ok', msg: 'Fixture generado exitosamente.' });
      handleSelectTorneo(selectedTorneo.id);
    }
  };

  const handleProgramarPartido = async (e: React.FormEvent, partidoId: number) => {
    e.preventDefault();
    if (!selectedTorneo) return;
    const res = await fetch(`/api/torneos/partidos/${partidoId}/programar`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        cancha_id: Number(progForm.cancha_id),
        fecha: progForm.fecha,
        hora: progForm.hora,
      }),
    });
    if (res.ok) {
      setEditingPartidoId(null);
      setFeedback({ type: 'ok', msg: 'Partido programado y cancha bloqueada en la grilla.' });
      handleSelectTorneo(selectedTorneo.id);
    } else {
      setFeedback({ type: 'err', msg: 'No se pudo programar (verificá disponibilidad de la cancha).' });
    }
  };

  const handleGuardarResultado = async (e: React.FormEvent, partidoId: number, esWalkover = false) => {
    e.preventDefault();
    if (!selectedTorneo) return;

    let scoreLocal = Number(resForm.score_local);
    let scoreVisitante = Number(resForm.score_visitante);
    let resultadoDetalle: Record<string, unknown> | undefined;
    let resultadoLocalStr: string | undefined;
    let resultadoVisitanteStr: string | undefined;

    if (!esWalkover && selectedTorneo.sistema_puntuacion === 'sets_games') {
      const validSets = setsForm.filter((s) => s.local !== '' && s.visitante !== '');
      scoreLocal = validSets.filter((s) => Number(s.local) > Number(s.visitante)).length;
      scoreVisitante = validSets.filter((s) => Number(s.visitante) > Number(s.local)).length;
      resultadoDetalle = { sets: validSets.map((s) => ({ local: Number(s.local), visitante: Number(s.visitante) })) };
      resultadoLocalStr = validSets.map((s) => s.local).join('-');
      resultadoVisitanteStr = validSets.map((s) => s.visitante).join('-');
    }

    const res = await fetch(`/api/torneos/partidos/${partidoId}/resultado`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        score_local: scoreLocal,
        score_visitante: scoreVisitante,
        resultado_local: resultadoLocalStr,
        resultado_visitante: resultadoVisitanteStr,
        resultado_detalle: resultadoDetalle,
        es_walkover: esWalkover,
      }),
    });
    if (res.ok) {
      setResPartidoId(null);
      setResError('');
      setFeedback({ type: 'ok', msg: 'Resultado cargado exitosamente.' });
      handleSelectTorneo(selectedTorneo.id);
    } else {
      const errData = await res.json().catch(() => ({}));
      const msg = errData.message || 'No se pudo guardar el resultado.';
      setResError(msg);
      setFeedback({ type: 'err', msg });
    }
  };

  const handleShareWhatsApp = (torneo: Torneo) => {
    const url = `${window.location.origin}/torneos/${torneo.slug}`;
    const text = encodeURIComponent(`🏆 *${torneo.nombre}* (${torneo.deporte})\nSeguí el cuadro, fixture y resultados en vivo acá:\n${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            Gestor de Torneos &amp; Fixtures (Multideporte)
          </h2>
          <p className="text-sm text-slate-500">
            Organizá torneos de {deportes.map((d) => d.nombre).join(', ') || 'tus disciplinas'}, cobrá inscripciones y bloqueá canchas automáticamente.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
        >
          <Plus className="w-4 h-4" />
          Nuevo Torneo
        </button>
      </div>

      {feedback && (
        <div className={`p-3 rounded-lg text-sm flex items-center gap-2 ${feedback.type === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {torneos.some((t) => (t.equipos_en_revision_count || 0) > 0) && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            ⚠️ Tenés <strong>{torneos.reduce((acc, t) => acc + (t.equipos_en_revision_count || 0), 0)}</strong> inscripción(es) con comprobante pendiente de revisión.
          </span>
          <button
            type="button"
            onClick={() => {
              const pendiente = torneos.find((t) => (t.equipos_en_revision_count || 0) > 0);
              if (pendiente) handleSelectTorneo(pendiente.id);
            }}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
          >
            Revisar ahora
          </button>
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateTorneo} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h3 className="font-semibold text-slate-800">{editingTorneoId ? 'Editar Torneo' : 'Crear Torneo'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Nombre del torneo</span>
              <input
                required
                placeholder="Ej: Copa Apertura 2026"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Deporte</span>
              <select
                aria-label="Deporte"
                value={form.deporte}
                onChange={(e) => setForm({ ...form, deporte: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              >
                {deportes.map((d) => (
                  <option key={d.slug} value={d.nombre}>{d.nombre}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Modalidad</span>
              <select
                aria-label="Modalidad"
                value={form.modalidad}
                onChange={(e) => setForm({ ...form, modalidad: e.target.value as 'individual' | 'parejas' | 'equipos' })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              >
                <option value="individual">Individual / Singles</option>
                <option value="parejas">Parejas / Dobles</option>
                <option value="equipos">Equipos con plantel</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Sistema de puntuación</span>
              <select
                aria-label="Sistema de puntuación"
                value={form.sistema_puntuacion}
                onChange={(e) => setForm({ ...form, sistema_puntuacion: e.target.value as 'sets_games' | 'goles_puntos' })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              >
                <option value="sets_games">Sets / Games (Pádel, Tenis, Vóley)</option>
                <option value="goles_puntos">Goles / Puntos (Fútbol, Básquet)</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Formato</span>
              <select
                aria-label="Formato"
                value={form.formato}
                onChange={(e) => setForm({ ...form, formato: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              >
                <option value="eliminacion_directa">Eliminación Directa (Playoffs)</option>
                <option value="todos_contra_todos">Todos contra Todos (Liga)</option>
                <option value="fase_grupos">Fase de Grupos + Playoffs</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Precio de inscripción ($)</span>
              <input
                type="number"
                min={0}
                placeholder="0"
                value={form.precio_inscripcion}
                onChange={(e) => setForm({ ...form, precio_inscripcion: Number(e.target.value) })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Fecha de comienzo</span>
              <input
                type="date"
                value={form.fecha_inicio}
                onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Cupo máximo</span>
              <select
                aria-label="Cupo máximo"
                value={form.max_equipos}
                onChange={(e) => setForm({ ...form, max_equipos: Number(e.target.value) })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              >
                {[4, 8, 16, 32].map((n) => (
                  <option key={n} value={n}>{n} participantes</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Categoría</span>
              <input
                placeholder="Ej: Libre, 6ta, Sub-21"
                value={form.categoria}
                onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Reglamento (opcional)</span>
              <textarea
                placeholder="Reglamento del torneo (opcional)"
                value={form.reglas}
                onChange={(e) => setForm({ ...form, reglas: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
                rows={2}
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Premios (opcional)</span>
              <textarea
                placeholder="Premios (1°, 2° puesto, etc.)"
                value={form.premios}
                onChange={(e) => setForm({ ...form, premios: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm text-slate-900"
                rows={2}
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold">Guardar Torneo</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Cargando torneos...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {torneos.map((t) => (
            <div key={t.id} className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800">{t.deporte} • {t.modalidad}</span>
                  <div className="flex items-center gap-1.5">
                    {(t.equipos_en_revision_count || 0) > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {t.equipos_en_revision_count} por revisar
                      </span>
                    )}
                    <span className="text-xs text-slate-500">{t.equipos_count ?? 0}/{t.max_equipos} inscriptos</span>
                  </div>
                </div>
                <h4 className="font-bold text-slate-900 mt-2">{t.nombre}</h4>
                <p className="text-xs text-slate-500 mt-1">Inscripción: ${t.precio_inscripcion}</p>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleSelectTorneo(t.id)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  Administrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTorneoId(t.id);
                    setForm({
                      nombre: t.nombre,
                      deporte: t.deporte,
                      modalidad: t.modalidad || 'parejas',
                      sistema_puntuacion: t.sistema_puntuacion || 'sets_games',
                      permite_empate: Boolean(t.permite_empate),
                      formato: t.formato || 'eliminacion_directa',
                      categoria: t.categoria || 'Libre',
                      max_equipos: t.max_equipos || 8,
                      precio_inscripcion: Number(t.precio_inscripcion || 0),
                      fecha_inicio: t.fecha_inicio ? String(t.fecha_inicio).slice(0, 10) : '',
                      reglas: t.reglas || '',
                      premios: t.premios || '',
                    });
                    setShowCreate(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium hover:bg-slate-200"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleShareWhatsApp(t)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-medium"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedTorneo && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-slate-900">{selectedTorneo.nombre} — Gestión</h3>
            {(() => {
              const inscriptosCount = selectedTorneo.equipos?.length ?? 0;
              const cupoCompleto = inscriptosCount >= selectedTorneo.max_equipos;
              const yaTieneFixture = (selectedTorneo.partidos?.length ?? 0) > 0;
              return (
                <>
                <button
                  type="button"
                  disabled={!cupoCompleto || yaTieneFixture}
                  onClick={handleGenerarFixture}
                  title={
                    yaTieneFixture
                      ? 'El fixture ya fue generado'
                      : cupoCompleto
                      ? 'Generar cuadro de llaves'
                      : `Faltan ${selectedTorneo.max_equipos - inscriptosCount} inscriptos para completar el cupo`
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs font-semibold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  {yaTieneFixture
                    ? 'Fixture generado'
                    : cupoCompleto
                    ? 'Generar Fixture / Llaves'
                    : `Generar Fixture (${inscriptosCount}/${selectedTorneo.max_equipos})`}
                </button>
                {yaTieneFixture && !(selectedTorneo.partidos || []).some((p) => p.estado === 'finalizado') && (
                  <button
                    type="button"
                    onClick={handleGenerarFixture}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold"
                  >
                    Regenerar
                  </button>
                )}
                </>
              );
            })()}
          </div>

          <form onSubmit={handleInscribir} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg">
            <input
              required
              placeholder={selectedTorneo.modalidad === 'individual' ? 'Nombre del jugador' : 'Nombre del equipo / pareja'}
              value={inscripcion.nombre}
              onChange={(e) => setInscripcion({ ...inscripcion, nombre: e.target.value })}
              className="border rounded px-2.5 py-1.5 text-sm bg-white"
            />
            <input
              placeholder="Teléfono / WhatsApp"
              value={inscripcion.contacto_telefono}
              onChange={(e) => setInscripcion({ ...inscripcion, contacto_telefono: e.target.value })}
              className="border rounded px-2.5 py-1.5 text-sm bg-white"
            />
            <input
              placeholder="Restricciones horarias (opcional)"
              value={inscripcion.restricciones_horarias}
              onChange={(e) => setInscripcion({ ...inscripcion, restricciones_horarias: e.target.value })}
              className="border rounded px-2.5 py-1.5 text-sm bg-white"
            />
            <button
              type="submit"
              disabled={(selectedTorneo.equipos?.length ?? 0) >= selectedTorneo.max_equipos}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-emerald-600 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Users className="w-4 h-4" />
              {(selectedTorneo.equipos?.length ?? 0) >= selectedTorneo.max_equipos ? 'Cupo completo' : 'Inscribir'}
            </button>
          </form>

          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-700">Inscriptos ({selectedTorneo.equipos?.length ?? 0})</h4>
            {(selectedTorneo.equipos || []).map((eq) => (
              <div key={eq.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-100 text-sm">
                <div>
                  <span className="font-medium text-slate-900">{eq.nombre}</span>
                  {eq.restricciones_horarias && (
                    <span className="ml-2 text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded">⏰ {eq.restricciones_horarias}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                    eq.estado_pago === 'pagado'
                      ? 'bg-emerald-100 text-emerald-800'
                      : eq.estado_pago === 'en_revision'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                    {eq.estado_pago === 'en_revision' ? 'en revisión' : (eq.estado_pago || 'pendiente')}
                  </span>
                  {eq.comprobante_url && (
                    <a
                      href={eq.comprobante_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-sky-600 hover:underline font-medium"
                    >
                      Ver comprobante
                    </a>
                  )}
                  {eq.estado_pago === 'en_revision' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAprobarPago(eq.id)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-xs font-medium"
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRechazarPago(eq.id)}
                        className="px-2 py-1 rounded bg-amber-600 text-white text-xs font-medium"
                      >
                        Rechazar
                      </button>
                    </>
                  )}
                  {eq.estado_pago !== 'pagado' && eq.estado_pago !== 'en_revision' && (
                    <button
                      type="button"
                      onClick={() => handleMarcarPagado(eq.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white text-xs"
                    >
                      <DollarSign className="w-3 h-3" />
                      Cobrar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setBajaEquipo(eq);
                      setBajaAccionPago('retener');
                    }}
                    className="px-2 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-medium"
                  >
                    Dar de baja
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200">
            <h4 className="text-sm font-semibold text-slate-700">
              Fixture / Cuadro de Llaves ({selectedTorneo.partidos?.length ?? 0} partidos)
            </h4>
            {(!selectedTorneo.partidos || selectedTorneo.partidos.length === 0) ? (
              <p className="text-xs text-slate-500">
                Todavía no hay partidos generados. Presioná &quot;Generar Fixture / Llaves&quot; cuando tengas los participantes inscriptos.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[...selectedTorneo.partidos]
                  .sort((a, b) => (a.ronda - b.ronda) || ((a.posicion_llave ?? a.id) - (b.posicion_llave ?? b.id)))
                  .map((p) => {
                  const local = selectedTorneo.equipos?.find((e) => e.id === p.equipo_local_id)?.nombre || 'Por definir';
                  const visitante = selectedTorneo.equipos?.find((e) => e.id === p.equipo_visitante_id)?.nombre || 'Por definir';
                  return (
                    <div key={p.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-sm space-y-1">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Ronda {p.ronda} {p.fase ? `• ${p.fase}` : ''}</span>
                        <span className="uppercase font-medium">{p.estado}</span>
                      </div>
                      <div className="font-semibold text-slate-900">
                        {local} <span className="text-slate-400 font-normal">vs</span> {visitante}
                      </div>
                      {(p.score_local !== null && p.score_local !== undefined) && (
                        <div className="text-xs text-emerald-700 font-medium">
                          Resultado: {p.score_local} - {p.score_visitante}{' '}
                          {p.resultado_detalle?.sets && p.resultado_detalle.sets.length > 0 && (
                            <span className="text-slate-600 font-normal">
                              ({p.resultado_detalle.sets.map((s) => `${s.local}-${s.visitante}`).join(', ')})
                            </span>
                          )}{' '}
                          {p.es_walkover ? '(W.O.)' : ''}
                        </div>
                      )}
                      {p.fecha && (
                        <div className="text-xs text-slate-500">
                          📅 {p.fecha.split('-').reverse().join('-')} {p.hora ? `• ${p.hora} hs` : ''}
                          {p.cancha_id && (
                            <span className="ml-1.5 font-medium text-indigo-700">
                              • 🏟️ {canchas.find((c) => c.id === p.cancha_id)?.nombre || `Cancha #${p.cancha_id}`}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 pt-2">
                        {p.estado !== 'finalizado' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPartidoId(editingPartidoId === p.id ? null : p.id);
                              setProgForm({
                                cancha_id: p.cancha_id ? String(p.cancha_id) : (canchas[0]?.id ? String(canchas[0].id) : ''),
                                fecha: p.fecha || '',
                                hora: p.hora || '18:00',
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 text-xs font-medium"
                          >
                            📅 Programar
                          </button>
                        )}
                        {p.equipo_local_id && p.equipo_visitante_id && p.fecha && p.hora && (
                          <button
                            type="button"
                            onClick={() => {
                              setResPartidoId(resPartidoId === p.id ? null : p.id);
                              setResForm({ score_local: p.score_local ?? 0, score_visitante: p.score_visitante ?? 0 });
                              setSetsForm([
                                { local: '', visitante: '' },
                                { local: '', visitante: '' },
                                { local: '', visitante: '' },
                              ]);
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-medium"
                          >
                            ✍️ Resultado
                          </button>
                        )}
                      </div>

                      {editingPartidoId === p.id && (
                        <form onSubmit={(e) => handleProgramarPartido(e, p.id)} className="mt-2 p-2.5 bg-white rounded border border-slate-200 space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              required
                              value={progForm.cancha_id}
                              onChange={(e) => setProgForm({ ...progForm, cancha_id: e.target.value, hora: '' })}
                              className="w-full border rounded px-2 py-1 text-xs"
                            >
                              <option value="">Seleccionar cancha...</option>
                              {canchas.map((c) => (
                                <option key={c.id} value={c.id}>{c.nombre}</option>
                              ))}
                            </select>
                            <input
                              type="date"
                              required
                              value={progForm.fecha}
                              onChange={(e) => setProgForm({ ...progForm, fecha: e.target.value, hora: '' })}
                              className="w-full border rounded px-2 py-1 text-xs"
                            />
                          </div>
                          {progForm.cancha_id && progForm.fecha && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-medium text-slate-600">Horarios del día:</div>
                              {loadingSlots ? (
                                <p className="text-[11px] text-slate-400">Cargando disponibilidad...</p>
                              ) : slotsDisponibles.length === 0 ? (
                                <p className="text-[11px] text-amber-600">No hay horarios configurados para ese día.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                  {slotsDisponibles.map((s) => {
                                    const isSelected = progForm.hora === s.hora_inicio;
                                    const labelOcupado = s.es_fijo ? 'Turno Fijo' : (s.motivo || 'Ocupado');
                                    return (
                                      <button
                                        key={s.hora_inicio}
                                        type="button"
                                        disabled={!s.disponible}
                                        onClick={() => setProgForm({ ...progForm, hora: s.hora_inicio })}
                                        className={`px-2 py-1 rounded text-[11px] font-medium border transition ${
                                          !s.disponible
                                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                            : isSelected
                                            ? 'bg-indigo-600 text-white border-indigo-600'
                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                        }`}
                                      >
                                        {s.hora_inicio} {!s.disponible ? `(${labelOcupado})` : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                          <button
                            type="submit"
                            disabled={!progForm.hora}
                            className="w-full py-1.5 rounded bg-indigo-600 disabled:bg-slate-300 text-white text-xs font-medium"
                          >
                            {progForm.hora ? `Guardar (${progForm.hora} hs) y Bloquear Cancha` : 'Seleccioná un horario disponible'}
                          </button>
                        </form>
                      )}

                      {resPartidoId === p.id && (
                        <form onSubmit={(e) => handleGuardarResultado(e, p.id, false)} className="mt-2 p-2.5 bg-white rounded border border-slate-200 space-y-2">
                          {resError && (
                            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{resError}</span>
                            </div>
                          )}
                          {selectedTorneo.sistema_puntuacion === 'sets_games' ? (
                            <div className="space-y-1.5 text-xs">
                              <div className="text-[11px] font-medium text-slate-600">Games por Set (ej: 6-4, 6-3):</div>
                              {setsForm.map((s, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span className="w-10 text-slate-500">Set {idx + 1}:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={s.local}
                                    onChange={(e) => {
                                      const next = [...setsForm];
                                      next[idx] = { ...next[idx], local: e.target.value };
                                      setSetsForm(next);
                                    }}
                                    className="w-14 border rounded px-2 py-1"
                                    placeholder="L"
                                  />
                                  <span>-</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={s.visitante}
                                    onChange={(e) => {
                                      const next = [...setsForm];
                                      next[idx] = { ...next[idx], visitante: e.target.value };
                                      setSetsForm(next);
                                    }}
                                    className="w-14 border rounded px-2 py-1"
                                    placeholder="V"
                                  />
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs">
                              <input
                                type="number"
                                min={0}
                                value={resForm.score_local}
                                onChange={(e) => setResForm({ ...resForm, score_local: Number(e.target.value) })}
                                className="w-16 border rounded px-2 py-1"
                                placeholder="Local"
                              />
                              <span>vs</span>
                              <input
                                type="number"
                                min={0}
                                value={resForm.score_visitante}
                                onChange={(e) => setResForm({ ...resForm, score_visitante: Number(e.target.value) })}
                                className="w-16 border rounded px-2 py-1"
                                placeholder="Visitante"
                              />
                            </div>
                          )}
                          <div className="flex gap-2">
                            <button type="submit" className="flex-1 py-1 rounded bg-emerald-600 text-white text-xs font-medium">
                              Guardar Resultado
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleGuardarResultado(e, p.id, true)}
                              className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 text-xs font-medium"
                            >
                              W.O.
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(selectedTorneo.formato !== 'eliminacion_directa' && selectedTorneo.equipos && selectedTorneo.equipos.length > 0) && (
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <h4 className="text-sm font-semibold text-slate-700">Tabla de Posiciones</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Participante / Equipo</th>
                      <th className="py-2 px-2 text-center">PJ</th>
                      <th className="py-2 px-2 text-center">PG</th>
                      {selectedTorneo.permite_empate && <th className="py-2 px-2 text-center">PE</th>}
                      <th className="py-2 px-2 text-center">PP</th>
                      <th className="py-2 px-2 text-center">Dif</th>
                      <th className="py-2 pl-2 text-center font-bold">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTorneo.equipos
                      .filter((eq) => eq.estado_pago !== 'en_revision')
                      .sort((a, b) => (b.puntos - a.puntos) || (b.diferencia_sets - a.diferencia_sets))
                      .map((eq) => (
                        <tr key={eq.id} className="border-b border-slate-100">
                          <td className="py-2 pr-3 font-medium text-slate-900">{eq.nombre}</td>
                          <td className="py-2 px-2 text-center">{eq.partidos_jugados}</td>
                          <td className="py-2 px-2 text-center">{eq.partidos_ganados}</td>
                          {selectedTorneo.permite_empate && <td className="py-2 px-2 text-center">{eq.partidos_empatados}</td>}
                          <td className="py-2 px-2 text-center">{eq.partidos_perdidos}</td>
                          <td className="py-2 px-2 text-center">{eq.diferencia_sets}</td>
                          <td className="py-2 pl-2 text-center font-bold text-emerald-700">{eq.puntos}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
      {bajaEquipo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Dar de baja inscripto</h3>
            <p className="text-sm text-slate-600">
              ¿Confirmás dar de baja a <span className="font-semibold text-slate-900">{bajaEquipo.nombre}</span> del torneo?
            </p>
            {(bajaEquipo.estado_pago === 'pagado' || bajaEquipo.estado_pago === 'senado') && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                <p className="text-xs font-semibold text-amber-900">
                  {Number(bajaEquipo.monto_pagado || 0) > 0
                    ? `Ya abonó $${Number(bajaEquipo.monto_pagado).toLocaleString()}. ¿Qué hacemos con el dinero?`
                    : 'El inscripto figura como abonado. ¿Qué hacemos con la inscripción?'}
                </p>
                <div className="space-y-1.5 text-xs text-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="bajaAccion" checked={bajaAccionPago === 'retener'} onChange={() => setBajaAccionPago('retener')} />
                    <span>Retener inscripción (sin devolución)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bajaAccion"
                      checked={bajaAccionPago === 'billetera'}
                      onChange={() => setBajaAccionPago('billetera')}
                    />
                    <span>Acreditar a Billetera Virtual</span>
                  </label>
                  {bajaAccionPago === 'billetera' && !bajaEquipo.capitan_id && (
                    <input
                      type="email"
                      required
                      placeholder="Email del usuario registrado..."
                      value={bajaEmailUsuario}
                      onChange={(e) => setBajaEmailUsuario(e.target.value)}
                      className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-900"
                    />
                  )}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="bajaAccion" checked={bajaAccionPago === 'devolucion_manual'} onChange={() => setBajaAccionPago('devolucion_manual')} />
                    <span>Devolución manual / Efectivo</span>
                  </label>
                </div>
              </div>
            )}
            {bajaError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{bajaError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBajaEquipo(null)}
                className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarBaja}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                Confirmar Baja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
