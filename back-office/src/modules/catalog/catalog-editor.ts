import { editNodes, makeTree, nodeError } from "./option-tree";
import { computed, readonly, shallowRef } from "vue";
import { getOperationsFormState } from "../../shared/ui/operations/operations-form-state";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { useCatalogStore } from "./catalog.store";
import type {
  CatalogCommand,
  CatalogProductValues,
  CatalogItemIdentity,
  CatalogTarget,
} from "./catalog.types";
import {
  createChoiceDrafts,
  normalizeCatalogChoiceLabel,
  parseCatalogMoney,
  readPricedChoices,
} from "./catalog-pricing";
import type {
  CatalogCategoryDraft,
  CatalogConfirmation,
  CatalogEditor,
  CatalogProductDraft,
} from "./catalog-editor.types";

export function useCatalogEditor() {
  const catalog = useCatalogStore();
  const notice = useOperationNoticeStore();
  const editor = shallowRef<CatalogEditor | null>(null);
  const pendingConfirmation = shallowRef<CatalogConfirmation | null>(null);
  let version = 0;

  const confirmation = computed(() => {
    const pending = pendingConfirmation.value;

    // После перечитывания меню удаляемые позиции нужно подтвердить заново.
    return pending?.readRevision === catalog.readRevision ? pending : null;
  });
  const state = computed(() =>
    getOperationsFormState(hasDraftChanges(editor.value), catalog.saving),
  );
  const busy = computed(() => state.value === "pending");
  const mode = computed(() =>
    editor.value !== null && "id" in editor.value.target
      ? ("edit" as const)
      : ("create" as const),
  );
  const categoryOptions = computed(() => {
    const data = catalog.data;

    if (!data) {
      return [];
    }

    return data.modifierGroups.map((group) => {
      const names = data.modifierOptions
        .filter((o) => o.groupId === group.id)
        .map((o) => o.name);
      const extra = names.length > 3 ? " и ещё " + (names.length - 3) : "";

      return {
        value: group.id,
        label: group.name,
        hint: names.length
          ? names.slice(0, 3).join(", ") + extra
          : "Нет вариантов",
      };
    });
  });
  const productOptions = computed(() => {
    const data = catalog.data;

    if (data === null) {
      return [];
    }

    const current = editor.value;

    const categories = data.categories.map((category) => ({
      value: `category:${category.id}`,
      label: category.name,
    }));
    const groups = data.modifierGroups.map((group) => ({
      value: `group:${group.id}`,
      label: `Опции: ${group.name}`,
      selectedLabel: group.name,
    }));

    return current?.target.kind === "option" ? groups : categories;
  });
  const productOption = computed(
    () =>
      editor.value?.kind === "product" &&
      editor.value.draft.categoryId.startsWith("group:"),
  );

  const saveCommand = computed<CatalogCommand | null>(() => {
    const current = editor.value;

    if (
      current === null ||
      state.value !== "dirty" ||
      catalog.stale ||
      catalog.loading
    ) {
      return null;
    }

    const name = current.draft.name.trim();

    if (name === "") {
      return null;
    }

    if (current.kind === "category") {
      const hasValidAssociations =
        current.draft.isOptionGroup ||
        current.draft.optionGroupIds.every((id) =>
          categoryOptions.value.some((group) => group.value === id),
        );

      if (!hasValidAssociations) {
        return null;
      }

      return buildCategorySave(current, name);
    }

    for (const rule of current.draft.optionRules) {
      const group = catalog.data?.modifierGroups.find(
        (g) => g.id === rule.groupId,
      );

      if (
        rule.mode !== "exclude" &&
        (rule.required ?? (group !== undefined && group.minSelect > 0)) &&
        !catalog.data?.modifierOptions.some(
          (o) =>
            o.groupId === rule.groupId &&
            !rule.options.some((r) => r.id === o.id && r.hidden),
        )
      ) {
        return null;
      }
    }

    const hasCurrentParent = productOptions.value.some(
      (option) => option.value === current.draft.categoryId,
    );

    if (!hasCurrentParent) {
      return null;
    }

    return buildProductSave(current, name);
  });
  const canSave = computed(() => saveCommand.value !== null);

  function editableCatalog() {
    return busy.value || catalog.loading || catalog.stale ? null : catalog.data;
  }

  function openCategory(id: string | null, group = false) {
    const data = editableCatalog();

    if (data === null) {
      return;
    }

    const records = group ? data.modifierGroups : data.categories;
    const record =
      id === null ? undefined : records.find((row) => row.id === id);

    if (id !== null && record === undefined) {
      return;
    }

    const links =
      id === null || group
        ? []
        : data.categoryModifierGroups.filter((row) => row.categoryId === id);
    const originalGroups = links.map((row) => row.groupId);
    const target: CatalogTarget =
      id === null
        ? { kind: group ? "new-group" : "new-category" }
        : { kind: group ? "group" : "category", id };

    const assigned = group
      ? [
          ...data.categories.filter((c) =>
            data.categoryModifierGroups.some(
              (link) => link.groupId === id && link.categoryId === c.id,
            ),
          ),
          ...data.products.filter((product) =>
            product.optionRules.some(
              (rule) => rule.groupId === id && rule.mode === "include",
            ),
          ),
        ]
      : [];
    const names = assigned.slice(0, 3).map((item) => "«" + item.name + "»");
    const more = assigned.length > 3 ? " и ещё " + (assigned.length - 3) : "";
    const summary = assigned.length
      ? "Используется в " + names.join(", ") + more
      : null;
    const draft: CatalogCategoryDraft = {
      name: record?.name ?? "",
      isOptionGroup: group,
      required:
        record !== undefined && "minSelect" in record && record.minSelect > 0,
      nodes: record && "selectionType" in record ? editNodes(data, record) : [],
      displayMode:
        record && "displayMode" in record ? record.displayMode : "buttons",
      optionGroupIds: originalGroups,
      singleSelection:
        record !== undefined &&
        "selectionType" in record &&
        record.selectionType === "single",
    };

    editor.value = {
      kind: "category",
      target,
      draft,
      initialDraft: draft,
      summary,
    };
    version += 1;
  }

  function openProduct(target: CatalogItemIdentity | null, parent = "") {
    const data = editableCatalog();

    if (data === null) {
      return;
    }

    if (target === null) {
      const draft: CatalogProductDraft = {
        categoryId: parent ? "category:" + parent : "",
        optionRules: [],
        name: "",
        description: "",
        image: null,
        hasSizes: false,
        price: "",
        choices: createChoiceDrafts([]),
      };

      editor.value = {
        kind: "product",
        target: { kind: "new-product" },
        draft,
        initialDraft: draft,
        summary: null,
      };
    } else if (target.kind === "product") {
      const product = data.products.find((row) => row.id === target.id);

      if (product === undefined) {
        return;
      }

      const choices = createChoiceDrafts(product.priceChoices);

      const draft: CatalogProductDraft = {
        categoryId: `category:${product.categoryId}`,
        optionRules: product.optionRules,
        name: product.name,
        description: product.description,
        image: product.imageId,
        hasSizes: product.price === null,
        price: product.price === null ? "" : String(product.price),
        choices,
      };

      editor.value = {
        kind: "product",
        target: { kind: "product", id: product.id },
        draft,
        initialDraft: draft,
        summary: null,
      };
    } else if (target.kind === "option") {
      const option = data.modifierOptions.find((row) => row.id === target.id);

      if (option === undefined) {
        return;
      }

      const group = data.modifierGroups.find(
        (row) => row.id === option.groupId,
      );

      const draft: CatalogProductDraft = {
        categoryId: `group:${option.groupId}`,
        optionRules: [],
        name: option.name,
        description: "",
        image: null,
        hasSizes: false,
        price: String(option.priceDelta),
        choices: createChoiceDrafts([]),
      };

      editor.value = {
        kind: "product",
        target: { kind: "option", id: option.id },
        draft,
        initialDraft: draft,
        summary: group === undefined ? null : `Группа: «${group.name}»`,
      };
    }

    version += 1;
  }

  function updateCategory(draft: CatalogCategoryDraft) {
    const current = editor.value;

    if (
      current?.kind !== "category" ||
      busy.value ||
      confirmation.value !== null
    ) {
      return;
    }

    const next =
      "id" in current.target
        ? { ...draft, isOptionGroup: current.draft.isOptionGroup }
        : draft;

    editor.value = { ...current, draft: next };
    version += 1;
  }

  function updateProduct(draft: CatalogProductDraft) {
    const current = editor.value;

    if (
      current?.kind !== "product" ||
      busy.value ||
      confirmation.value !== null
    ) {
      return;
    }

    editor.value = {
      ...current,
      draft:
        current.draft.categoryId === draft.categoryId
          ? draft
          : {
              ...draft,
              optionRules: draft.optionRules.filter(
                (rule) =>
                  rule.mode === "include" ||
                  catalog.data?.categoryModifierGroups.some(
                    (link) =>
                      "category:" + link.categoryId === draft.categoryId &&
                      link.groupId === rule.groupId,
                  ),
              ),
            },
    };
    version += 1;
  }

  function requestClose() {
    if (busy.value || confirmation.value) {
      return;
    }

    if (state.value === "dirty") {
      requestConfirmation(
        "discard",
        "Закрыть без сохранения?",
        "Изменения в этой форме будут потеряны.",
      );

      return;
    }

    close();
  }

  function close() {
    if (busy.value) {
      return;
    }

    editor.value = null;
    pendingConfirmation.value = null;
    version += 1;
  }

  function buildCategorySave(
    current: Extract<CatalogEditor, { kind: "category" }>,
    name: string,
  ): CatalogCommand | null {
    const id = "id" in current.target ? current.target.id : null;

    if (current.draft.isOptionGroup) {
      if (nodeError(current.draft.nodes, current.draft.required)) {
        return null;
      }

      return {
        action: "save-group",
        tree: makeTree(current.draft.nodes, current.draft.required),
        displayMode: current.draft.displayMode,
        singleSelection: current.draft.singleSelection,
        target: id === null ? { kind: "new-group" } : { kind: "group", id },
        name,
      };
    }

    const groups = current.draft.optionGroupIds;
    const groupsChanged = !sameGroups(
      groups,
      current.initialDraft.optionGroupIds,
    );

    return {
      action: "save-category",
      target: id === null ? { kind: "new-category" } : { kind: "category", id },
      name,
      association:
        id !== null && !groupsChanged
          ? { kind: "keep" }
          : { kind: "replace", groupIds: groups },
    };
  }

  function buildProductSave(
    current: Extract<CatalogEditor, { kind: "product" }>,
    name: string,
  ): CatalogCommand | null {
    const id = "id" in current.target ? current.target.id : null;
    const [kind, parentId] = current.draft.categoryId.split(":");

    if (parentId === undefined) {
      return null;
    }

    if (kind === "group") {
      const amount = parseCatalogMoney(current.draft.price);

      if (amount === null) {
        return null;
      }

      return {
        action: "save-option",
        target: id === null ? { kind: "new-option" } : { kind: "option", id },
        groupId: parentId,
        name,
        amount,
      };
    }

    if (kind !== "category") {
      return null;
    }

    const target =
      id === null
        ? { kind: "new-product" as const }
        : { kind: "product" as const, id };
    const { description, image } = current.draft;
    const product = {
      name,
      categoryId: parentId,
      optionRules: current.draft.optionRules,
      image: getImageChange(image, current.initialDraft.image),
      ...(id === null || description !== current.initialDraft.description
        ? { description }
        : {}),
    };

    if (!current.draft.hasSizes) {
      const amount = parseCatalogMoney(current.draft.price);

      if (amount === null) {
        return null;
      }

      return {
        action: "save-product",
        target,
        values: {
          ...product,
          pricing: { kind: "fixed", amount },
        },
      };
    }

    const choices = readPricedChoices(current.draft.choices);

    if (choices === null) {
      return null;
    }

    return {
      action: "save-product",
      target,
      values: {
        ...product,
        pricing: { kind: "choices", choices },
      },
    };
  }

  async function submit() {
    const command = saveCommand.value;
    const data = catalog.data;

    if (command === null || data === null) {
      return;
    }

    if (command.action === "save-group" && command.target.kind === "group") {
      const id = command.target.id;
      const removed = data.modifierOptions.filter(
        (o) =>
          o.groupId === id &&
          !command.tree.options.some((item) => item.id === o.id),
      );

      if (removed.length) {
        requestConfirmation(
          command,
          "Удалить опции?",
          removed.map((o) => o.name).join(", ") +
            ". Изменение коснётся всех товаров с этими опциями.",
        );

        return;
      }
    }

    if (
      command.action === "save-category" &&
      command.target.kind === "category" &&
      command.association.kind === "replace"
    ) {
      const categoryId = command.target.id;
      const retainedGroups = new Set(command.association.groupIds);
      const removedNames = data.categoryModifierGroups.flatMap((link) => {
        if (
          link.categoryId !== categoryId ||
          retainedGroups.has(link.groupId)
        ) {
          return [];
        }

        const group = data.modifierGroups.find(({ id }) => id === link.groupId);

        return group === undefined ? [] : [group.name];
      });

      if (removedNames.length > 0) {
        requestConfirmation(
          command,
          "Отключить опции?",
          `Из категории будут убраны настройки: ${removedNames.join(", ")}.`,
        );

        return;
      }
    }

    if (
      command.action === "save-product" &&
      command.target.kind === "product"
    ) {
      const productId = command.target.id;
      const product = data.products.find(({ id }) => id === productId);
      const pricing = command.values.pricing;
      const retainedIds = new Set(
        pricing.kind === "choices"
          ? pricing.choices.map((choice) => choice.id)
          : [],
      );
      const removed =
        product?.priceChoices.filter((choice) => !retainedIds.has(choice.id)) ??
        [];

      if (removed.length > 0) {
        const consequence =
          pricing.kind === "fixed"
            ? "Будет сохранена одна цена."
            : "Остальные ценовые опции сохранятся.";

        requestConfirmation(
          command,
          "Сохранить изменения товара?",
          `Будут удалены ценовые опции: ${removed.map((choice) => choice.portionLabel).join(", ")}. ${consequence}`,
        );

        return;
      }
    }

    await execute(command);
  }

  function requestDelete() {
    const current = editor.value;

    if (current === null || !("id" in current.target) || busy.value) {
      return;
    }

    requestConfirmation(
      { action: "archive", target: current.target },
      "Удалить из меню?",
      `«${current.initialDraft.name}» будет удалён из меню. Данные ранее оформленных заказов сохранятся.`,
    );
  }

  function requestConfirmation(
    command: CatalogConfirmation["command"],
    title: string,
    description: string,
  ) {
    pendingConfirmation.value = {
      version,
      readRevision: catalog.readRevision,
      command,
      title,
      description,
    };
  }

  async function confirm() {
    const current = confirmation.value;

    if (current === null) {
      return;
    }

    // Подтверждение относится только к той версии черновика, которую видел пользователь.
    if (current.version !== version || busy.value) {
      return;
    }

    pendingConfirmation.value = null;
    if (current.command === "discard") {
      close();

      return;
    }

    await execute(current.command);
  }

  async function execute(command: CatalogCommand) {
    const expectedVersion = version;

    notice.clear("catalog");
    const result = await catalog.execute(command);

    if (expectedVersion !== version) {
      return;
    }

    if (result.kind === "confirmed") {
      editor.value = null;
      notice.show(
        "success",
        command.action === "archive"
          ? "Позиция удалена из меню."
          : "Изменения сохранены.",
        "catalog",
      );
    } else if (result.kind === "rejected") {
      notice.show("error", result.message, "catalog");
    } else if (result.kind === "failed") {
      notice.show(
        "error",
        "Не удалось изменить меню. Попробуйте ещё раз.",
        "catalog",
      );
    }
  }

  function cancelConfirmation() {
    if (!busy.value) {
      pendingConfirmation.value = null;
    }
  }

  function reset() {
    editor.value = null;
    pendingConfirmation.value = null;
    version += 1;
  }

  return {
    editor: readonly(editor),
    confirmation,
    busy,
    mode,
    canSave,
    categoryOptions,
    productOptions,
    productOption,
    openCategory,
    openProduct,
    updateCategory,
    updateProduct,
    requestClose,
    submit,
    requestDelete,
    confirm,
    cancelConfirmation,
    reset,
  };
}

