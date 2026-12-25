import type { AccessTokenSource } from "../../shared/api/request.types";
import { requestApi } from "../../shared/api/request";
import {
  isStaffAccessDenied,
  parseApiHttpError,
} from "../../shared/api/http-error";
import { CATALOG_ENDPOINT, SOURCE_MENU_ENDPOINT } from "./catalog.constants";
import {
  catalogId,
  catalogObject,
  parseCatalog,
  parseCategory,
  parseGroup,
  parseOption,
  parseProduct,
} from "./catalog.dto";
import type {
  CatalogChoice,
  CatalogCommand,
  CatalogMutation,
  CatalogProductValues,
  CatalogReadOutcome,
  CatalogWriteOutcome,
} from "./catalog.types";
import type { CatalogPricedChoice } from "./catalog-pricing.types";

import type { ApiResult } from "../../shared/api/request.types";
import type {
  CatalogCategoryCreateDto,
  CatalogCategoryUpdateDto,
  CatalogGroupWriteDto,
  CatalogProductWriteDto,
} from "./catalog.api.types";

export async function readCatalog(
  accessToken: AccessTokenSource,
  signal: AbortSignal,
): Promise<CatalogReadOutcome> {
  const result = await requestApi(CATALOG_ENDPOINT, {
    method: "GET",
    accessToken,
    signal,
  });

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind !== "http" || result.status !== 200) {
    return { kind: "failed" };
  }

  const data = parseCatalog(result.body);

  return data === null ? { kind: "failed" } : { kind: "loaded", data };
}

export async function writeCatalog(
  accessToken: AccessTokenSource,
  command: CatalogMutation,
  signal: AbortSignal,
): Promise<CatalogWriteOutcome> {
  const result = await sendCatalogCommand(accessToken, command, signal);

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (
    command.action === "archive" &&
    result.kind === "no-content" &&
    result.status === 204
  ) {
    return { kind: "confirmed" };
  }

  if (
    command.action === "save-product" &&
    command.values.image.kind === "replace" &&
    "status" in result &&
    result.status === 413
  ) {
    return {
      kind: "rejected",
      message: "Изображение слишком большое. Выберите файл до 8 МБ.",
    };
  }

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  if (command.action === "reorder-categories") {
    if (result.status === 409) {
      return {
        kind: "rejected",
        message: "Список категорий изменился. Повторите перемещение.",
      };
    }

    return result.status === 200 &&
      matchesOrder(result.body, command.categoryIds)
      ? { kind: "confirmed" }
      : { kind: "failed" };
  }

  const expectedStatus = "id" in command.target ? 200 : 201;

  if (
    command.action !== "archive" &&
    result.status === expectedStatus &&
    matchesSavedCommand(command, result.body)
  ) {
    return { kind: "confirmed" };
  }

  const error = parseApiHttpError(result.body);

  if (
    result.status === 400 &&
    error?.code === "VALIDATION_ERROR" &&
    invalidImage(result.body)
  ) {
    return {
      kind: "rejected",
      message:
        "Не удалось загрузить изображение. Выберите статичное фото JPEG, PNG или WebP до 8 МБ и 40 Мп.",
    };
  }

  if (
    [400, 404, 409].includes(result.status) &&
    error !== null &&
    /^(CATEGORY_|PRODUCT_|MODIFIER_|VALIDATION_ERROR$)/.test(error.code)
  ) {
    return {
      kind: "rejected",
      message:
        "Не удалось изменить меню. Проверьте данные и попробуйте ещё раз.",
    };
  }

  return { kind: "failed" };
}

function matchesOrder(value: unknown, ids: readonly string[]) {
  if (!Array.isArray(value) || value.length !== ids.length) {
    return false;
  }

  try {
    return value.every((row, index) => {
      const category = parseCategory(row);

      return category.id === ids[index] && category.sortOrder === index;
    });
  } catch {
    return false;
  }
}

async function sendCatalogCommand(
  accessToken: AccessTokenSource,
  command: CatalogMutation,
  signal: AbortSignal,
): Promise<ApiResult> {
  if (command.action === "reorder-categories") {
    return requestApi("/api/v2/backoffice/catalog/categories/reorder", {
      method: "POST",
      body: { categoryIds: command.categoryIds },
      accessToken,
      signal,
    });
  }

  const target = command.target;
  const method = "id" in target ? ("PATCH" as const) : ("POST" as const);
  const suffix = "id" in target ? `/${encodeURIComponent(target.id)}` : "";

  switch (command.action) {
    case "archive": {
      const id = encodeURIComponent(command.target.id);
      let path: string;

      switch (command.target.kind) {
        case "category":
          path = `/api/v2/backoffice/catalog/categories/${id}`;
          break;
        case "group":
          path = `/api/v2/backoffice/catalog/modifier-groups/${id}`;
          break;
        case "product":
          path = `/api/v3/backoffice/catalog/products/${id}`;
          break;
      }

      return requestApi(path, { method: "DELETE", accessToken, signal });
    }

    case "save-category": {
      if (command.target.kind === "new-category") {
        if (command.association.kind !== "replace") {
          return { kind: "configuration-error" };
        }

        const body: CatalogCategoryCreateDto = {
          name: command.name,
          optionGroupIds: command.association.groupIds,
        };

        return requestApi(`${SOURCE_MENU_ENDPOINT}/categories`, {
          method: "POST",
          accessToken,
          signal,
          body,
        });
      }

      const body: CatalogCategoryUpdateDto = {
        name: command.name,
        ...(command.association.kind === "keep"
          ? {}
          : { optionGroupIds: command.association.groupIds }),
      };

      return requestApi(`${SOURCE_MENU_ENDPOINT}/categories${suffix}`, {
        method: "PATCH",
        accessToken,
        signal,
        body,
      });
    }

    case "save-group": {
      const body: CatalogGroupWriteDto = {
        name: command.name,
        tree: command.tree,
        singleSelection: command.singleSelection,
        displayMode: command.displayMode,
      };

      return requestApi(`${SOURCE_MENU_ENDPOINT}/option-groups${suffix}`, {
        method,
        accessToken,
        signal,
        body,
      });
    }

    case "save-product": {
      return requestApi(`${SOURCE_MENU_ENDPOINT}/products${suffix}`, {
        method,
        accessToken,
        signal,
        body: productRequestBody(command.values),
      });
    }
  }
}

