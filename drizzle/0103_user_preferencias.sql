-- Preferencias de cada usuario que no son del perfil nutricional.
-- modelo_voz: qué modelo interpreta los dictados (null = el por defecto, Haiku).
CREATE TABLE IF NOT EXISTS "user_preferencias" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "modelo_voz" varchar(40),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
