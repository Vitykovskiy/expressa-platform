import type { Pool } from "pg";

export async function readProductImage(
  pool: Pool,
  imageId: string,
  audience: "public" | "admin",
): Promise<Buffer | null> {
  // Match menu publication in the same snapshot as the bytes. A temporary
  // stock outage leaves a product visible, an invalid price or required group does not.
  const result = await pool.query<{ webp: Buffer }>(
    `SELECT i.webp
       FROM product_images i
       JOIN products p ON p.id = i.product_id
       JOIN categories c ON c.id = p.category_id
      WHERE i.id = $1 AND p.archived_at IS NULL AND c.archived_at IS NULL
        AND ($2 = 'admin' OR (
          p.is_active AND c.is_active
          AND (p.price IS NOT NULL OR p.portion_label IS NULL)
          AND (p.price IS NULL) = EXISTS (
            SELECT 1 FROM product_price_choices pc
            WHERE pc.product_id = p.id AND pc.archived_at IS NULL
          )
          AND NOT EXISTS (
            SELECT 1 FROM menu_product_groups g
            LEFT JOIN menu_product_options o ON o.group_id=g.id AND o.product_id=g.product_id
              AND o.is_available AND (g.sections IS NOT NULL OR o.is_default)
            WHERE g.product_id=p.id AND g.is_active AND g.min_select>0
            GROUP BY g.id,g.min_select,g.max_select,g.sections
            HAVING count(o.id)<g.min_select OR (g.sections IS NULL AND (count(o.id)>g.max_select OR max(o.price_delta)>0))
          )
        ))`,
    [imageId, audience],
  );

  return result.rows[0]?.webp ?? null;
}
