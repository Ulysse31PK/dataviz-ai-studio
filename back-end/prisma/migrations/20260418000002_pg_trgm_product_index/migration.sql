-- Migration: Enable pg_trgm extension and create GIN index on Product.name
-- This powers fuzzy search (ILIKE with trigrammes) in ProductsService.findAll()

-- Enable the trigram extension (idempotent)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN index on Product.name for fast fuzzy ILIKE queries
CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx"
  ON "Product"
  USING GIN ("name" gin_trgm_ops);

-- GIN index on Customer.name for fuzzy customer search
CREATE INDEX IF NOT EXISTS "Customer_name_trgm_idx"
  ON "Customer"
  USING GIN ("name" gin_trgm_ops);
