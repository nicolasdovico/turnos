'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy, ArrowRight, Users } from 'lucide-react';

interface TorneoResumen {
  id: number;
  nombre: string;
  slug: string;
  deporte: string;
  modalidad: string;
  estado: string;
  equipos_count?: number;
  max_equipos: number;
}

export default function TorneosPublicSection({ subdomain }: { subdomain: string }) {
  const [torneos, setTorneos] = useState<TorneoResumen[]>([]);

  useEffect(() => {
    fetch('/api/torneos', { headers: { 'X-Tenant-ID': subdomain } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (Array.isArray(j?.data)) setTorneos(j.data);
      })
      .catch(() => {});
  }, [subdomain]);

  if (torneos.length === 0) return null;

  return (
    <section className="py-12 px-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-white tracking-tight">Torneos del Club</h2>
            <p className="text-xs text-slate-400">Seguí el fixture, los cruces y la tabla de posiciones en vivo</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {torneos.map((t) => (
          <Link
            key={t.id}
            href={`/torneos/${t.slug}`}
            className="group bg-slate-900/80 backdrop-blur p-5 rounded-2xl border border-slate-800 hover:border-amber-500/50 hover:bg-slate-900 transition-all duration-200 flex flex-col justify-between gap-4 shadow-lg"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {t.deporte} • {t.modalidad}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  {t.equipos_count ?? 0}/{t.max_equipos}
                </span>
              </div>
              <h3 className="text-lg font-bold text-white group-hover:text-amber-300 transition-colors leading-snug">
                {t.nombre}
              </h3>
            </div>
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-amber-400 group-hover:text-amber-300">
              <span>Ver fixture y tabla</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
