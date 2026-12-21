"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Calendar,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Filter,
  RefreshCw,
  CreditCard,
  Building2,
  Sparkles,
  Phone,
  User,
  X,
  ArrowRight,
  Repeat,
  CloudRain,
  Ticket,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import ModalProtocoloLluvia from "./ModalProtocoloLluvia";

export interface ConsumoBuffetItem {
  venta_id: number;
  producto_id: number;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface TurnoDetalle {
  id: number;
  cancha_id: number;
  cancha_nombre: string;
  cliente_nombre: string;
  cliente_telefono?: string | null;
  cliente_id?: number | null;
  cliente_saldo_billetera?: number;
  hora_inicio: string;
  hora_fin: string;
  duracion_minutos: number;
  precio: number;
  precio_efectivo?: number;
  monto_pagado: number;
  saldo_pendiente: number;
  total_buffet?: number;
  saldo_total_a_cobrar?: number;
  consumos_buffet?: ConsumoBuffetItem[];
  estado_pago: string;
  metodo_pago: string;
  comprobante_url?: string | null;
  comprobante_referencia?: string | null;
  es_fijo: boolean;
  estado: string;
  motivo_cancelacion?: string | null;
  es_penalidad?: boolean;
  es_cancelado_lluvia?: boolean;
  es_bloqueado_lluvia?: boolean;
  es_convocatoria_abierta?: boolean;
  partido_abierto?: {
    id: number;
    estado: string;
    jugadores_actuales: number;
    jugadores_requeridos: number;
  } | null;
  tipo_reembolso?: string | null;
  monto_reembolsado?: number;
  recordatorio_enviado_at?: string | null;
}

export interface DiaResumen {
  fecha: string;
  dia_semana_numero: number;
  dia_nombre: string;
  total_turnos: number;
  turnos_fijos: number;
  monto_total: number;
  monto_cobrado: number;
  saldo_pendiente: number;
  senas_retenidas?: number;
  reembolsos_lluvia?: number;
  reembolsos_billetera?: number;
  reembolsos_vales?: number;
  estado_cobro: "al_dia" | "pendiente" | "sin_turnos";
  ocupacion_porcentaje: number;
  minutos_ocupados: number;
  minutos_disponibles: number;
  desglose_metodos: Record<string, number>;
  turnos: TurnoDetalle[];
}

export interface CanchaResumen {
  cancha_id: number;
  nombre: string;
  deporte: string;
  turnos: number;
  total_facturado: number;
  total_cobrado: number;
  saldo_pendiente: number;
}

export interface ResumenDiarioData {
  periodo: {
    fecha_desde: string;
    fecha_hasta: string;
    total_dias: number;
    cancha_id: number | null;
  };
  kpis: {
    total_facturado: number;
    total_cobrado: number;
    total_saldo_pendiente: number;
    total_senas_retenidas?: number;
    total_reembolsos_lluvia?: number;
    total_reembolsos_billetera?: number;
    total_reembolsos_vales?: number;
    total_turnos: number;
    total_turnos_fijos: number;
    ocupacion_promedio: number;
    porcentaje_cobrado: number;
  };
  dias: DiaResumen[];
  canchas: CanchaResumen[];
  metodos_pago: Record<string, number>;
}

export interface ResumenDiarioTurnosProps {
  subdomain: string;
  token?: string | null;
  canchas?: Array<{ id: number; nombre: string; deporte?: string }>;
  apiUrl?: string;
}

export default function ResumenDiarioTurnos({
  subdomain,
  token: propToken,
  canchas = [],
  apiUrl = typeof window !== "undefined" ? "/api" : (process.env.NEXT_PUBLIC_API_URL || "/api"),
}: ResumenDiarioTurnosProps) {
  // Helper for local date YYYY-MM-DD
  const getLocalDate = (d: Date = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getMonthStart = (d: Date = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${year}-${month}-01`;
  };

  const getMonthEnd = (d: Date = new Date()) => {
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return getLocalDate(end);
  };

  // Preset Filters
  const [filterPreset, setFilterPreset] = useState<"hoy" | "esta_semana" | "este_mes" | "mes_anterior" | "personalizado">("este_mes");
  const [fechaDesde, setFechaDesde] = useState<string>(getMonthStart());
  const [fechaHasta, setFechaHasta] = useState<string>(getMonthEnd());
  const [selectedCanchaId, setSelectedCanchaId] = useState<string>("todas");
  const [statusFilter, setStatusFilter] = useState<"todos" | "pendientes">("todos");

  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<ResumenDiarioData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Accordion open/collapsed day cards
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  // Desk checkout modal
  const [turnoToPay, setTurnoToPay] = useState<TurnoDetalle | null>(null);
  const [pagoMetodo, setPagoMetodo] = useState<"mostrador" | "transferencia" | "billetera" | "online">("mostrador");
  const [pagoMonto, setPagoMonto] = useState<string>("");
  const [isProcessingPago, setIsProcessingPago] = useState<boolean>(false);
  const [sendingReminderId, setSendingReminderId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Vales de Lluvia y Protocolo de Lluvia
  const [showProtocoloLluvia, setShowProtocoloLluvia] = useState<boolean>(false);
  const [showValesModal, setShowValesModal] = useState<boolean>(false);
  const [valesList, setValesList] = useState<any[]>([]);
  const [loadingVales, setLoadingVales] = useState<boolean>(false);
  const [valeSearchQuery, setValeSearchQuery] = useState<string>("");
  const [copiedValeToken, setCopiedValeToken] = useState<string | null>(null);
  const [refundingValeId, setRefundingValeId] = useState<number | null>(null);

  const getAuthToken = () => {
    if (propToken) return propToken;
    if (typeof window !== "undefined") {
      return localStorage.getItem("auth_token") || localStorage.getItem("saas_token") || localStorage.getItem("token");
    }
    return null;
  };

  const fetchVales = async () => {
    setLoadingVales(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(subdomain ? { "X-Tenant-ID": subdomain } : {}),
      };
      const res = await fetch(`${apiUrl}/clubs/${subdomain || "club"}/vales`, { headers });
      const json = await res.json();
      if (res.ok) {
        setValesList(json.data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingVales(false);
    }
  };

  const handleReembolsarValeEfectivo = async (valeId: number) => {
    if (!confirm("¿Confirmás el reembolso en efectivo/caja de este vale de lluvia? Su saldo pasará a 0.")) {
      return;
    }
    setRefundingValeId(valeId);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(subdomain ? { "X-Tenant-ID": subdomain } : {}),
      };
      const res = await fetch(`${apiUrl}/clubs/${subdomain || "club"}/vales/${valeId}/reembolsar-efectivo`, {
        method: "POST",
        headers,
      });
      const json = await res.json();
      if (res.ok) {
        showToast("success", json.message || "Devolución registrada en caja.");
        fetchVales();
      } else {
        showToast("error", json.message || "Error al registrar la devolución.");
      }
    } catch (err: any) {
      showToast("error", err.message || "Error al conectar con el servidor.");
    } finally {
      setRefundingValeId(null);
    }
  };

  const copyValeLink = (tokenSeguro: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/vales/${tokenSeguro}`;
    navigator.clipboard.writeText(url);
    setCopiedValeToken(tokenSeguro);
    setTimeout(() => setCopiedValeToken(null), 2000);
  };

  const showToast = (type: "success" | "error", text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Preset filter logic
  const handleApplyPreset = (preset: "hoy" | "esta_semana" | "este_mes" | "mes_anterior" | "personalizado") => {
    setFilterPreset(preset);
    const now = new Date();

    if (preset === "hoy") {
      const todayStr = getLocalDate(now);
      setFechaDesde(todayStr);
      setFechaHasta(todayStr);
    } else if (preset === "esta_semana") {
      const currentDay = now.getDay(); // 0 is Sunday
      const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      setFechaDesde(getLocalDate(monday));
      setFechaHasta(getLocalDate(sunday));
    } else if (preset === "este_mes") {
      setFechaDesde(getMonthStart(now));
      setFechaHasta(getMonthEnd(now));
    } else if (preset === "mes_anterior") {
      const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      setFechaDesde(getMonthStart(prevMonth));
      setFechaHasta(getMonthEnd(prevMonth));
    }
  };

  const fetchResumen = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      if (subdomain) headers["X-Tenant-ID"] = subdomain;

      const params = new URLSearchParams();
      if (fechaDesde) params.append("fecha_desde", fechaDesde);
      if (fechaHasta) params.append("fecha_hasta", fechaHasta);
      if (selectedCanchaId !== "todas") params.append("cancha_id", selectedCanchaId);

      const res = await fetch(`${apiUrl}/clubs/${subdomain || "club"}/resumen-diario?${params.toString()}`, {
        headers,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Error al obtener el resumen diario.");
      }

      setData(json.data);
    } catch (err: any) {
      if (!isBackground) {
        setError(err.message || "Error al conectar con el servidor.");
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  // Initial and reactive fetch
  useEffect(() => {
    fetchResumen();
  }, [subdomain, fechaDesde, fechaHasta, selectedCanchaId]);

  // SWR Silent Polling every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      fetchResumen(true);
    }, 30000);

    const onFocus = () => {
      fetchResumen(true);
    };
    window.addEventListener("focus", onFocus);

    const onRemoteCancel = () => {
      fetchResumen(true);
    };
    window.addEventListener("saas-turno-cancelled", onRemoteCancel);
    window.addEventListener("storage", onRemoteCancel);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("saas-turno-cancelled", onRemoteCancel);
      window.removeEventListener("storage", onRemoteCancel);
    };
  }, [subdomain, fechaDesde, fechaHasta, selectedCanchaId]);

