import React from 'react';
import Link from 'next/link';
import TorneoDrawBracket from '@/components/TorneoDrawBracket';
import TorneoInscripcionOnline from '@/components/TorneoInscripcionOnline';

interface Props {
  params: { subdomain: string; slug: string };
}

export default async function TorneoPublicoPage({ params }: Props) {
  const { subdomain, slug } = params;
  const backendUrl = process.env.INTERNAL_API_URL || 'http://saas_webserver';

  let club: {
    nombre?: string;
    direccion?: string;
    color_primario?: string;
    color_secundario?: string;
    logo_url?: string;
    portada_url?: string;
    mp_activo?: boolean;
    transferencia_activa?: boolean;
  } = {};

  let torneo: {
    id: number;
    nombre: string;
    deporte: string;
    modalidad: string;
    formato: string;
    estado?: string;
    categoria?: string;
    fecha_inicio?: string;
    fecha_fin?: string;
    precio_inscripcion?: number;
    max_equipos?: number;
    permite_empate?: boolean;
    reglas?: string;
    premios?: string;
    equipos?: Array<{
      id: number;
      nombre: string;
      puntos: number;
      partidos_jugados: number;
      partidos_ganados: number;
      partidos_empatados: number;
      partidos_perdidos: number;
      diferencia_sets: number;
      estado_pago?: string;
    }>;
    partidos?: Array<{
      id: number;
      ronda: number;
      posicion_llave?: number;
      fase?: string;
      fecha?: string;
      hora?: string;
      cancha?: { id: number; nombre: string } | null;
      equipo_local_id?: number;
      equipo_visitante_id?: number;
      ganador_id?: number;
      score_local?: number;
      score_visitante?: number;
      resultado_detalle?: { sets?: Array<{ local: number; visitante: number }> };
      es_walkover?: boolean;
      estado: string;
    }>;
  } | null = null;

  try {
    const [tRes, cRes] = await Promise.all([
      fetch(`${backendUrl}/api/torneos`, { headers: { 'X-Tenant-ID': subdomain }, cache: 'no-store' }),
      fetch(`${backendUrl}/api/clubs/${subdomain}/branding`, { cache: 'no-store' }),
    ]);

    if (cRes.ok) {
      const cJson = await cRes.json();
      const d = cJson.data || {};
      club = { ...d, ...(d.branding || {}) };
    }

    if (tRes.ok) {
      const json = await tRes.json();
      const found = (json.data || []).find((t: { slug: string; id: number }) => t.slug === slug);
      if (found) {
        const detRes = await fetch(`${backendUrl}/api/torneos/${found.id}`, {
          headers: { 'X-Tenant-ID': subdomain },
          cache: 'no-store',
        });
        if (detRes.ok) {
          const detJson = await detRes.json();
          torneo = detJson.data;
        }
      }
    }
  } catch {
    torneo = null;
  }

  if (!torneo) {
    return (
      <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 text-center max-w-md space-y-4">
          <h1 className="text-xl font-bold text-white">Torneo no encontrado</h1>
          <p className="text-sm text-slate-400">El torneo que buscás no está disponible o fue finalizado.</p>
          <Link href="/" className="inline-block px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold">
            Volver al club
          </Link>
        </div>
      </main>
    );
  }

  const primaryColor = club.color_primario || '#10b981';
  const secondaryColor = club.color_secundario || '#0f172a';
  const formatFecha = (f?: string) => (f ? f.split('-').reverse().join('-') : 'A confirmar');

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 pb-16">
      <header
        className="relative overflow-hidden border-b border-white/10"
        style={{ background: `linear-gradient(135deg, ${secondaryColor} 0%, #020617 100%)` }}
      >
        {club.portada_url && (
          <img
            src={club.portada_url}
            alt={club.nombre || subdomain}
            className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
          />
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `linear-gradient(180deg, rgba(2,6,23,0.45) 0%, rgba(2,6,23,0.92) 100%)` }}
        />
        <div
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-25 pointer-events-none"
          style={{ backgroundColor: primaryColor }}
        />
        <div className="max-w-5xl mx-auto px-4 py-10 relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {club.logo_url && (
                <img src={club.logo_url} alt={club.nombre || subdomain} className="h-10 w-10 rounded-xl object-cover border border-white/20" />
              )}
              <span className="text-sm font-bold text-white/90">{club.nombre || subdomain}</span>
            </div>
            <Link
              href="/"
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            >
              ← Volver al club
            </Link>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <span
                className="text-xs font-bold uppercase px-3 py-1 rounded-full text-slate-950"
                style={{ backgroundColor: primaryColor }}
              >
                🏆 {torneo.deporte}
              </span>
              <span className="text-xs font-semibold uppercase px-3 py-1 rounded-full bg-white/10 text-white">
                {torneo.modalidad}
              </span>
              <span className="text-xs font-semibold uppercase px-3 py-1 rounded-full bg-white/10 text-white">
                {torneo.formato.replace(/_/g, ' ')}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">{torneo.nombre}</h1>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">📅 Inicio</div>
              <div className="text-sm font-bold text-white mt-0.5">{formatFecha(torneo.fecha_inicio)}</div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">🏷️ Categoría</div>
              <div className="text-sm font-bold text-white mt-0.5">{torneo.categoria || 'Libre'}</div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">📍 Lugar</div>
              <div className="text-sm font-bold text-white mt-0.5 truncate">{club.direccion || club.nombre || subdomain}</div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">💳 Inscripción</div>
              <div className="text-sm font-bold text-white mt-0.5">
                {Number(torneo.precio_inscripcion || 0) > 0 ? `$${Number(torneo.precio_inscripcion).toLocaleString()}` : 'Gratuita'}
              </div>
            </div>
          </div>

          {torneo.estado === 'inscripciones_abiertas' && (
            <div className="pt-2">
              <TorneoInscripcionOnline
                subdomain={subdomain}
                torneoId={torneo.id}
                torneoNombre={torneo.nombre}
                modalidad={torneo.modalidad}
                precioInscripcion={Number(torneo.precio_inscripcion || 0)}
                cuposDisponibles={(torneo.max_equipos || 0) - (torneo.equipos?.length || 0)}
                mpActivo={Boolean(club.mp_activo)}
              />
            </div>
          )}
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 mt-8 space-y-6">
        {(torneo.premios || torneo.reglas) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {torneo.premios && (
              <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 space-y-1.5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-700">🎁 Premios</h2>
                <p className="text-sm text-slate-700 whitespace-pre-line">{torneo.premios}</p>
              </div>
            )}
            {torneo.reglas && (
              <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 space-y-1.5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">📜 Reglamento</h2>
                <p className="text-sm text-slate-700 whitespace-pre-line">{torneo.reglas}</p>
              </div>
            )}
          </section>
        )}

        {torneo.formato !== 'todos_contra_todos' ? (
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Draw / Cuadro de Llaves</h2>
            {(!torneo.partidos || torneo.partidos.length === 0) ? (
              <p className="text-sm text-slate-500">El cuadro aún no fue generado.</p>
            ) : (
              <TorneoDrawBracket partidos={torneo.partidos} equipos={torneo.equipos || []} />
            )}
          </section>
        ) : (
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Fixture y Resultados</h2>
            {(!torneo.partidos || torneo.partidos.length === 0) ? (
              <p className="text-sm text-slate-500">El fixture aún no fue publicado.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[...torneo.partidos]
                  .sort((a, b) => (a.ronda - b.ronda) || ((a.posicion_llave ?? a.id) - (b.posicion_llave ?? b.id)))
                  .map((p) => {
                    const local = torneo?.equipos?.find((e) => e.id === p.equipo_local_id)?.nombre || 'Por definir';
                    const visitante = torneo?.equipos?.find((e) => e.id === p.equipo_visitante_id)?.nombre || 'Por definir';
                    return (
                      <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm space-y-1">
                        <div className="flex justify-between text-xs text-slate-500">
                          <span>Ronda {p.ronda}</span>
                          <span className="uppercase">{p.estado}</span>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {local} <span className="text-slate-400 font-normal">vs</span> {visitante}
                        </div>
                        {p.score_local !== null && p.score_local !== undefined && (
                          <div className="text-xs font-bold text-emerald-700">
                            {p.score_local} - {p.score_visitante}{' '}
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
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        )}

        {torneo.formato !== 'eliminacion_directa' && torneo.equipos && torneo.equipos.length > 0 && (
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Tabla de Posiciones</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-xs">
                    <th className="py-2 pr-3">Participante / Equipo</th>
                    <th className="py-2 px-2 text-center">PJ</th>
                    <th className="py-2 px-2 text-center">PG</th>
                    {torneo.permite_empate && <th className="py-2 px-2 text-center">PE</th>}
                    <th className="py-2 px-2 text-center">PP</th>
                    <th className="py-2 px-2 text-center">Dif</th>
                    <th className="py-2 pl-2 text-center font-bold">Pts</th>
                  </tr>
                </thead>
                <tbody className="text-slate-800">
                  {torneo.equipos
                    .filter((eq) => eq.estado_pago !== 'en_revision')
                    .sort((a, b) => (b.puntos - a.puntos) || (b.diferencia_sets - a.diferencia_sets))
                    .map((eq) => (
                      <tr key={eq.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-medium text-slate-900">{eq.nombre}</td>
                        <td className="py-2 px-2 text-center">{eq.partidos_jugados}</td>
                        <td className="py-2 px-2 text-center">{eq.partidos_ganados}</td>
                        {torneo.permite_empate && <td className="py-2 px-2 text-center">{eq.partidos_empatados}</td>}
                        <td className="py-2 px-2 text-center">{eq.partidos_perdidos}</td>
                        <td className="py-2 px-2 text-center">{eq.diferencia_sets}</td>
                        <td className="py-2 pl-2 text-center font-bold text-emerald-700">{eq.puntos}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
