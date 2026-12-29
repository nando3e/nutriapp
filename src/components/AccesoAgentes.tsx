"use client";

import { useEffect, useState } from "react";

type Permiso = "lectura" | "escritura";
type Token = { id: string; nombre: string; permiso: Permiso; final: string; ultimoUso: string | null };

const PERMISO: Record<Permiso, string> = { escritura: "Lectura y escritura", lectura: "Solo lectura" };

/** Tokens con los que un agente (Muse, Claude…) usa la app por MCP. */
export function AccesoAgentes() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [nombre, setNombre] = useState("");
  const [permiso, setPermiso] = useState<Permiso>("escritura");
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    setUrl(`${window.location.origin}/api/mcp`);
    fetch("/api/tokens")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setTokens)
      .catch(() => setError("No se pudieron cargar los accesos"));
  }, []);

  const pedir = async (ruta: string, opciones: RequestInit) => {
    setOcupado(true);
    setError("");
    try {
      const r = await fetch(ruta, opciones);
      const datos = await r.json().catch(() => null);
      if (!r.ok) throw new Error(datos?.error);
      return datos;
    } catch (e) {
      setError((e as Error).message || "No se pudo guardar");
      return null;
    } finally {
      setOcupado(false);
    }
  };

  const crear = async () => {
    const datos = await pedir("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, permiso }),
    });
    if (!datos) return;
    setTokens(datos.tokens);
    setNuevo(datos.token);
    setCopiado(false);
    setNombre("");
  };

  const revocar = async (id: string) => {
    const datos = await pedir(`/api/tokens?id=${id}`, { method: "DELETE" });
    if (!datos) return;
    setTokens(datos);
    setNuevo(null);
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(nuevo ?? "");
      setCopiado(true);
    } catch {
      setError("No se pudo copiar: selecciónalo a mano");
    }
  };

  return (
    <section className="max-w-md rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-sm font-medium text-white/80">Acceso para agentes</h2>
        <p className="text-xs text-white/40 mt-1">
          Conecta un asistente (Muse, Claude…) por MCP. Dale esta URL y elige autenticación Bearer:
        </p>
        <code className="block mt-2 text-xs text-white/70 break-all select-all">{url}</code>
      </div>
      {error && <p className="p-3 rounded-xl text-xs bg-red-500/20 text-red-400">{error}</p>}
      {nuevo && (
        <div className="p-3 rounded-xl bg-emerald-500/10 space-y-2">
          <p className="text-xs text-emerald-400">
            Cópialo ahora: no se volverá a mostrar. No lo pegues en un chat, sino donde el agente te pida la clave.
          </p>
          <code className="block text-xs text-white break-all select-all">{nuevo}</code>
          <button type="button" onClick={copiar} className="px-3 py-1.5 rounded-full bg-white/[0.08] text-white text-xs">
            {copiado ? "Copiado" : "Copiar token"}
          </button>
        </div>
      )}
      {tokens.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-white truncate">{t.nombre}</p>
            <p className="text-xs text-white/40">
              {PERMISO[t.permiso]} · …{t.final} ·{" "}
              {t.ultimoUso ? `usado el ${new Date(t.ultimoUso).toLocaleString("es-ES")}` : "sin usar"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => revocar(t.id)}
            disabled={ocupado}
            className="px-3 py-2 rounded-full bg-white/[0.06] text-white/60 text-sm hover:text-red-400 disabled:opacity-40"
          >
            Revocar
          </button>
        </div>
      ))}
      <div className="space-y-2 pt-3 border-t border-white/[0.06]">
        <input
          value={nombre}
          maxLength={60}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Nombre del agente, p. ej. Muse"
          aria-label="Nombre del agente"
          className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm placeholder-white/30 focus:border-white/20 focus:outline-none"
        />
        <div className="flex gap-2">
          <select
            value={permiso}
            onChange={(e) => setPermiso(e.target.value as Permiso)}
            aria-label="Permiso"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm focus:border-white/20 focus:outline-none"
          >
            {(Object.keys(PERMISO) as Permiso[]).map((p) => (
              <option key={p} value={p} className="bg-neutral-900">
                {PERMISO[p]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={crear}
            disabled={ocupado || !nombre.trim()}
            className="px-4 py-2 rounded-full bg-emerald-500/90 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-40"
          >
            Crear token
          </button>
        </div>
      </div>
    </section>
  );
}
