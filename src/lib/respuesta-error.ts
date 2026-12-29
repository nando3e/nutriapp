import { NextResponse } from "next/server";
import { z } from "zod";
import { ErrorNegocio } from "@/servicios/errores";

export function respuestaError(e: unknown) {
  if (e instanceof z.ZodError) {
    return NextResponse.json({ error: e.errors[0]?.message ?? "Datos inválidos" }, { status: 400 });
  }
  if (e instanceof ErrorNegocio) {
    return NextResponse.json({ error: e.message }, { status: e.estado });
  }
  console.error("[api]", e);
  return NextResponse.json({ error: "Error" }, { status: 500 });
}
