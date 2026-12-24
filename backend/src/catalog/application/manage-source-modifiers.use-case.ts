import {
  assertCurrentModifierGroup,
  assertCurrentModifierOption,
  assertPublishableModifierGroup,
} from "../domain/modifier-admin.policy";
import { normalizeModifierDefaults } from "../domain/modifier-option-defaults";
import type {
  AdminModifierGroup,
  AdminModifierOption,
  ModifierGroupDetails,
  ModifierOptionInput,
} from "../domain/modifier-admin.policy.types";
import type { ModifiersUnitOfWork } from "./modifiers.repository.types";
import type {
  SourceActor,
  SourceGroupWrite,
  SourceOptionWrite,
} from "./source-menu.types";
import { resolveTree } from "../domain/option-tree";
import { saveModifierOptions } from "./save-modifier-options";

export class ManageSourceModifiersUseCase {
  constructor(private readonly unitOfWork: ModifiersUnitOfWork) {}

  saveGroup(
    input: SourceGroupWrite,
    actor: SourceActor,
    groupId: string | null,
  ): Promise<AdminModifierGroup> {
    return this.unitOfWork
      .run(
        async (repository) => {
          const before =
            groupId === null
              ? null
              : assertCurrentModifierGroup(
                  await repository.findGroupById(groupId),
                );

          let options: ModifierOptionInput[] = before?.options ?? [];

          if (input.tree) {
            options = resolveTree(input.tree, before);
          } else if (!before?.sections) {
            options = normalizeModifierDefaults(options);
          }

          const details: ModifierGroupDetails = {
            name: input.name,
            displayMode: input.displayMode ?? before?.displayMode ?? "buttons",
            selectionType: input.singleSelection ? "single" : "multiple",
            sections: input.tree?.sections ?? before?.sections,
            minSelect: input.tree
              ? Number(input.tree.required)
              : (before?.minSelect ?? 0),
            maxSelect: input.singleSelection ? 1 : options.length,
            isActive: before?.isActive ?? true,
          };

          assertPublishableModifierGroup(details, options);

          const after =
            before === null
              ? await repository.createGroup(details, options)
              : await repository.updateGroup(before.id, details, options);

          return { before, after };
        },
        (repository, { before, after }) =>
          repository.writeAudit({
            ...actor,
            action:
              before === null
                ? "MODIFIER_GROUP_CREATED"
                : "MODIFIER_GROUP_UPDATED",
            entityType: "modifier_group",
            entityId: after.id,
            before,
            after,
          }),
      )
      .then(({ after }) => after);
  }

  saveOption(
    input: SourceOptionWrite,
    actor: SourceActor,
    target: { groupId: string } | { optionId: string },
  ): Promise<AdminModifierOption> {
    return this.unitOfWork
      .run(
        async (repository) => {
          let before: AdminModifierOption | null = null;
          let groupId: string;

          if ("optionId" in target) {
            before = assertCurrentModifierOption(
              await repository.findOptionById(target.optionId),
            );
            groupId = before.groupId;
          } else {
            groupId = target.groupId;
          }

          const group = assertCurrentModifierGroup(
            await repository.findGroupById(groupId),
          );
          const details =
            before === null
              ? {
                  ...input,
                  sortOrder: group.options.reduce(
                    (order, option) => Math.max(order, option.sortOrder + 1),
                    0,
                  ),
                  isDefault: false,
                  isAvailable: true,
                }
              : { ...before, ...input, inheritsPrice: false };
          const options =
            before === null
              ? [...group.options, details]
              : group.options.map((option) =>
                  option.id === before.id ? details : option,
                );
          const afterGroup = await saveModifierOptions(
            repository,
            group,
            options,
          );
          const after = afterGroup.options.find(
            (option) => option.sortOrder === details.sortOrder,
          );

          if (after === undefined) {
            throw new Error("Saved modifier option was not returned");
          }

          return { before, after, beforeGroup: group, afterGroup };
        },
        (repository, result) =>
          repository.writeAudit({
            ...actor,
            action:
              result.before === null
                ? "MODIFIER_OPTION_CREATED"
                : "MODIFIER_OPTION_UPDATED",
            entityType: "modifier_option",
            entityId: result.after.id,
            before: result.beforeGroup,
            after: result.afterGroup,
          }),
      )
      .then(({ after }) => after);
  }
}
