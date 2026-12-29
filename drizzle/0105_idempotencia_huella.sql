-- La primera versión de 0104 creaba "idempotencia" sin estas columnas; donde ya se
-- aplicó, su CREATE TABLE IF NOT EXISTS no las añade.
ALTER TABLE "idempotencia" ADD COLUMN IF NOT EXISTS "huella" char(64) NOT NULL DEFAULT '';
ALTER TABLE "idempotencia" ADD COLUMN IF NOT EXISTS "ids" jsonb NOT NULL DEFAULT '[]';
