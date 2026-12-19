CREATE TABLE product_images (
  product_id uuid PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  webp bytea NOT NULL CHECK (octet_length(webp) > 0)
);
