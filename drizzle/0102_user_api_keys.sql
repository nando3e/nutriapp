-- Claves de API de cada usuario (OpenAI, Anthropic), cifradas con CLAVE_MAESTRA.
-- Nunca se guardan en claro; "final" son los últimos 4 caracteres para enseñar.
CREATE TABLE IF NOT EXISTS "user_api_keys" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "proveedor" varchar(20) NOT NULL,
  "valor_cifrado" text NOT NULL,
  "final" varchar(8) NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "proveedor"),
  CONSTRAINT "user_api_keys_proveedor_check" CHECK ("proveedor" IN ('openai', 'anthropic'))
);
