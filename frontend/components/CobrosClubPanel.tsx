"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Landmark, CreditCard, ExternalLink, RefreshCw, Clock } from "lucide-react";

interface TransferenciaPendiente {
  id: number;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  cancha_nombre: string;
  cliente_nombre: string;
  cliente_telefono?: string | null;
  monto: number;
  precio_total?: number;
  comprobante_url?: string | null;
  referencia?: string | null;
}

interface CobrosClubPanelProps {
  subdomain: string;
  token: string | null;
}

export default function CobrosClubPanel({ subdomain, token }: CobrosClubPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [transferenciaActiva, setTransferenciaActiva] = useState(false);
  const [bancoNombre, setBancoNombre] = useState("");
  const [titularCuenta, setTitularCuenta] = useState("");
  const [cbuCvu, setCbuCvu] = useState("");
  const [alias, setAlias] = useState("");
  const [instrucciones, setInstrucciones] = useState("");

  const [mpConectado, setMpConectado] = useState(false);
  const [mpUserId, setMpUserId] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<TransferenciaPendiente[]>([]);
  const [procesandoId, setProcesandoId] = useState<number | null>(null);
  const [montosAprobados, setMontosAprobados] = useState<Record<number, string>>({});

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        "X-Tenant-ID": subdomain,
      };
      const [resConfig, resPend] = await Promise.all([
        fetch(`/api/clubs/${subdomain}/metodos-cobro`, { headers }),
        fetch(`/api/clubs/${subdomain}/transferencias-pendientes`, { headers }),
      ]);

      if (resConfig.ok) {
        const data = await resConfig.json();
        setTransferenciaActiva(Boolean(data.transferencia_activa));
        setBancoNombre(data.banco_nombre || "");
        setTitularCuenta(data.titular_cuenta || "");
        setCbuCvu(data.cbu_cvu || "");
        setAlias(data.alias || "");
        setInstrucciones(data.instrucciones_transferencia || "");
        setMpConectado(Boolean(data.mp_conectado));
        setMpUserId(data.mp_user_id || null);
      }
      if (resPend.ok) {
        const pData = await resPend.json();
        setPendientes(pData.data || []);
      }
    } catch {
      showToast("error", "No se pudieron cargar los métodos de cobro.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [subdomain, token]);

  const handleSaveTransferencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/clubs/${subdomain}/metodos-cobro`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": subdomain,
        },
        body: JSON.stringify({
          transferencia_activa: transferenciaActiva,
          banco_nombre: bancoNombre,
          titular_cuenta: titularCuenta,
          cbu_cvu: cbuCvu,
          alias,
          instrucciones_transferencia: instrucciones,
        }),
      });
      if (res.ok) {
        showToast("success", "Datos de transferencia guardados correctamente.");
      } else {
        showToast("error", "Error al guardar los datos de transferencia.");
      }
    } catch {
      showToast("error", "Error de conexión al guardar.");
    } finally {
      setSaving(false);
    }
  };

  const handleConectarMp = async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/clubs/${subdomain}/metodos-cobro/mp/auth-url`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": subdomain,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.auth_url) {
        window.location.href = data.auth_url;
      } else {
        showToast("error", data.message || "No se pudo iniciar la conexión con Mercado Pago.");
      }
    } catch {
      showToast("error", "Error al conectar con Mercado Pago.");
    }
  };

  const handleDesconectarMp = async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/clubs/${subdomain}/metodos-cobro/mp/desconectar`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": subdomain,
        },
      });
      if (res.ok) {
        setMpConectado(false);
        setMpUserId(null);
        showToast("success", "Cuenta de Mercado Pago desconectada.");
      }
    } catch {
      showToast("error", "Error al desconectar Mercado Pago.");
    }
  };

  const handleAccionTransferencia = async (turnoId: number, accion: "aprobar" | "rechazar") => {
    if (!token) return;
    setProcesandoId(turnoId);
    try {
      const turno = transferencias.find((t) => t.id === turnoId);
      const montoEditado = montosAprobados[turnoId];
      const montoAEnviar =
        montoEditado !== undefined && montoEditado !== ""
          ? Number(montoEditado)
          : turno?.monto;
      const bodyPayload =
        accion === "aprobar" && montoAEnviar !== undefined
          ? JSON.stringify({ monto_aprobado: montoAEnviar })
          : undefined;
      const res = await fetch(`/api/clubs/${subdomain}/transferencias-pendientes/${turnoId}/${accion}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": subdomain,
          ...(bodyPayload ? { "Content-Type": "application/json" } : {}),
        },
        ...(bodyPayload ? { body: bodyPayload } : {}),
      });
      if (res.ok) {
        showToast(
          "success",
          accion === "aprobar"
            ? "Transferencia aprobada, turno confirmado y WhatsApp enviado."
            : "Transferencia rechazada y turno liberado."
        );
        setPendientes((prev) => prev.filter((p) => p.id !== turnoId));
      } else {
        showToast("error", "No se pudo procesar la transferencia.");
      }
    } catch {
      showToast("error", "Error de red al procesar la transferencia.");
    } finally {
      setProcesandoId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        Cargando configuración de cobros B2C...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border ${
            toast.type === "success"
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/15 border-rose-500/30 text-rose-300"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Bandeja de Transferencias Pendientes */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Transferencias Pendientes de Aprobación</span>
            {pendientes.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs">
                {pendientes.length}
              </span>
            )}
          </h3>
          <button
            type="button"
            onClick={fetchData}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar</span>
          </button>
        </div>

        {pendientes.length === 0 ? (
          <p className="text-xs text-slate-400">
            No hay transferencias pendientes de verificación en este momento.
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendientes.map((t) => (
              <div
                key={t.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-bold text-white">
                    {t.cliente_nombre} • <span className="text-emerald-400">${t.monto.toLocaleString("es-AR")}</span>
                  </div>
                  <div className="text-slate-400">
                    {t.cancha_nombre} • {t.fecha} • {t.hora_inicio} a {t.hora_fin} hs
                  </div>
                  {t.referencia && <div className="text-slate-500">Ref: {t.referencia}</div>}
                  {t.comprobante_url && (
                    <a
                      href={t.comprobante_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-semibold transition"
                    >
                      📎 Ver Comprobante
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1">
                    <span className="text-[11px] text-slate-400">Recibido $</span>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={montosAprobados[t.id] ?? String(t.monto)}
                      onChange={(e) => setMontosAprobados((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      className="w-20 bg-transparent text-xs font-bold text-white focus:outline-none"
                      title="Monto transferido por el jugador"
                    />
                    {typeof t.precio_total === "number" && (
                      <span className="text-[10px] text-slate-400 border-l border-slate-700 pl-1.5">
                        Resta: ${Math.max(0, t.precio_total - Number(montosAprobados[t.id] ?? t.monto)).toLocaleString("es-AR")}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={procesandoId === t.id}
                    onClick={() => handleAccionTransferencia(t.id, "aprobar")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Aprobar</span>
                  </button>
                  <button
                    type="button"
                    disabled={procesandoId === t.id}
                    onClick={() => handleAccionTransferencia(t.id, "rechazar")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Rechazar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mercado Pago OAuth */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-sky-400" />
              <span>Mercado Pago Propio (OAuth)</span>
            </h3>
            <p className="text-xs text-slate-400">
              Conectá tu cuenta de Mercado Pago en 2 clics para cobrar señas y turnos online con acreditación automática 24/7.
            </p>
          </div>
          {mpConectado ? (
            <button
              type="button"
              onClick={handleDesconectarMp}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold"
            >
              Desconectar
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConectarMp}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black"
            >
              <span>Conectar con Mercado Pago</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {mpConectado && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 rounded-xl">
            ✅ Cuenta de Mercado Pago conectada (ID: {mpUserId || "Vinculada"}).
          </div>
        )}
      </div>

      {/* Transferencia Bancaria Propia */}
      <form onSubmit={handleSaveTransferencia} className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-400" />
            <span>Transferencia Bancaria Propia</span>
          </h3>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={transferenciaActiva}
              onChange={(e) => setTransferenciaActiva(e.target.checked)}
              className="h-4 w-4 rounded bg-slate-950 border-slate-700 text-emerald-500"
            />
            <span>Habilitada en checkout</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Banco (ej. Banco Galicia / Mercado Pago)"
            value={bancoNombre}
            onChange={(e) => setBancoNombre(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Titular de la cuenta"
            value={titularCuenta}
            onChange={(e) => setTitularCuenta(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            type="text"
            placeholder="CBU / CVU"
            value={cbuCvu}
            onChange={(e) => setCbuCvu(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Alias (ej. MI.CLUB.PADEL)"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
        </div>

        <textarea
          rows={2}
          placeholder="Instrucciones adicionales para el jugador (opcional)"
          value={instrucciones}
          onChange={(e) => setInstrucciones(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar Datos Bancarios"}
          </button>
        </div>
      </form>
    </div>
  );
}
