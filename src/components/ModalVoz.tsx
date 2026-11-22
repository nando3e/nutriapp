"use client";

import { nombreDeModelo } from "@/dominio/modelos";
import { useMemo, useState } from "react";
import { cantidadParaAlimento } from "@/dominio/cantidades";
import { COMIDAS, ETIQUETAS_COMIDA, type Comida } from "@/dominio/comidas";
import type { LineaVoz } from "@/dominio/voz";

type Alimento = {
  id: string;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  unitType: "grams" | "units";
};

type Fila = {
  clave: number;
  dicho: string;
  cantidadDicha: string;
  foodId: string;
  candidatos: string[];
  cantidad: string;
  comida: Comida;
  cantidadEntendida: boolean;
  cantidadDudosa: boolean;
  /** El usuario tocó la cantidad: cambiar de alimento ya no la recalcula. */
  cantidadEditada: boolean;
  coincidenciaDudosa: boolean;
  guardada: boolean;
};

/** Macros por 100 g, o por unidad si el alimento se mide por unidades. */
function factor(alimento: Alimento, cantidad: number) {
  return alimento.unitType === "units" ? cantidad : cantidad / 100;
}

/** Lo que se entendió del dictado, editable antes de registrar nada. */
export function ModalVoz({
  texto,
  modelo,
  lineas,
  alimentos,
  dateStr,
  onCerrar,
  onGuardado,
}: {
  texto: string;
  /** Con qué se interpretó: el respaldo sin clave no debe ser silencioso. */
  modelo: string;
  lineas: LineaVoz[];
  alimentos: Alimento[];
  dateStr: string;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [filas, setFilas] = useState<Fila[]>(() =>
    lineas.map((l, i) => ({
      clave: i,
      dicho: l.dicho,
      cantidadDicha: l.cantidadDicha,
      foodId: l.foodId ?? "",
      candidatos: l.candidatos.map((c) => c.id),
      cantidad: String(l.cantidad),
      comida: l.comida,
      cantidadEntendida: l.cantidadEntendida,
      cantidadDudosa: l.cantidadDudosa,
      cantidadEditada: false,
      coincidenciaDudosa: l.coincidenciaDudosa,
      guardada: false,
    }))
  );
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Los candidatos vienen de la BD en el momento del dictado y traen sus
  // macros: si la lista del formulario está desfasada, siguen sirviendo.
  const porId = useMemo(() => {
    const mapa = new Map<string, Alimento>(alimentos.map((a) => [a.id, a]));
    for (const l of lineas) for (const c of l.candidatos) if (!mapa.has(c.id)) mapa.set(c.id, c);
    return mapa;
  }, [alimentos, lineas]);
  const ordenados = useMemo(() => Array.from(porId.values()).sort((a, b) => a.name.localeCompare(b.name)), [porId]);

  const cambiar = (clave: number, cambios: Partial<Fila>) =>
    setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)));

  const cambiarAlimento = (fila: Fila, foodId: string) => {
    const antes = porId.get(fila.foodId);
    const despues = porId.get(foodId);
    // Elegido a mano: ya no es una coincidencia dudosa.
    const cambios: Partial<Fila> = { foodId, coincidenciaDudosa: false };
    // Si cambia de gramos a unidades (o al revés) la cantidad dicha se relee,
    // salvo que el usuario ya la hubiera escrito.
    if (despues && antes?.unitType !== despues.unitType && !fila.cantidadEditada) {
      const nueva = cantidadParaAlimento(fila.cantidadDicha, despues.unitType);
      cambios.cantidad = String(nueva.cantidad);
      cambios.cantidadDudosa = nueva.dudosa;
      cambios.cantidadEntendida = nueva.dicha;
    }
    cambiar(fila.clave, cambios);
  };

  const pendientes = filas.filter((f) => !f.guardada);
  const sinAlimento = pendientes.filter((f) => !porId.has(f.foodId));
  const cantidadMala = pendientes.filter((f) => !(Number(f.cantidad) > 0));
  const puedeAceptar = pendientes.length > 0 && sinAlimento.length === 0 && cantidadMala.length === 0 && !guardando;

  const totalKcal = pendientes.reduce((suma, f) => {
    const a = porId.get(f.foodId);
    const q = Number(f.cantidad);
    return a && q > 0 ? suma + a.kcalPer100g * factor(a, q) : suma;
  }, 0);

  const aceptar = async () => {
    setGuardando(true);
    setError(null);
    try {
      for (const fila of pendientes) {
        const a = porId.get(fila.foodId);
        if (!a) return; // no debería: Aceptar está desactivado sin alimento
        const q = Number(fila.cantidad);
        const r = await fetch("/api/food-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: dateStr,
          foodId: a.id,
          quantityGrams: a.unitType === "units" ? null : q,
          quantityUnits: a.unitType === "units" ? q : null,
          meal: fila.comida,
        }),
        }).catch(() => null);
        if (!r?.ok) {
          const datos = await r?.json().catch(() => null);
          setError(`No se pudo guardar «${a.name}»: ${datos?.error ?? "error de red"}. Lo ya guardado se queda.`);
          return;
        }
        cambiar(fila.clave, { guardada: true });
      }
      onGuardado();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-voz">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/[0.08] bg-dark-bg p-4 sm:p-6 space-y-4">
        <div>
          <h2 id="titulo-voz" className="text-sm font-medium text-white">¿Es esto lo que quieres registrar?</h2>
          <p className="mt-2 text-sm text-white/60 italic">«{texto}»</p>
          {modelo && <p className="mt-1 text-[11px] text-white/30">Interpretado con {nombreDeModelo(modelo)}</p>}
        </div>

        {filas.length === 0 ? (
          <p className="text-sm text-white/50">No he encontrado ningún alimento en el dictado.</p>
        ) : (
          <ul className="space-y-3">
            {filas.map((fila) => {
              const a = porId.get(fila.foodId);
              const q = Number(fila.cantidad);
              const kcal = a && q > 0 ? Math.round(a.kcalPer100g * factor(a, q)) : null;
              const prot = a && q > 0 ? Math.round(a.proteinPer100g * factor(a, q)) : null;
              const candidatos = fila.candidatos.map((id) => porId.get(id)).filter((x): x is Alimento => !!x);
              return (
                <li
                  key={fila.clave}
                  className={`rounded-2xl border p-3 space-y-2 ${
                    fila.guardada
                      ? "border-emerald-500/30 bg-emerald-500/10 opacity-70"
                      : !a || fila.coincidenciaDudosa || fila.cantidadDudosa
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-white/[0.08] bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-white/45 truncate">
                      Dicho: «{[fila.cantidadDicha, fila.dicho].filter(Boolean).join(" ")}»
                    </span>
                    {fila.guardada ? (
                      <span className="text-emerald-400 shrink-0">guardado</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFilas((fs) => fs.filter((f) => f.clave !== fila.clave))}
                        className="text-white/45 hover:text-red-400 shrink-0 no-min-touch"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  {!a && !fila.guardada && (
                    <p className="text-xs text-amber-300">
                      {candidatos.length > 0
                        ? "No estoy seguro de cuál es: elige el alimento o quita la fila."
                        : "Sin coincidencia: elige el alimento o quita la fila."}
                    </p>
                  )}
                  {a && fila.coincidenciaDudosa && !fila.guardada && (
                    <p className="text-xs text-amber-300">Coincidencia dudosa: revisa que sea este alimento.</p>
                  )}
                  <select
                    value={fila.foodId}
                    disabled={fila.guardada}
                    onChange={(e) => cambiarAlimento(fila, e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm focus:border-white/20 focus:outline-none [&_option]:text-gray-900 [&_option]:bg-white"
                  >
                    <option value="">— Elegir alimento —</option>
                    {candidatos.length > 0 && (
                      <optgroup label="Coincidencias">
                        {candidatos.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Todos">
                      {ordenados.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={fila.cantidad}
                        disabled={fila.guardada}
                        onChange={(e) =>
                          cambiar(fila.clave, {
                            cantidad: e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""),
                            cantidadEditada: true,
                            cantidadDudosa: false,
                          })
                        }
                        aria-label="Cantidad"
                        className={`w-20 px-3 py-2 rounded-xl bg-white/[0.06] border text-white text-sm tabular-nums focus:outline-none ${
                          q > 0 ? "border-white/[0.08] focus:border-white/20" : "border-red-500/50"
                        }`}
                      />
                      <span className="text-sm text-white/60">{a?.unitType === "units" ? "ud" : "g"}</span>
                    </label>
                    <select
                      value={fila.comida}
                      disabled={fila.guardada}
                      onChange={(e) => cambiar(fila.clave, { comida: e.target.value as Comida })}
                      aria-label="Comida"
                      className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.08] text-white text-sm focus:border-white/20 focus:outline-none [&_option]:text-gray-900 [&_option]:bg-white"
                    >
                      {COMIDAS.map((c) => (
                        <option key={c} value={c}>
                          {ETIQUETAS_COMIDA[c]}
                        </option>
                      ))}
                    </select>
                    {kcal !== null && (
                      <span className="text-xs text-white/50 tabular-nums ml-auto">
                        {kcal} kcal · {prot} g prot
                      </span>
                    )}
                  </div>
                  {fila.cantidadDudosa && !fila.guardada ? (
                    <p className="text-xs text-amber-300">
                      No he sabido pasar «{fila.cantidadDicha}» a {a?.unitType === "units" ? "unidades" : "gramos"}: revisa la cantidad.
                    </p>
                  ) : (
                    !fila.cantidadEntendida &&
                    !fila.cantidadEditada &&
                    !fila.guardada && <p className="text-[11px] text-white/40">No dijiste cantidad: revisa la propuesta.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {error && <p className="p-3 rounded-xl text-xs bg-red-500/20 text-red-400">{error}</p>}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-white/50 tabular-nums">
            {pendientes.length > 0 ? `Total: ${Math.round(totalKcal)} kcal` : ""}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              // Si algo ya se guardó, cerrar también refresca el día.
              onClick={() => (filas.some((f) => f.guardada) ? onGuardado() : onCerrar())}
              disabled={guardando}
              className="px-4 py-2.5 rounded-full bg-white/[0.06] text-white/70 text-sm hover:text-white disabled:opacity-40"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={aceptar}
              disabled={!puedeAceptar}
              className="px-5 py-2.5 rounded-full bg-emerald-500/90 text-white font-medium text-sm hover:bg-emerald-400 disabled:opacity-40"
            >
              {guardando ? "Guardando…" : "Aceptar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
