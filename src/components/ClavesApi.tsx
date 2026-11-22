"use client";

import { useEffect, useState } from "react";
import { avisoDeModelo, type IdModelo } from "@/dominio/modelos";

type Proveedor = "openai" | "anthropic";
type EstadoClave = { proveedor: Proveedor; configurada: boolean; legible: boolean; final: string | null };
type Modelo = { id: string; proveedor: Proveedor; nombre: string; nota: string };

const INFO: Record<Proveedor, { nombre: string; uso: string; placeholder: string }> = {
  openai: {
    nombre: "OpenAI",
    uso: "Obligatoria para la entrada por voz (transcripción con Whisper).",
    placeholder: "sk-…",
  },
  anthropic: {
    nombre: "Anthropic",
    uso: "Opcional. Para interpretar lo dictado con Claude (elige el modelo abajo).",
    placeholder: "sk-ant-…",
  },
};

/** Configuración de las claves de API del usuario. Nunca recibe la clave
 *  guardada: solo si está y sus últimos 4 caracteres. */
export function ClavesApi() {
  const [estado, setEstado] = useState<EstadoClave[]>([]);
  const [borradores, setBorradores] = useState<Record<Proveedor, string>>({ openai: "", anthropic: "" });
  const [ocupado, setOcupado] = useState<Proveedor | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [modeloVoz, setModeloVoz] = useState("");
  const [guardandoModelo, setGuardandoModelo] = useState(false);
  // Hasta saber qué claves hay no se avisa de que falta ninguna.
  const [clavesCargadas, setClavesCargadas] = useState(false);

  useEffect(() => {
    fetch("/api/claves")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((e: EstadoClave[]) => {
        setEstado(e);
        setClavesCargadas(true);
      })
      .catch(() => setEstado([]));
    fetch("/api/preferencias")
      .then((r) => (r.ok ? r.json() : null))
      .then((p: { modeloVoz: string; modelos: Modelo[] } | null) => {
        if (!p) return;
        setModelos(p.modelos);
        setModeloVoz(p.modeloVoz);
      })
      .catch(() => {});
  }, []);

  const usable = (p: Proveedor) => estado.some((e) => e.proveedor === p && e.configurada && e.legible);
  const avisoModelo = avisoDeModelo(
    modeloVoz,
    clavesCargadas ? { anthropic: usable("anthropic"), openai: usable("openai") } : null
  );

  const cambiarModelo = async (id: string) => {
    const antes = modeloVoz;
    setModeloVoz(id);
    setAviso(null);
    setGuardandoModelo(true);
    const r = await fetch("/api/preferencias", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modeloVoz: id }),
    }).catch(() => null);
    setGuardandoModelo(false);
    if (!r?.ok) {
      setModeloVoz(antes);
      setAviso({ tipo: "error", texto: "No se pudo guardar el modelo" });
      return;
    }
    setAviso({ tipo: "ok", texto: "Modelo guardado" });
  };


  const responder = async (r: Response, ok: string) => {
    const datos = await r.json().catch(() => null);
    if (!r.ok) {
      setAviso({ tipo: "error", texto: datos?.error ?? "No se pudo guardar" });
      return false;
    }
    setEstado(datos);
    setAviso({ tipo: "ok", texto: ok });
    return true;
  };

  const guardar = async (proveedor: Proveedor) => {
    const clave = borradores[proveedor].trim();
    if (!clave) return;
    setOcupado(proveedor);
    setAviso(null);
    const r = await fetch("/api/claves", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proveedor, clave }),
    });
    if (await responder(r, `Clave de ${INFO[proveedor].nombre} guardada`)) {
      setBorradores((b) => ({ ...b, [proveedor]: "" }));
    }
    setOcupado(null);
  };

  const borrar = async (proveedor: Proveedor) => {
    setOcupado(proveedor);
    setAviso(null);
    const r = await fetch(`/api/claves?proveedor=${proveedor}`, { method: "DELETE" });
    await responder(r, `Clave de ${INFO[proveedor].nombre} borrada`);
    setOcupado(null);
  };

  return (
    <section className="max-w-md rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-sm font-medium text-white/80">Configuración · claves de API</h2>
        <p className="text-xs text-white/40 mt-1">
          Son tuyas: solo se usan para tus dictados. Se guardan cifradas y no se vuelven a mostrar.
        </p>
      </div>
      {aviso && (
        <p
          className={`p-3 rounded-xl text-xs ${
            aviso.tipo === "ok" ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"
          }`}
        >
          {aviso.texto}
        </p>
      )}
      {(Object.keys(INFO) as Proveedor[]).map((proveedor) => {
        const e = estado.find((x) => x.proveedor === proveedor);
        return (
          <div key={proveedor} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-white">{INFO[proveedor].nombre}</span>
              <span
                className={`text-xs ${
                  e?.configurada ? (e.legible ? "text-emerald-400" : "text-amber-300") : "text-white/40"
                }`}
              >
                {!e?.configurada
                  ? "sin configurar"
                  : e.legible
                  ? `configurada · …${e.final}`
                  : `no se puede leer · …${e.final} · vuelve a guardarla`}
              </span>
            </div>
            <p className="text-xs text-white/40">{INFO[proveedor].uso}</p>
            <div className="flex gap-2">
              <input
                type="password"
                autoComplete="off"
                value={borradores[proveedor]}
                onChange={(ev) => setBorradores((b) => ({ ...b, [proveedor]: ev.target.value }))}
                placeholder={e?.configurada ? "Pegar una nueva para sustituirla" : INFO[proveedor].placeholder}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm placeholder-white/30 focus:border-white/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => guardar(proveedor)}
                disabled={ocupado === proveedor || !borradores[proveedor].trim()}
                className="px-4 py-2 rounded-full bg-emerald-500/90 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-40"
              >
                Guardar
              </button>
              {e?.configurada && (
                <button
                  type="button"
                  onClick={() => borrar(proveedor)}
                  disabled={ocupado === proveedor}
                  className="px-3 py-2 rounded-full bg-white/[0.06] text-white/60 text-sm hover:text-red-400 disabled:opacity-40"
                >
                  Borrar
                </button>
              )}
            </div>
          </div>
        );
      })}
      {modelos.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <label htmlFor="modelo-voz" className="text-sm text-white">
            Modelo que interpreta los dictados
          </label>
          <select
            id="modelo-voz"
            value={modeloVoz}
            onChange={(ev) => cambiarModelo(ev.target.value)}
            disabled={guardandoModelo}
            className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm focus:border-white/20 focus:outline-none"
          >
            {modelos.map((m) => (
              <option key={m.id} value={m.id} className="bg-neutral-900">
                {m.nombre} — {m.nota}
                {avisoModelo.sufijo(m.id as IdModelo)}
              </option>
            ))}
          </select>
          <p className="text-xs text-white/40">{avisoModelo.texto}</p>
        </div>
      )}
    </section>
  );
}