function getImageChange(
  image: CatalogProductDraft["image"],
  original: CatalogProductDraft["image"],
): CatalogProductValues["image"] {
  if (image instanceof File) {
    return { kind: "replace", file: image };
  }

  return { kind: image === null && original !== null ? "remove" : "keep" };
}

function sameGroups(
  left: readonly string[],
  right: readonly string[],
): boolean {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

function hasDraftChanges(current: CatalogEditor | null): boolean {
  if (current === null) {
    return false;
  }

  if (current.draft.name.trim() !== current.initialDraft.name.trim()) {
    return true;
  }

  if (current.kind === "category") {
    const { draft, initialDraft } = current;

    if (draft.isOptionGroup !== initialDraft.isOptionGroup) {
      return true;
    }

    return draft.isOptionGroup
      ? draft.required !== initialDraft.required ||
          JSON.stringify(draft.nodes) !== JSON.stringify(initialDraft.nodes) ||
          draft.singleSelection !== initialDraft.singleSelection ||
          draft.displayMode !== initialDraft.displayMode
      : !sameGroups(draft.optionGroupIds, initialDraft.optionGroupIds);
  }

  const { draft, initialDraft } = current;

  if (
    JSON.stringify(draft.optionRules) !==
      JSON.stringify(initialDraft.optionRules) ||
    draft.categoryId !== initialDraft.categoryId ||
    draft.description !== initialDraft.description ||
    (!draft.categoryId.startsWith("group:") &&
      draft.image !== initialDraft.image) ||
    draft.hasSizes !== initialDraft.hasSizes
  ) {
    return true;
  }

  if (!draft.hasSizes) {
    return draft.price !== initialDraft.price;
  }

  return (
    draft.choices.length !== initialDraft.choices.length ||
    draft.choices.some((choice, index) => {
      const initialChoice = initialDraft.choices[index];

      return (
        initialChoice === undefined ||
        choice.key !== initialChoice.key ||
        normalizeCatalogChoiceLabel(choice.label) !==
          normalizeCatalogChoiceLabel(initialChoice.label) ||
        choice.price.trim() !== initialChoice.price.trim()
      );
    })
  );
}
