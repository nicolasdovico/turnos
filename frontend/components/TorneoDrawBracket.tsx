import React from 'react';

interface EquipoMin {
  id: number;
  nombre: string;
}

interface PartidoMin {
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
}

export default function TorneoDrawBracket({
  partidos,
  equipos,
}: {
  partidos: PartidoMin[];
  equipos: EquipoMin[];
}) {
  if (!partidos || partidos.length === 0) return null;

  const rondasMap = new Map<number, PartidoMin[]>();
  [...partidos]
    .sort((a, b) => (a.ronda - b.ronda) || ((a.posicion_llave ?? a.id) - (b.posicion_llave ?? b.id)))
    .forEach((p) => {
      const list = rondasMap.get(p.ronda) || [];
      list.push(p);
      rondasMap.set(p.ronda, list);
    });

  const rondas = Array.from(rondasMap.entries()).sort((a, b) => a[0] - b[0]);

  const getNombre = (id?: number) => equipos.find((e) => e.id === id)?.nombre || 'Por definir';

  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex gap-6 min-w-max items-stretch">
        {rondas.map(([rondaNum, lista]) => (
          <div key={rondaNum} className="flex flex-col justify-around gap-4 min-w-[230px]">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 text-center pb-1 border-b border-slate-200">
              {lista[0]?.fase ? lista[0].fase : `Ronda ${rondaNum}`}
            </div>
            <div className="flex flex-col justify-around flex-1 gap-4">
              {lista.map((p) => {
                const localWin = p.ganador_id && p.ganador_id === p.equipo_local_id;
                const visitWin = p.ganador_id && p.ganador_id === p.equipo_visitante_id;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden text-xs"
                  >
                    <div className={`flex items-center justify-between px-3 py-2 border-b border-slate-100 ${localWin ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-slate-800'}`}>
                      <span className="truncate pr-2">{getNombre(p.equipo_local_id)}</span>
                      <span className="font-mono font-bold">{p.score_local ?? '-'}</span>
                    </div>
                    <div className={`flex items-center justify-between px-3 py-2 ${visitWin ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-slate-800'}`}>
                      <span className="truncate pr-2">{getNombre(p.equipo_visitante_id)}</span>
                      <span className="font-mono font-bold">{p.score_visitante ?? '-'}</span>
                    </div>
                    <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-600 flex flex-wrap justify-between gap-1.5">
                      {p.estado === 'finalizado' ? (
                        <>
                          <span className="font-medium text-emerald-700">
                            {p.resultado_detalle?.sets?.length
                              ? p.resultado_detalle.sets.map((s) => `${s.local}-${s.visitante}`).join(' / ')
                              : p.es_walkover
                              ? 'W.O.'
                              : 'Finalizado'}
                          </span>
                          {p.fecha && <span>{p.fecha.split('-').reverse().join('-')}</span>}
                        </>
                      ) : p.fecha ? (
                        <span className="text-indigo-700 font-medium">
                          📅 {p.fecha.split('-').reverse().join('-')} {p.hora ? `• ${p.hora.substring(0, 5)} hs` : ''}
                          {p.cancha?.nombre ? ` • 🏟️ ${p.cancha.nombre}` : ''}
                        </span>
                      ) : (
                        <span className="text-amber-600 italic">⏳ Falta programarse</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
