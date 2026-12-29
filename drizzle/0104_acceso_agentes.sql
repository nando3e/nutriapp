-- Tokens con los que un agente externo entra al MCP en nombre de un usuario.
-- Solo se guarda el hash; "final" son los últimos 4 caracteres para enseñar.
CREATE TABLE IF NOT EXISTS "agente_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "nombre" varchar(60) NOT NULL,
  "permiso" varchar(20) NOT NULL,
  "token_hash" char(64) NOT NULL UNIQUE,
  "final" varchar(8) NOT NULL,
  "ultimo_uso" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "agente_tokens_permiso_check" CHECK ("permiso" IN ('lectura', 'escritura'))
);
CREATE INDEX IF NOT EXISTS "agente_tokens_user_idx" ON "agente_tokens" ("user_id");

-- Claves de idempotencia: un reintento del agente no duplica registros.
-- "huella" ata la clave a su contenido; "ids" son los registros que creó.
CREATE TABLE IF NOT EXISTS "idempotencia" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "clave" varchar(100) NOT NULL,
  "huella" char(64) NOT NULL,
  "ids" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "clave")
);