function invalidImage(body: unknown): boolean {
  const details = catalogObject(body).details;

  if (
    typeof details !== "object" ||
    details === null ||
    !("fields" in details) ||
    !Array.isArray(details.fields)
  ) {
    return false;
  }

  return details.fields.some(
    (field: unknown) =>
      typeof field === "object" &&
      field !== null &&
      "path" in field &&
      field.path === "image",
  );
}

export async function readCatalogImage(
  accessToken: AccessTokenSource,
  imageId: string,
  signal: AbortSignal,
): Promise<Blob | null> {
  const result = await requestApi(
    `${CATALOG_ENDPOINT}/images/${encodeURIComponent(imageId)}`,
    {
      method: "GET",
      accessToken,
      signal,
      responseType: "webp",
    },
  );

  return result.kind === "http" &&
    result.status === 200 &&
    result.body instanceof Blob
    ? result.body
    : null;
}

function productRequestBody(values: CatalogProductValues) {
  const product = mapProductWrite(values);

  if (values.image.kind === "remove") {
    return { ...product, removeImage: true };
  }

  if (values.image.kind === "replace") {
    const form = new FormData();

    form.append("product", JSON.stringify(product));
    form.append("image", values.image.file);

    return form;
  }

  return product;
}

function mapProductWrite(values: CatalogProductValues): CatalogProductWriteDto {
  const { name, categoryId, description } = values;
  const product = {
    name,
    categoryId,
    optionRules: values.optionRules,
    ...(description === undefined ? {} : { description }),
  };
  const pricing = values.pricing;

  if (pricing.kind === "fixed") {
    return { ...product, price: pricing.amount, priceChoices: [] };
  }

  return {
    ...product,
    price: null,
    priceChoices: pricing.choices.map((choice) => ({
      ...(choice.id === null ? {} : { id: choice.id }),
      portionLabel: choice.label,
      price: choice.amount,
    })),
  };
}

/** Ответ подтверждает отправленную команду; последующее чтение принадлежит store. */
function matchesSavedCommand(
  command: Exclude<CatalogCommand, { readonly action: "archive" }>,
  value: unknown,
): boolean {
  try {
    const source = catalogObject(value);
    let id: string;

    switch (command.action) {
      case "save-category": {
        const category = parseCategory(source.category);

        if (!Array.isArray(source.modifierGroupIds)) {
          return false;
        }

        source.modifierGroupIds.forEach(catalogId);

        const association = command.association;

        if (category.name !== command.name) {
          return false;
        }

        // При keep проверяем форму связей, но не заменяем их прежним снимком.
        if (
          association.kind === "replace" &&
          (source.modifierGroupIds.length !== association.groupIds.length ||
            source.modifierGroupIds.some(
              (id, index) => id !== association.groupIds[index],
            ))
        ) {
          return false;
        }

        id = category.id;
        break;
      }

      case "save-group": {
        const group = parseGroup(source);

        if (!Array.isArray(source.options) || group.name !== command.name) {
          return false;
        }

        const options = source.options.map(parseOption);

        if (options.some((option) => option.groupId !== group.id)) {
          return false;
        }

        if (
          new Set(options.map((option) => option.id)).size !== options.length
        ) {
          return false;
        }

        const selectionType = command.singleSelection ? "single" : "multiple";
        const maxSelect = command.singleSelection ? 1 : options.length;

        if (
          group.selectionType !== selectionType ||
          group.displayMode !== command.displayMode ||
          group.minSelect !== Number(command.tree.required) ||
          group.maxSelect !== maxSelect
        ) {
          return false;
        }

        id = group.id;
        break;
      }

      case "save-product": {
        const product = parseProduct(source);
        const expected = command.values;
        const pricing = expected.pricing;

        if (
          (expected.image.kind === "replace" && product.imageId === null) ||
          (expected.image.kind === "remove" && product.imageId !== null) ||
          product.name !== expected.name ||
          product.categoryId !== expected.categoryId ||
          (expected.description !== undefined &&
            product.description !== expected.description) ||
          product.price !== (pricing.kind === "fixed" ? pricing.amount : null)
        ) {
          return false;
        }

        if (
          pricing.kind === "choices" &&
          !matchesSavedChoices(product.priceChoices, pricing.choices)
        ) {
          return false;
        }

        id = product.id;
        break;
      }
    }

    return !("id" in command.target) || id === command.target.id;
  } catch {
    return false;
  }
}

function matchesSavedChoices(
  saved: readonly CatalogChoice[],
  sent: readonly CatalogPricedChoice[],
): boolean {
  if (saved.length !== sent.length) {
    return false;
  }

  return saved.every((choice, index) => {
    const requested = sent[index];

    return (
      requested !== undefined &&
      choice.portionLabel === requested.label &&
      choice.price === requested.amount &&
      (requested.id === null || choice.id === requested.id)
    );
  });
}
