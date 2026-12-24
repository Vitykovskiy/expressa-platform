import type {
  SourceCategoryWrite,
  SourceGroupWrite,
  SourceOptionWrite,
  SourceProductWrite,
} from "../application/source-menu.types";
import { isNonNegativeInt32 } from "../domain/catalog-integer";
import { parseCatalogUuid } from "./catalog-command.validation";
import { validationError } from "./catalog-validation-error";
import { productImageMaxBytes } from "./source-product-upload.constants";
import type { SourceProductRequest } from "./source-product-upload.types";

export function parseSourceCategory(
  value: unknown,
  creating: boolean,
): SourceCategoryWrite {
  const body = object(value, "body");
  const name = string(body.name, "name");

  if (body.optionGroupId !== undefined) {
    invalid("optionGroupId", "Use optionGroupIds for category assignments");
  }

  if (body.optionGroupIds === undefined) {
    if (creating) {
      invalid("optionGroupIds", "Must be an array of distinct UUIDs");
    }

    return { name };
  }

  return {
    name,
    optionGroupIds: parseSourceGroupIds(body.optionGroupIds),
  };
}

export function parseSourceGroup(value: unknown): SourceGroupWrite {
  const body = object(value, "body");

  if (typeof body.singleSelection !== "boolean") {
    invalid("singleSelection", "Must be a boolean");
  }

  const { displayMode } = body;

  if (
    displayMode !== undefined &&
    displayMode !== "buttons" &&
    displayMode !== "picker"
  ) {
    invalid("displayMode", "Unknown display mode");
  }

  return {
    name: string(body.name, "name"),
    singleSelection: body.singleSelection,
    tree: body.tree === undefined ? undefined : parseTree(body.tree),
    displayMode,
  };
}

export function parseSourceOption(value: unknown): SourceOptionWrite {
  const body = object(value, "body");

  return {
    name: string(body.name, "name"),
    priceDelta: integer(body.priceDelta, "priceDelta"),
  };
}

function parseMultipartProduct(value: unknown): Record<string, unknown> {
  const { product } = object(value, "body");

  if (typeof product !== "string") {
    invalid("product", "Expected product JSON");
  }

  let data: unknown;

  try {
    data = JSON.parse(product);
  } catch {
    invalid("product", "Malformed product JSON");
  }

  return object(data, "product");
}

export function parseSourceProduct(
  request: SourceProductRequest,
  creating: boolean,
): SourceProductWrite {
  const multipart = request.is("multipart/form-data");
  const body = multipart
    ? parseMultipartProduct(request.body)
    : object(request.body, "body");
  const file = request.file?.buffer;

  if (multipart && (!file?.length || file.length > productImageMaxBytes)) {
    invalid("image", "Expected one image up to 8 MiB");
  }

  if (body.image !== undefined || body.imageId !== undefined) {
    invalid("image", "Upload the image as a file");
  }

  if (
    body.removeImage !== undefined &&
    (body.removeImage !== true || creating || multipart)
  ) {
    invalid(
      "removeImage",
      "Only a JSON update can remove an image with removeImage=true",
    );
  }

  if (body.modifierGroupIds !== undefined) {
    invalid("modifierGroupIds", "Assign modifier groups to the category");
  }

  if (!Array.isArray(body.priceChoices)) {
    invalid("priceChoices", "Must be an array");
  }

  const description = body.description;

  if (
    description !== undefined &&
    (typeof description !== "string" || description.includes("\u0000"))
  ) {
    invalid("description", "Must be a string without NUL characters");
  }

  return {
    name: string(body.name, "name"),
    categoryId: parseCatalogUuid(body.categoryId, "categoryId"),
    optionRules:
      body.optionRules === undefined ? undefined : parseRules(body.optionRules),
    image: body.removeImage === true ? null : file,
    ...(description === undefined ? {} : { description }),
    price: body.price === null ? null : integer(body.price, "price"),
    priceChoices: body.priceChoices.map((value: unknown, index: number) => {
      const choice = object(value, `priceChoices.${index}`);
      const fields = {
        portionLabel: string(
          choice.portionLabel,
          `priceChoices.${index}.portionLabel`,
        ),
        price: integer(choice.price, `priceChoices.${index}.price`),
      };

      return choice.id === undefined
        ? fields
        : {
            ...fields,
            id: parseCatalogUuid(choice.id, `priceChoices.${index}.id`),
          };
    }),
  };
}

function parseSourceGroupIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    invalid("optionGroupIds", "Must be an array of UUIDs");
  }

  const ids = value.map((id: unknown, index: number) =>
    parseCatalogUuid(id, `optionGroupIds.${index}`),
  );

  if (new Set(ids).size !== ids.length) {
    invalid("optionGroupIds", "Must contain distinct UUIDs");
  }

  return ids;
}

export function parseSourceRequestId(value: unknown): string {
  return string(value, "requestId");
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid(path, "Must be an object");
  }

  return Object.fromEntries(Object.entries(value));
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    invalid(path, "Must be a non-empty string");
  }

  return value;
}

function integer(value: unknown, path: string): number {
  if (!isNonNegativeInt32(value)) {
    invalid(path, "Must be a non-negative int32");
  }

  return value;
}

function invalid(path: string, reason: string): never {
  throw validationError([{ path, reason }]);
}

function records(value: unknown, path: string) {
  if (!Array.isArray(value)) {
    invalid(path, "Must be an array");
  }

  return value.map((item: unknown) => object(item, path));
}

function flag(value: unknown, path: string) {
  if (typeof value !== "boolean") {
    invalid(path, "Must be a boolean");
  }

  return value;
}

function price(value: unknown) {
  return value === null ? null : integer(value, "priceDelta");
}

function parseTree(raw: unknown) {
  const tree = object(raw, "tree");

  return {
    required: flag(tree.required, "required"),
    sections: records(tree.sections, "sections").map((s) => ({
      id: parseCatalogUuid(s.id, "id"),
      parentId:
        s.parentId === null ? null : parseCatalogUuid(s.parentId, "parentId"),
      name: string(s.name, "name").trim(),
      priceDelta: price(s.priceDelta),
      sortOrder: integer(s.sortOrder, "sortOrder"),
    })),
    options: records(tree.options, "options").map((o) => ({
      id: o.id === undefined ? undefined : parseCatalogUuid(o.id, "id"),
      sectionId:
        o.sectionId === null
          ? null
          : parseCatalogUuid(o.sectionId, "sectionId"),
      name: string(o.name, "name").trim(),
      priceDelta: price(o.priceDelta),
      isDefault: flag(o.isDefault, "isDefault"),
      sortOrder: integer(o.sortOrder, "sortOrder"),
    })),
  };
}

function parseRules(
  value: unknown,
): NonNullable<SourceProductWrite["optionRules"]> {
  const seen = new Set<string>();
  const positions = new Set<number>();

  return records(value, "optionRules").map((r) => {
    const groupId = parseCatalogUuid(r.groupId, "groupId");

    if (seen.has(groupId)) {
      invalid("optionRules", "Duplicate assignment");
    }

    seen.add(groupId);
    const mode = r.mode;

    if (mode !== "include" && mode !== "exclude" && mode !== "inherit") {
      invalid("mode", "Unknown assignment");
    }

    const sortOrder =
      r.sortOrder === undefined
        ? undefined
        : integer(r.sortOrder, "optionRules.sortOrder");

    if (sortOrder !== undefined) {
      if (mode === "exclude" || positions.has(sortOrder)) {
        invalid(
          "optionRules.sortOrder",
          "Only enabled groups may have distinct positions",
        );
      }

      positions.add(sortOrder);
    }

    const options = records(r.options, "options").map((o) => ({
      id: parseCatalogUuid(o.id, "id"),
      hidden: flag(o.hidden, "hidden"),
      priceDelta: price(o.priceDelta),
    }));

    if (new Set(options.map((o) => o.id)).size !== options.length) {
      invalid("options", "Duplicate option");
    }

    return {
      groupId,
      mode,
      sortOrder,
      required: r.required === null ? null : flag(r.required, "required"),
      singleSelection:
        r.singleSelection === null
          ? null
          : flag(r.singleSelection, "singleSelection"),
      options,
    };
  });
}