  const toggleDayExpansion = (fecha: string) => {
    setExpandedDays((prev) => ({
      ...prev,
      [fecha]: !prev[fecha],
    }));
  };

  const toggleExpandAll = () => {
    if (!data?.dias) return;
    const allExpanded = data.dias.every((d) => expandedDays[d.fecha]);
    const nextState: Record<string, boolean> = {};
    data.dias.forEach((d) => {
      nextState[d.fecha] = !allExpanded;
    });
    setExpandedDays(nextState);
  };

  // Desk payment registration handler
  const handleRegistrarPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnoToPay) return;
    const targetTurno = turnoToPay;
    const totalAdeudado = Number(targetTurno.saldo_total_a_cobrar ?? targetTurno.saldo_pendiente ?? targetTurno.precio);
    const montoCobrado = pagoMonto ? parseFloat(pagoMonto) : totalAdeudado;

    try {
      setIsProcessingPago(true);
      const token = getAuthToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      if (subdomain) headers["X-Tenant-ID"] = subdomain;

      const res = await fetch(`${apiUrl}/clubs/${subdomain || "club"}/turnos/${targetTurno.id}/registrar-pago`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          metodo_pago: pagoMetodo,
          monto: montoCobrado,
          estado_pago: "pagado",
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Error al registrar el cobro.");
      }

      showToast("success", `¡Cobro unificado (Turno + Buffet) de $${montoCobrado.toLocaleString()} registrado con éxito (${pagoMetodo.toUpperCase()})!`);
      setTurnoToPay(null);
      setPagoMonto("");
      await fetchResumen(true);
    } catch (err: any) {
      showToast("error", err.message || "Error al registrar el cobro.");
    } finally {
      setIsProcessingPago(false);
    }
  };

  const handleEnviarRecordatorio = async (e: React.MouseEvent, turnoId: number) => {
    e.stopPropagation();
    try {
      setSendingReminderId(turnoId);
      const token = getAuthToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      if (subdomain) headers["X-Tenant-ID"] = subdomain;

      const res = await fetch(`${apiUrl}/clubs/${subdomain || "club"}/turnos/${turnoId}/enviar-recordatorio`, {
        method: "POST",
        headers,
      });
      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Error al enviar el recordatorio.");
      }

      showToast("success", `¡Recordatorio de WhatsApp enviado exitosamente${resData.telefono ? ` a ${resData.telefono}` : ""}!`);

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          dias: prev.dias.map((d) => ({
            ...d,
            turnos: d.turnos.map((t) =>
              t.id === turnoId
                ? { ...t, recordatorio_enviado_at: new Date().toISOString() }
                : t
            ),
          })),
        };
      });
    } catch (err: any) {
      showToast("error", err.message || "No se pudo enviar el recordatorio por WhatsApp.");
    } finally {
      setSendingReminderId(null);
    }
  };

  // Filter days list
  const filteredDias = useMemo(() => {
    if (!data?.dias) return [];
    if (statusFilter === "pendientes") {
      return data.dias.filter((d) => d.saldo_pendiente > 0);
    }
    return data.dias;
  }, [data, statusFilter]);

  const todayString = getLocalDate(new Date());

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-semibold border transition-all duration-300 animate-in fade-in slide-in-from-bottom-5 ${
            toastMessage.type === "success"
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200"
              : "bg-rose-950/95 border-rose-500/50 text-rose-200"
          }`}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header & Controls Panel */}
      <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 shadow-xl backdrop-blur-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Calendar className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-black text-white tracking-tight">
                Resumen & Flujo de Turnos
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Control de ocupación día a día de turnos reservados, cobranzas de alquileres y saldos pendientes de canchas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowProtocoloLluvia(true)}
              className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer"
            >
              <CloudRain className="w-3.5 h-3.5 text-cyan-400" />
              <span>Protocolo de Lluvia</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowValesModal(true);
                fetchVales();
              }}
              className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-2 cursor-pointer"
            >
              <Ticket className="w-3.5 h-3.5 text-amber-400" />
              <span>Vales de Lluvia</span>
            </button>

            <button
              onClick={() => fetchResumen(false)}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-emerald-400" : ""}`} />
              <span>Actualizar Datos</span>
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-500" /> Período:
            </span>
            <button
              type="button"
              onClick={() => handleApplyPreset("hoy")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filterPreset === "hoy"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/60"
              }`}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset("esta_semana")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filterPreset === "esta_semana"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/60"
              }`}
            >
              Esta Semana
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset("este_mes")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filterPreset === "este_mes"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/60"
              }`}
            >
              Este Mes
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset("mes_anterior")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filterPreset === "mes_anterior"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/60"
              }`}
            >
              Mes Anterior
            </button>
          </div>

          {/* Date Range Inputs & Court Selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-500 font-medium">Desde:</span>
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => {
                  setFechaDesde(e.target.value);
                  setFilterPreset("personalizado");
                }}
                className="bg-transparent text-white font-mono font-semibold focus:outline-none cursor-pointer [color-scheme:dark]"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-500 font-medium">Hasta:</span>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => {
                  setFechaHasta(e.target.value);
                  setFilterPreset("personalizado");
                }}
                className="bg-transparent text-white font-mono font-semibold focus:outline-none cursor-pointer [color-scheme:dark]"
              />
            </div>

            {/* Court Dropdown */}
            <select
              value={selectedCanchaId}
              onChange={(e) => setSelectedCanchaId(e.target.value)}
              className="bg-slate-950/60 border border-slate-800 text-xs font-semibold text-white rounded-xl px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="todas">🏟️ Todas las Canchas</option>
              {canchas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.deporte?.toUpperCase() || "CANCHA"})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      {data && (
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${(data.kpis.total_reembolsos_lluvia ?? 0) > 0 ? "lg:grid-cols-3 xl:grid-cols-5" : "lg:grid-cols-4"} gap-4`}>
          {/* Facturado Total */}
          <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 shadow-lg relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition" />
            <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-2">
              <span>Total Generado / Facturado</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-white tracking-tight font-mono">
              ${data.kpis.total_facturado.toLocaleString()}
            </div>
            <div className="mt-2 text-[11px] text-slate-400 flex items-center gap-1.5">
              <span className="text-emerald-400 font-bold">{data.kpis.total_turnos} turnos</span>
              <span>en el período</span>
              {data.kpis.total_turnos_fijos > 0 && (
                <span className="text-indigo-300 font-semibold">({data.kpis.total_turnos_fijos} fijos)</span>
              )}
            </div>
          </div>

          {/* Cobrado en Caja */}
          <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 shadow-lg relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl group-hover:bg-emerald-500/20 transition" />
            <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold mb-2">
              <span>Cobrado en Caja (Real)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-300 tracking-tight font-mono">
              ${data.kpis.total_cobrado.toLocaleString()}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, data.kpis.porcentaje_cobrado)}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-emerald-400 font-mono">
                {data.kpis.porcentaje_cobrado}%
              </span>
            </div>
            {(data.kpis.total_senas_retenidas ?? 0) > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center gap-1.5 text-[11px] text-amber-400/90 font-medium">
                <span>⚠️ Inc. ${(data.kpis.total_senas_retenidas || 0).toLocaleString()} por señas retenidas</span>
              </div>
            )}
          </div>

          {/* Saldo Pendiente */}
          <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 shadow-lg relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition" />
            <div className="flex items-center justify-between text-xs text-amber-400 font-semibold mb-2">
              <span>Saldo Pendiente por Cobrar</span>
              <AlertCircle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black text-amber-300 tracking-tight font-mono">
              ${data.kpis.total_saldo_pendiente.toLocaleString()}
            </div>
            <p className="mt-2 text-[11px] text-amber-200/70">
              {data.kpis.total_saldo_pendiente > 0
                ? "Cobrar en mostrador al llegar los jugadores"
                : "✓ Todos los turnos están 100% saldados"}
            </p>
          </div>

          {/* Reembolsos por Lluvia */}
          {(data.kpis.total_reembolsos_lluvia ?? 0) > 0 && (
            <div className="rounded-3xl bg-cyan-950/40 border border-cyan-500/30 p-5 shadow-lg relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/10 rounded-full blur-2xl group-hover:bg-cyan-500/20 transition" />
              <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold mb-2">
                <span>🌧️ Reembolsos por Lluvia</span>
                <CloudRain className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-black text-cyan-200 tracking-tight font-mono">
                ${(data.kpis.total_reembolsos_lluvia || 0).toLocaleString()}
              </div>
              <div className="mt-2 text-[11px] text-cyan-300/80 space-y-0.5">
                {(data.kpis.total_reembolsos_billetera ?? 0) > 0 && (
                  <div>👛 Billeteras: ${(data.kpis.total_reembolsos_billetera || 0).toLocaleString()}</div>
                )}
                {(data.kpis.total_reembolsos_vales ?? 0) > 0 && (
                  <div>🎟️ Vales: ${(data.kpis.total_reembolsos_vales || 0).toLocaleString()}</div>
                )}
              </div>
            </div>
          )}

          {/* Ocupación Promedio */}
          <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 shadow-lg relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition" />
            <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-2">
              <span>Ocupación de Canchas</span>
              <TrendingUp className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-2xl font-black text-blue-300 tracking-tight font-mono">
              {data.kpis.ocupacion_promedio}%
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-blue-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, data.kpis.ocupacion_promedio)}%` }}
                />
              </div>
              <span className="text-[11px] text-slate-400">Capacidad total</span>
            </div>
          </div>
        </div>
      )}

      {/* Methods & Courts Mini-Summary */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Desglose por Medio de Pago */}
          <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" /> Cobranzas por Canal / Medio
              </span>
              <span className="text-slate-500">Caja Real</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">💵 Mostrador</div>
                <div className="text-sm font-black text-white font-mono mt-1">
                  ${(data.metodos_pago.mostrador || 0).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">📲 Transf.</div>
                <div className="text-sm font-black text-white font-mono mt-1">
                  ${(data.metodos_pago.transferencia || 0).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">💳 Online</div>
                <div className="text-sm font-black text-white font-mono mt-1">
                  ${(data.metodos_pago.online || 0).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">👛 Billetera</div>
                <div className="text-sm font-black text-white font-mono mt-1">
                  ${(data.metodos_pago.billetera || 0).toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Desglose por Cancha */}
          <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-400" /> Rendimiento por Cancha
              </span>
              <span className="text-slate-500">{data.canchas.length} canchas</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {data.canchas.map((c) => (
                <div key={c.cancha_id} className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white truncate max-w-[130px]">{c.nombre}</div>
                    <div className="text-[10px] text-slate-400">{c.turnos} turnos reservados</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-black text-emerald-400">${c.total_cobrado.toLocaleString()}</div>
                    {c.saldo_pendiente > 0 && (
                      <div className="text-[10px] text-amber-400/90 font-bold">Resta: ${c.saldo_pendiente.toLocaleString()}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Day by Day List / Breakdown Table */}
      <div className="rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl overflow-hidden backdrop-blur-sm">
        <div className="p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span>📅 Desglose Día por Día ({filteredDias.length} días)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Haz clic en cualquier día para ver la lista completa de turnos, jugadores y registrar cobros en mostrador.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Filter by status */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setStatusFilter("todos")}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  statusFilter === "todos" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Todos
              </button>
              <button
                onClick={() => setStatusFilter("pendientes")}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  statusFilter === "pendientes" ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : "text-slate-400 hover:text-white"
                }`}
              >
                ⏳ Con Saldo Pendiente
              </button>
            </div>

            <button
              onClick={toggleExpandAll}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 transition"
            >
              Expandir / Contraer Todo
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-500" />
            <p className="text-xs font-semibold">Cargando métricas y turnos del club...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-400 space-y-2">
            <AlertCircle className="w-8 h-8 mx-auto text-rose-500" />
            <p className="text-sm font-bold">{error}</p>
          </div>
        ) : filteredDias.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Sparkles className="w-8 h-8 mx-auto text-slate-600" />
            <p className="text-sm font-semibold">No se encontraron turnos para los filtros seleccionados.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredDias.map((dia) => {
              const isToday = dia.fecha === todayString;
              const isExpanded = Boolean(expandedDays[dia.fecha]);

              return (
                <div key={dia.fecha} className={`transition ${isToday ? "bg-emerald-950/10" : "hover:bg-slate-850/50"}`}>
                  {/* Row Summary Bar */}
                  <div
                    onClick={() => toggleDayExpansion(dia.fecha)}
                    className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer select-none"
                  >
                    {/* Left: Date & Badges */}
                    <div className="flex items-center gap-3 min-w-[220px]">
                      <button
                        type="button"
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition shrink-0"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            {dia.dia_nombre} {dia.fecha.split("-").reverse().slice(0, 2).join("/")}
                          </span>
                          {isToday && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black border border-emerald-500/30 uppercase">
                              Hoy
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>{dia.total_turnos} turnos</span>
                          {dia.turnos_fijos > 0 && (
                            <span className="text-indigo-400 font-medium flex items-center gap-1">
                              <Repeat className="w-3 h-3" /> {dia.turnos_fijos} fijos
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Center: Ocupación & Capacidad */}
                    <div className="flex-1 max-w-xs">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-400 mb-1">
                        <span>Ocupación</span>
                        <span className="text-slate-300 font-mono">{dia.ocupacion_porcentaje}%</span>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            dia.ocupacion_porcentaje >= 75
                              ? "bg-emerald-500"
                              : dia.ocupacion_porcentaje >= 40
                              ? "bg-blue-500"
                              : "bg-slate-600"
                          }`}
                          style={{ width: `${Math.min(100, dia.ocupacion_porcentaje)}%` }}
                        />
                      </div>
                    </div>

                    {/* Right: Financial Numbers */}
                    <div className="flex items-center gap-6 justify-between md:justify-end">
                      <div className="text-left md:text-right font-mono">
                        <div className="text-xs text-slate-400">Total Día</div>
                        <div className="text-sm font-bold text-white">${dia.monto_total.toLocaleString()}</div>
                      </div>

                      <div className="text-left md:text-right font-mono">
                        <div className="text-xs text-emerald-400 font-semibold">Cobrado</div>
                        <div className="text-sm font-black text-emerald-400">
                          ${dia.monto_cobrado.toLocaleString()}
                        </div>
                        {(dia.senas_retenidas ?? 0) > 0 && (
                          <div className="text-[10px] text-amber-400 font-semibold">
                            (Inc. ${dia.senas_retenidas?.toLocaleString()} retenido)
                          </div>
                        )}
                      </div>

                      <div className="text-left md:text-right font-mono min-w-[90px]">
                        <div className="text-xs text-amber-400 font-semibold">Por Cobrar</div>
                        <div className={`text-sm font-black ${dia.saldo_pendiente > 0 ? "text-amber-400" : "text-slate-500"}`}>
                          ${dia.saldo_pendiente.toLocaleString()}
                        </div>
                      </div>

                      {/* Status Badge */}
                      <div className="hidden sm:block min-w-[110px] text-right">
                        {dia.total_turnos === 0 ? (
                          <span className="px-2.5 py-1 rounded-xl bg-slate-800 text-slate-400 text-xs font-semibold">
                            Sin turnos
                          </span>
                        ) : dia.saldo_pendiente <= 0 ? (
                          <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-bold flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Al Día
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center justify-end gap-1">
                            <Clock className="w-3.5 h-3.5" /> Pendiente
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Accordion: Turnos Details for this Day */}
                  {isExpanded && (
                    <div className="px-4 pb-5 sm:px-6">
                      <div className="rounded-2xl bg-slate-950/70 border border-slate-800/80 p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-400 border-b border-slate-800/80 pb-2">
                          <span>DETALLE DE TURNOS DEL DÍA ({dia.turnos.length})</span>
                          <span>ESTADO FINANCIERO Y COBRO</span>
                        </div>

                        {dia.turnos.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3 text-center">
                            No hay turnos registrados en esta fecha.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {dia.turnos.map((t) => {
                              const isPenalidad = t.estado === "cancelado" && (t.estado_pago === "retenido_penalidad" || !!t.es_penalidad);
                              const isCanceladoLluvia = t.estado === "cancelado" && (t.motivo_cancelacion === "lluvia" || !!t.es_cancelado_lluvia);
                              const isBloqueadoLluvia = t.estado === "bloqueado" && (t.motivo_cancelacion === "lluvia" || !!t.es_bloqueado_lluvia);
                              const isConvocatoriaAbierta = t.estado === "bloqueado" && (t.motivo_cancelacion === "convocatoria_abierta" || !!t.es_convocatoria_abierta || !!t.partido_abierto);
                              const isTorneo = t.motivo_cancelacion === "torneo";
                              const isBloqueadoOtro = t.estado === "bloqueado" && !isBloqueadoLluvia && !isConvocatoriaAbierta && !isTorneo;
                              const isClima = isCanceladoLluvia || isBloqueadoLluvia;

                              const saldoReal = isPenalidad || isClima || isTorneo
                                ? 0
                                : (typeof t.saldo_pendiente === "number" && t.saldo_pendiente > 0
                                    ? t.saldo_pendiente
                                    : Math.max(0, Number(t.precio || 0) - Number(t.monto_pagado || 0)));
                              const isPaid = !isPenalidad && !isClima && !isTorneo && (
                                Number(t.precio || 0) === 0 ||
                                (saldoReal <= 0 && Number(t.monto_pagado || 0) > 0) ||
                                ((t.estado_pago === "pagado" || t.estado_pago === "pagado_total" || t.estado === "pagado" || t.estado === "completado") && Number(t.monto_pagado || 0) >= Number(t.precio || 0))
                              );

                              return (
                                <div
                                  key={t.id}
                                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition ${
                                    isPenalidad
                                      ? "bg-slate-900/60 border-rose-900/40 hover:border-rose-700/60"
                                      : isCanceladoLluvia
                                      ? "bg-cyan-950/20 border-cyan-500/30 hover:border-cyan-500/50"
                                      : isBloqueadoLluvia
                                      ? "bg-slate-950/40 border-slate-800/80 opacity-70"
                                      : isConvocatoriaAbierta
                                      ? "bg-blue-950/25 border-blue-500/30 hover:border-blue-500/50"
                                      : isTorneo
                                      ? "bg-amber-950/20 border-amber-500/30 hover:border-amber-500/50"
                                      : isBloqueadoOtro
                                      ? "bg-slate-950/40 border-slate-800/80 opacity-70"
                                      : "bg-slate-900/90 border-slate-800 hover:border-slate-700"
                                  }`}
                                >
                                  {/* Left: Time & Player */}
                                  <div className="flex items-start gap-3">
                                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-mono text-xs font-black shrink-0">
                                      {t.hora_inicio} - {t.hora_fin}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-white flex items-center gap-1">
                                          <User className="w-3 h-3 text-slate-400" /> {t.cliente_nombre}
                                        </span>
                                        {isPenalidad && (
                                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-black border border-rose-500/30 uppercase">
                                            Cancelado
                                          </span>
                                        )}
                                        {isCanceladoLluvia && (
                                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold border border-cyan-500/30 flex items-center gap-1">
                                            🌧️ Cancelado Lluvia
                                          </span>
                                        )}
                                        {isBloqueadoLluvia && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-400 text-[10px] font-bold border border-cyan-500/20 flex items-center gap-1">
                                            🌧️ Bloqueo Lluvia
                                          </span>
                                        )}
                                        {isConvocatoriaAbierta && (
                                          <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-bold border border-blue-500/40 flex items-center gap-1">
                                            👥 Convocatoria Abierta {t.partido_abierto ? `(${t.partido_abierto.jugadores_actuales}/${t.partido_abierto.jugadores_requeridos})` : ""}
                                          </span>
                                        )}
                                        {isTorneo && (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/40 flex items-center gap-1">
                                            🏆 Torneo (Incluido $0)
                                          </span>
                                        )}
                                        {isBloqueadoOtro && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold border border-slate-700 flex items-center gap-1">
                                            🚫 Bloqueado
                                          </span>
                                        )}
                                        {t.es_fijo && (
                                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold border border-indigo-500/30">
                                            🔁 Fijo
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                        <span>{t.cancha_nombre}</span>
                                        {t.cliente_telefono && (
                                          <span className="text-slate-400 font-mono flex items-center gap-1">
                                            <Phone className="w-2.5 h-2.5" /> {t.cliente_telefono}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Payment Details & Checkout Button */}
                                  <div className="flex items-center gap-4 justify-between sm:justify-end font-mono">
                                    <div className="text-right">
                                      {isPenalidad ? (
                                        <>
                                          <div className="text-xs font-bold text-slate-500 line-through">${t.precio.toLocaleString()}</div>
                                          <div className="text-[10px] text-amber-400 font-bold">
                                            Seña retenida: ${t.monto_pagado.toLocaleString()}
                                          </div>
                                        </>
                                      ) : isCanceladoLluvia ? (
                                        <>
                                          <div className="text-xs font-bold text-slate-500 line-through">${t.precio.toLocaleString()}</div>
                                          {(t.monto_reembolsado ?? t.monto_pagado) > 0 ? (
                                            <div className="text-[10px] text-cyan-300 font-bold">
                                              {t.tipo_reembolso === "billetera" ? "👛 En Billetera:" : "🎟️ Vale:"} ${(t.monto_reembolsado ?? t.monto_pagado).toLocaleString()}
                                            </div>
                                          ) : (
                                            <div className="text-[10px] text-slate-400">Sin costo / cancelado</div>
                                          )}
                                        </>
                                      ) : isBloqueadoLluvia ? (
                                        <>
                                          <div className="text-xs font-bold text-slate-500">Sin cargo</div>
                                          <div className="text-[10px] text-slate-500">Slot preventivo</div>
                                        </>
                                      ) : isConvocatoriaAbierta ? (
                                        <>
                                          <div className="text-xs font-bold text-white">${t.precio.toLocaleString()}</div>
                                          <div className="text-[10px] text-blue-400 font-bold">
                                            Split en proceso ({t.partido_abierto?.jugadores_actuales || 0}/{t.partido_abierto?.jugadores_requeridos || 4})
                                          </div>
                                        </>
                                      ) : isBloqueadoOtro ? (
                                        <>
                                          <div className="text-xs font-bold text-slate-500">Sin cargo</div>
                                          <div className="text-[10px] text-slate-500">Bloqueado</div>
                                        </>
                                      ) : (
                                        <>
                                          <div className="text-xs font-bold text-white">${t.precio.toLocaleString()}</div>
                                          <div className="text-[10px] text-slate-400">
                                            {t.monto_pagado > 0 ? (
                                              <span className="text-emerald-400">Pagó ${t.monto_pagado.toLocaleString()}</span>
                                            ) : (
                                              <span className="text-amber-400/90 font-medium">Sin pagos</span>
                                            )}
                                          </div>
                                        </>
                                      )}
                                    </div>

                                    {/* Method Badge */}
                                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                      {t.metodo_pago === "mostrador"
                                        ? "💵 Mostrador"
                                        : t.metodo_pago === "transferencia"
                                        ? "📲 Transf."
                                        : t.metodo_pago === "billetera"
                                        ? "👛 Billetera"
                                        : t.metodo_pago === "split"
                                        ? "💳 Split"
                                        : "💳 Online"}
                                    </span>

                                    {t.comprobante_url && (
                                      <a
                                        href={t.comprobante_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={t.comprobante_referencia ? `Ref: ${t.comprobante_referencia}` : "Ver comprobante de transferencia"}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 transition"
                                      >
                                        📎 Comprobante
                                      </a>
                                    )}

                                    {/* Paid / Pending Status & Action */}
                                    {isPenalidad ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-extrabold flex items-center gap-1">
                                        ⚠️ Seña Retenida (Penalidad)
                                      </span>
                                    ) : isCanceladoLluvia ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-xs font-extrabold flex items-center gap-1">
                                        🌧️ {(t.monto_reembolsado ?? t.monto_pagado) > 0 ? "Reembolsado" : "Cancelado"}
                                      </span>
                                    ) : isBloqueadoLluvia ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 text-xs font-bold flex items-center gap-1">
                                        🚫 Bloqueo Lluvia
                                      </span>
                                    ) : isConvocatoriaAbierta ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-bold flex items-center gap-1">
                                        👥 Convocando Jugadores
                                      </span>
                                    ) : isBloqueadoOtro ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 text-xs font-bold flex items-center gap-1">
                                        🚫 Bloqueado
                                      </span>
                                    ) : isTorneo ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 text-xs font-bold flex items-center gap-1">
                                        🏆 Torneo ($0)
                                      </span>
                                    ) : isPaid ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-bold flex items-center gap-1">
                                        ✓ Pagado
                                      </span>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        <div className="text-right">
                                          <span className="text-[10px] font-bold text-amber-400 uppercase block">
                                            Resta: ${saldoReal.toLocaleString()}
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTurnoToPay({ ...t, saldo_pendiente: saldoReal });
                                            setPagoMonto(saldoReal.toString());
                                            setPagoMetodo("mostrador");
                                            const targetUserId = t.cliente_id;
                                            const targetEmail = (t as any).cliente_email;
                                            if (targetUserId || targetEmail) {
                                              const token = getAuthToken();
                                              const queryParam = targetUserId ? `user_id=${targetUserId}` : `email=${encodeURIComponent(targetEmail || "")}`;
                                              fetch(`${apiUrl}/wallet/saldo?subdomain=${subdomain || "club"}&${queryParam}`, {
                                                headers: {
                                                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                                  Accept: "application/json",
                                                },
                                              })
                                                .then((r) => r.json())
                                                .then((res) => {
                                                  if (res.success && typeof res.saldo === "number") {
                                                    setTurnoToPay((curr) => (curr && curr.id === t.id ? { ...curr, cliente_saldo_billetera: res.saldo } : curr));
                                                  }
                                                })
                                                .catch(() => {});
                                            }
                                          }}
                                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow transition flex items-center gap-1 cursor-pointer"
                                        >
                                          💵 Cobrar
                                        </button>
                                      </div>
                                    )}

                                    {/* WhatsApp Reminder Button / Status */}
                                    {!isPenalidad && !isClima && t.estado !== "cancelado" && (
                                      <div className="shrink-0 flex items-center gap-1.5">
                                        {t.recordatorio_enviado_at ? (
                                          <>
                                            <span
                                              title={`Recordatorio enviado: ${t.recordatorio_enviado_at}`}
                                              className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 cursor-default"
                                            >
                                              <span>📲</span>
                                              <span className="hidden sm:inline">Recordatorio enviado</span>
                                              <span className="sm:hidden">Enviado</span>
                                            </span>
                                            <button
                                              type="button"
                                              onClick={(e) => handleEnviarRecordatorio(e, t.id)}
                                              disabled={sendingReminderId === t.id}
                                              className="px-2 py-1 rounded-xl bg-slate-800 hover:bg-emerald-600/30 text-slate-400 hover:text-emerald-300 border border-slate-700 hover:border-emerald-500/50 text-[11px] font-medium transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                              title="Reenviar recordatorio por WhatsApp"
                                            >
                                              <span className={sendingReminderId === t.id ? "animate-spin" : ""}>🔄</span>
                                              <span className="hidden md:inline">{sendingReminderId === t.id ? "Reenviando..." : "Reenviar"}</span>
                                            </button>
                                          </>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={(e) => handleEnviarRecordatorio(e, t.id)}
                                            disabled={sendingReminderId === t.id}
                                            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white border border-slate-700 hover:border-emerald-500 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                            title="Enviar recordatorio manual por WhatsApp"
                                          >
                                            <span>📲</span>
                                            <span>{sendingReminderId === t.id ? "Enviando..." : "Recordatorio"}</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desk Checkout Modal */}
      {turnoToPay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white">
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  Caja Mostrador
                </span>
                <h3 className="text-lg font-bold text-white mt-1">
                  Registrar Cobro de Turno #{turnoToPay.id}
                </h3>
              </div>
              <button
                onClick={() => setTurnoToPay(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-950/60 p-4 border border-slate-800/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Cliente:</span>
                <span className="font-bold text-white">{turnoToPay.cliente_nombre}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cancha & Horario:</span>
                <span className="font-bold text-slate-200">
                  {turnoToPay.cancha_nombre} ({turnoToPay.hora_inicio} a {turnoToPay.hora_fin} hs)
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-800/60 pt-2 font-mono">
                <span className="text-slate-400">Alquiler Cancha:</span>
                <span className="text-white">${turnoToPay.precio.toLocaleString()}</span>
              </div>
              {turnoToPay.monto_pagado > 0 && (
                <div className="flex justify-between font-mono">
                  <span className="text-slate-400">Seña Ya Pagada:</span>
                  <span className="text-emerald-400">-${turnoToPay.monto_pagado.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between font-mono">
                <span className="text-slate-400">Resta Cancha:</span>
                <span className="text-slate-200">${(turnoToPay.saldo_pendiente ?? 0).toLocaleString()}</span>
              </div>

              {/* Desglose de Consumos de Buffet / Comanda */}
              {Array.isArray(turnoToPay.consumos_buffet) && turnoToPay.consumos_buffet.length > 0 && (
                <div className="border-t border-slate-800/80 pt-2 space-y-1.5" data-testid="resumen-consumos-buffet">
                  <div className="flex justify-between text-xs font-bold text-amber-400">
                    <span>🥤 Consumos Buffet / Cantina:</span>
                    <span className="font-mono">+${(turnoToPay.total_buffet || 0).toLocaleString()}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900 border border-slate-800/80 space-y-1">
                    {turnoToPay.consumos_buffet.map((c, idx) => (
                      <div key={idx} className="flex justify-between text-[11px] text-slate-300">
                        <span>
                          {c.cantidad}x {c.nombre}
                        </span>
                        <span className="font-mono text-slate-400">
                          ${c.subtotal.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Total Definitivo Unificado a Cobrar */}
              <div className="flex justify-between font-mono font-black text-emerald-400 text-sm border-t border-slate-800/60 pt-2">
                <span>TOTAL A COBRAR:</span>
                <span>${(turnoToPay.saldo_total_a_cobrar ?? turnoToPay.saldo_pendiente ?? turnoToPay.precio).toLocaleString()}</span>
              </div>
            </div>

            <form onSubmit={handleRegistrarPago} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Medio de Pago:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "mostrador", label: "💵 Efectivo / Mostrador" },
                    { id: "transferencia", label: "📲 Transferencia" },
                    ...(Number(turnoToPay.cliente_saldo_billetera || 0) > 0
                      ? [
                          {
                            id: "billetera",
                            label: `👛 Billetera Virtual ($${Number(turnoToPay.cliente_saldo_billetera).toLocaleString()} disp.)`,
                          },
                        ]
                      : []),
                    { id: "online", label: "💳 Online / Tarjeta" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPagoMetodo(m.id as any);
                        const totalAdeudado = Number((turnoToPay.saldo_total_a_cobrar ?? turnoToPay.saldo_pendiente ?? turnoToPay.precio) || 0);
                        if (m.id === "billetera") {
                          const saldoDisp = Number(turnoToPay.cliente_saldo_billetera || 0);
                          setPagoMonto(String(Math.min(totalAdeudado, saldoDisp)));
                        } else if (pagoMetodo === "billetera") {
                          setPagoMonto(String(totalAdeudado));
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left font-bold transition text-xs ${
                        pagoMetodo === m.id
                          ? "bg-emerald-500/20 border-emerald-500 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Monto a Cobrar ($):
                </label>
                <input
                  type="number"
                  step="any"
                  value={pagoMonto}
                  onChange={(e) => setPagoMonto(e.target.value)}
                  placeholder={String((turnoToPay.saldo_total_a_cobrar ?? turnoToPay.saldo_pendiente ?? turnoToPay.precio) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Por defecto se cobra el total adeudado (${(turnoToPay.saldo_total_a_cobrar ?? turnoToPay.saldo_pendiente ?? turnoToPay.precio).toLocaleString()}).
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTurnoToPay(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingPago}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-1.5"
                >
                  {isProcessingPago ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Confirmar Cobro</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Protocolo de Lluvia */}
      <ModalProtocoloLluvia
        isOpen={showProtocoloLluvia}
        onClose={() => setShowProtocoloLluvia(false)}
        subdomain={subdomain}
        apiUrl={apiUrl}
        onSuccess={() => {
          fetchResumen();
          fetchVales();
          showToast("success", "Protocolo de lluvia ejecutado correctamente.");
        }}
      />

      {/* Modal Gestión de Vales de Lluvia */}
      {showValesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl max-h-[85vh] flex flex-col bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800 bg-slate-900/90 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                  <Ticket className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    Vales de Lluvia Emitidos
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      Rain Check
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Control de créditos emitidos a jugadores de mostrador/sin cuenta por cancelaciones climáticas.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowValesModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Buscador */}
            <div className="p-4 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between gap-3 shrink-0">
              <input
                type="text"
                value={valeSearchQuery}
                onChange={(e) => setValeSearchQuery(e.target.value)}
                placeholder="Buscar por código (ej: LLUVIA-), nombre o teléfono..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={fetchVales}
                disabled={loadingVales}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingVales ? "animate-spin text-amber-400" : ""}`} />
                <span>Actualizar</span>
              </button>
            </div>

            {/* Listado */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {loadingVales && valesList.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-400 mb-2" />
                  Cargando vales emitidos...
                </div>
              ) : valesList.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-xs">
                  No hay vales de lluvia emitidos hasta el momento.
                </div>
              ) : (
                valesList
                  .filter((v) => {
                    if (!valeSearchQuery.trim()) return true;
                    const q = valeSearchQuery.toLowerCase();
                    return (
                      v.codigo?.toLowerCase().includes(q) ||
                      v.cliente_nombre?.toLowerCase().includes(q) ||
                      v.cliente_telefono?.toLowerCase().includes(q)
                    );
                  })
                  .map((vale) => {
                    const isActivo = vale.estado === "activo" && vale.saldo_restante > 0;
                    return (
                      <div
                        key={vale.id}
                        className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 hover:border-slate-700/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-sm text-amber-400 tracking-wider">
                              {vale.codigo}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                                isActivo
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                  : "bg-slate-800 text-slate-400 border-slate-700"
                              }`}
                            >
                              {vale.estado === "activo" ? "Activo" : vale.estado.replace("_", " ")}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-white">
                            {vale.cliente_nombre} {vale.cliente_telefono ? `(${vale.cliente_telefono})` : ""}
                          </div>

                          {vale.turno_original && (
                            <div className="text-[11px] text-slate-400">
                              Turno suspendido: {vale.turno_original.fecha} {vale.turno_original.hora} hs en{" "}
                              {vale.turno_original.cancha}
                            </div>
                          )}
                        </div>

                        <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2 shrink-0">
                          <div className="text-right">
                            <div className="text-lg font-black text-emerald-400">
                              ${Number(vale.saldo_restante).toLocaleString("es-AR")}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {isActivo ? "Saldo a favor" : `Total: $${Number(vale.monto).toLocaleString("es-AR")}`}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyValeLink(vale.token_seguro)}
                              title="Copiar enlace web para el jugador"
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition flex items-center gap-1"
                            >
                              {copiedValeToken === vale.token_seguro ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span className="text-[11px]">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-slate-400" />
                                  <span className="text-[11px]">Link</span>
                                </>
                              )}
                            </button>

                            {isActivo && (
                              <button
                                type="button"
                                disabled={refundingValeId === vale.id}
                                onClick={() => handleReembolsarValeEfectivo(vale.id)}
                                title="Registrar devolución del dinero en efectivo en recepción"
                                className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-bold transition flex items-center gap-1 disabled:opacity-50"
                              >
                                {refundingValeId === vale.id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <DollarSign className="w-3 h-3" />
                                )}
                                <span>Devolver Caja</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-500">
                Total vales registrados: {valesList.length}
              </span>
              <button
                type="button"
                onClick={() => setShowValesModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
