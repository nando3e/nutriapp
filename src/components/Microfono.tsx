"use client";

import { useEffect, useRef, useState } from "react";

/* Dictado como en WhatsApp (mismo gesto que happydogApp):
 *
 * - Mantener pulsado: graba mientras se sujeta y al soltar se envía.
 * - Deslizar el dedo hacia ARRIBA sin soltar: la grabación queda FIJADA, se
 *   habla sin sujetar, el botón pasa a ser el de enviar y sale la papelera.
 * - Las barras de volumen dicen que el micro escucha de verdad. */

type Estado = "quieto" | "pulsado" | "fijado";

// Cuánto hay que subir el dedo (px) para dejar la grabación fijada.
const UMBRAL_FIJAR = 55;
// Un toque es un toque, no un dictado: Whisper se inventa cosas con audio mudo.
const MIN_MS = 700;
// Una grabación fijada y olvidada se envía sola.
const MAX_S = 120;

type Props = {
  onDictado: (audio: Blob) => Promise<void> | void;
  deshabilitado?: boolean;
};

export function Microfono({ onDictado, deshabilitado }: Props) {
  const [estado, setEstado] = useState<Estado>("quieto");
  const [segundos, setSegundos] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // El estado también en un ref: los manejadores de puntero y el onstop de la
  // grabadora corren fuera del ciclo de render.
  const estadoRef = useRef<Estado>("quieto");
  const grabadoraRef = useRef<MediaRecorder | null>(null);
  const trozosRef = useRef<Blob[]>([]);
  const descartarRef = useRef(false);
  const inicioYRef = useRef(0);
  // El gesto que FIJA acaba levantando el dedo sobre el botón de enviar: ese
  // primer levantar no cuenta como «enviar».
  const gestoInicialRef = useRef(false);
  const ondaRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const analizadorRef = useRef<AnalyserNode | null>(null);
  const fotogramaRef = useRef(0);
  const nivelesRef = useRef<number[]>([]);
  // Cada pulsación tiene su número: si el micro llega tarde a una pulsación
  // ya terminada (o pisada por otra), se suelta sin grabar.
  const generacionRef = useRef(0);
  const inicioMsRef = useRef(0);

  const cambiar = (nuevo: Estado) => {
    estadoRef.current = nuevo;
    setEstado(nuevo);
  };

  useEffect(() => {
    if (estado === "quieto") {
      setSegundos(0);
      return;
    }
    const reloj = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(reloj);
  }, [estado]);

  useEffect(() => {
    if (segundos >= MAX_S && estadoRef.current !== "quieto") parar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segundos]);

  // Si se desmonta a mitad de grabación, el micro no se queda encendido.
  useEffect(
    () => () => {
      descartarRef.current = true;
      grabadoraRef.current?.stop();
      grabadoraRef.current = null;
      pararSonda();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const dibujar = () => {
    const lienzo = ondaRef.current;
    const analizador = analizadorRef.current;
    if (lienzo && analizador) {
      const escala = window.devicePixelRatio || 1;
      const ancho = Math.max(1, Math.round(lienzo.clientWidth * escala));
      const alto = Math.max(1, Math.round(lienzo.clientHeight * escala));
      if (lienzo.width !== ancho) lienzo.width = ancho;
      if (lienzo.height !== alto) lienzo.height = alto;

      const muestras = new Uint8Array(analizador.fftSize);
      analizador.getByteTimeDomainData(muestras);
      let suma = 0;
      for (let i = 0; i < muestras.length; i++) {
        const desvio = (muestras[i] - 128) / 128;
        suma += desvio * desvio;
      }
      const nivel = Math.min(1, Math.sqrt(suma / muestras.length) * 4);

      const paso = Math.round(4 * escala);
      const maximo = Math.max(1, Math.floor(ancho / paso));
      const niveles = nivelesRef.current;
      niveles.push(nivel);
      if (niveles.length > maximo) niveles.splice(0, niveles.length - maximo);

      const contexto = lienzo.getContext("2d");
      if (contexto) {
        contexto.clearRect(0, 0, ancho, alto);
        contexto.fillStyle = getComputedStyle(lienzo).color;
        niveles.forEach((valor, indice) => {
          const alturaBarra = Math.max(2 * escala, valor * alto);
          const x = ancho - (niveles.length - indice) * paso;
          contexto.fillRect(x, (alto - alturaBarra) / 2, paso * 0.6, alturaBarra);
        });
      }
    }
    fotogramaRef.current = requestAnimationFrame(dibujar);
  };

  const arrancarSonda = (micro: MediaStream) => {
    try {
      const audio = new AudioContext();
      const fuente = audio.createMediaStreamSource(micro);
      const analizador = audio.createAnalyser();
      analizador.fftSize = 256;
      fuente.connect(analizador);
      void audio.resume(); // iOS lo crea suspendido aunque venga de un gesto
      audioRef.current = audio;
      analizadorRef.current = analizador;
      nivelesRef.current = [];
      fotogramaRef.current = requestAnimationFrame(dibujar);
    } catch {
      // Sin analizador se graba igual: las barras son información, no motor.
    }
  };

  const pararSonda = () => {
    cancelAnimationFrame(fotogramaRef.current);
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
    analizadorRef.current = null;
    nivelesRef.current = [];
  };

  const empezar = async (y: number) => {
    if (deshabilitado || estadoRef.current !== "quieto") return;
    setError(null);
    inicioYRef.current = y;
    gestoInicialRef.current = true;
    const generacion = ++generacionRef.current;
    cambiar("pulsado");
    let micro: MediaStream | null = null;
    try {
      micro = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (estadoRef.current === "quieto" || generacion !== generacionRef.current) {
        // Se soltó (o se volvió a pulsar) antes de que el navegador diera el micro.
        micro.getTracks().forEach((pista) => pista.stop());
        return;
      }
      const stream = micro;
      const grabadora = new MediaRecorder(stream);
      trozosRef.current = [];
      descartarRef.current = false;
      grabadora.ondataavailable = (evento) => {
        if (evento.data.size > 0) trozosRef.current.push(evento.data);
      };
      grabadora.onstop = async () => {
        // El micro se suelta siempre, aunque falle el envío.
        stream.getTracks().forEach((pista) => pista.stop());
        const audio = new Blob(trozosRef.current, { type: grabadora.mimeType });
        if (descartarRef.current || audio.size === 0) return;
        if (Date.now() - inicioMsRef.current < MIN_MS) {
          setError("Mantén pulsado mientras hablas");
          return;
        }
        await onDictado(audio);
      };
      grabadora.start();
      inicioMsRef.current = Date.now();
      grabadoraRef.current = grabadora;
      arrancarSonda(stream);
    } catch {
      // Si el micro llegó y falló la grabadora, se suelta igualmente.
      micro?.getTracks().forEach((pista) => pista.stop());
      setError("No he podido usar el micrófono");
      cambiar("quieto");
    }
  };

  const parar = (descartar = false) => {
    if (estadoRef.current === "quieto") return;
    descartarRef.current = descartar;
    pararSonda();
    grabadoraRef.current?.stop();
    grabadoraRef.current = null;
    cambiar("quieto");
  };

  const alPulsar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    // Con la captura, mover el dedo fuera del botón sigue llegando aquí.
    evento.currentTarget.setPointerCapture(evento.pointerId);
    if (estadoRef.current === "quieto") void empezar(evento.clientY);
  };

  const alMover = (evento: React.PointerEvent<HTMLButtonElement>) => {
    if (estadoRef.current !== "pulsado") return;
    if (inicioYRef.current - evento.clientY > UMBRAL_FIJAR) cambiar("fijado");
  };

  const alSoltar = () => {
    if (estadoRef.current === "pulsado") {
      parar();
      return;
    }
    if (estadoRef.current === "fijado") {
      if (gestoInicialRef.current) {
        gestoInicialRef.current = false;
        return;
      }
      parar(); // fijado: el botón es el de enviar
    }
  };

  const alCancelarPuntero = () => {
    // El sistema cortó el gesto (una llamada, cambio de app): mejor descartar.
    if (estadoRef.current !== "quieto" && gestoInicialRef.current) parar(true);
  };

  const tiempo = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;

  return (
    <div className="flex items-center gap-2 min-w-0">
      {estado !== "quieto" && (
        <div className="flex items-center gap-2 min-w-0 flex-1 px-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/20" aria-live="polite">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" aria-hidden="true" />
          <span className="text-xs tabular-nums text-white/70 shrink-0">{tiempo}</span>
          <canvas ref={ondaRef} className="h-5 flex-1 min-w-[40px] text-red-300" aria-hidden="true" />
          {estado === "pulsado" ? (
            <span className="text-[11px] text-white/45 shrink-0">↑ fijar</span>
          ) : (
            <button
              type="button"
              aria-label="Descartar el dictado"
              title="Descartar"
              onClick={() => parar(true)}
              className="text-white/50 hover:text-red-400 shrink-0 no-min-touch"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 7h12M9 7V5h6v2m-7 0 1 12h6l1-12" />
              </svg>
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label={
          estado === "fijado" ? "Enviar el dictado" : estado === "pulsado" ? "Suelta para enviar" : "Mantén pulsado para dictar"
        }
        title="Mantén pulsado para dictar"
        disabled={deshabilitado}
        onPointerDown={alPulsar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alCancelarPuntero}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: "none", WebkitUserSelect: "none", userSelect: "none" }}
        className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-colors no-min-touch disabled:opacity-40 ${
          estado !== "quieto" ? "bg-red-500 text-white scale-110" : "bg-emerald-500/90 text-white hover:bg-emerald-400"
        }`}
      >
        {estado === "fijado" ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0m6 6v3" />
          </svg>
        )}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
