import type { PoolClient } from "pg";
import { ProductAdminError } from "../domain/product-admin.policy";
import type { ProductOptionRule } from "../domain/option-tree.types";
import type { CatalogRow } from "./catalog-row.types";
import { readString, readBoolean, readNullableInteger } from "./catalog-row";

export async function readProductRules(
  client: PoolClient,
  ids?: readonly string[],
) {
  const { rows } = await client.query<CatalogRow>(
    `
 SELECT COALESCE(a.product_id,r.product_id) AS product_id, g.id AS group_id,
 a.product_id IS NOT NULL AS included,r.excluded,r.required,r.single_selection,r.sort_order,
 o.id AS option_id,t.hidden,t.price_delta
 FROM product_modifier_groups a FULL JOIN product_modifier_rules r USING(product_id,group_id)
 JOIN modifier_groups g ON g.id=COALESCE(a.group_id,r.group_id) AND g.archived_at IS NULL
 LEFT JOIN (product_option_rules t JOIN modifier_options o ON o.id=t.option_id AND o.archived_at IS NULL)
 ON t.product_id=COALESCE(a.product_id,r.product_id) AND o.group_id=g.id
 WHERE ($1::uuid[] IS NULL OR COALESCE(a.product_id,r.product_id)=ANY($1))
 AND (a.product_id IS NOT NULL OR EXISTS (
    SELECT 1 FROM products p JOIN category_modifier_groups c ON c.category_id=p.category_id
    WHERE p.id=r.product_id AND c.group_id=g.id
 ))
 ORDER BY a.sort_order, g.id,o.sort_order`,
    [ids ?? null],
  );
  const result = new Map<string, ProductOptionRule[]>();

  for (const row of rows) {
    const productId = readString(row, "product_id");
    const groupId = readString(row, "group_id");
    const rules = result.get(productId) ?? [];
    let rule = rules.find((r) => r.groupId === groupId);

    if (!rule) {
      const assigned = readBoolean(row, "included") ? "include" : "inherit";

      rule = {
        groupId,
        sortOrder: readNullableInteger(row, "sort_order") ?? undefined,
        mode: row.excluded === true ? "exclude" : assigned,
        required: row.required == null ? null : readBoolean(row, "required"),
        singleSelection:
          row.single_selection == null
            ? null
            : readBoolean(row, "single_selection"),
        options: [],
      };
      rules.push(rule);
      result.set(productId, rules);
    }

    if (row.option_id != null) {
      rule.options.push({
        id: readString(row, "option_id"),
        hidden: readBoolean(row, "hidden"),
        priceDelta: readNullableInteger(row, "price_delta"),
      });
    }
  }

  return result;
}

function invalid(): never {
  throw new ProductAdminError("PRODUCT_INVALID", [
    {
      path: "optionRules",
      reason: "Invalid option assignment or empty required selection",
    },
  ]);
}

// The caller owns the same catalog transaction as the product, photo and prices.
export async function replaceProductRules(
  client: PoolClient,
  id: string,
  rules: ProductOptionRule[],
) {
  await client.query("DELETE FROM product_option_rules WHERE product_id=$1", [
    id,
  ]);
  await client.query("DELETE FROM product_modifier_rules WHERE product_id=$1", [
    id,
  ]);
  await client.query(
    "DELETE FROM product_modifier_groups WHERE product_id=$1",
    [id],
  );
  let order = 0;

  for (const rule of rules) {
    const { groupId, mode, required, singleSelection } = rule;
    const group = await client.query<CatalogRow>(
      `SELECT g.min_select, EXISTS(SELECT FROM category_modifier_groups c JOIN products p ON p.category_id=c.category_id WHERE c.group_id=g.id AND p.id=$2) AS inherited FROM modifier_groups g WHERE g.id=$1 AND g.archived_at IS NULL`,
      [groupId, id],
    );
    const current = group.rows[0];

    if (!current || (mode !== "include" && !current.inherited)) {
      invalid();
    }

    const items = await client.query<CatalogRow>(
      "SELECT id FROM modifier_options WHERE group_id=$1 AND archived_at IS NULL",
      [groupId],
    );

    if (rule.options.some((o) => !items.rows.some((row) => row.id === o.id))) {
      invalid();
    }

    if (
      mode !== "exclude" &&
      (required ?? current.min_select === 1) &&
      items.rows.length <= rule.options.filter((o) => o.hidden).length
    ) {
      invalid();
    }

    if (mode === "include") {
      await client.query(
        "INSERT INTO product_modifier_groups(product_id,group_id,sort_order) VALUES ($1,$2,$3)",
        [id, groupId, order++],
      );
    }

    if (
      mode !== "include" ||
      rule.sortOrder !== undefined ||
      required !== null ||
      singleSelection !== null ||
      rule.options.length
    ) {
      await client.query(
        "INSERT INTO product_modifier_rules(product_id,group_id,excluded,required,single_selection,sort_order) VALUES ($1,$2,$3,$4,$5,$6)",
        [
          id,
          groupId,
          mode === "exclude",
          required,
          singleSelection,
          rule.sortOrder ?? null,
        ],
      );
    }

    for (const o of rule.options) {
      await client.query(
        "INSERT INTO product_option_rules(product_id,option_id,hidden,price_delta) VALUES($1,$2,$3,$4)",
        [id, o.id, o.hidden, o.priceDelta],
      );
    }
  }
}
