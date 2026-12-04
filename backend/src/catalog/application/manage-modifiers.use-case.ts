import {
  assertCurrentModifierGroup,
  assertCurrentModifierOption,
  assertFullModifierOptionReorder,
} from "../domain/modifier-admin.policy";
import { saveModifierOptions } from "./save-modifier-options";
import type { AdminModifierOption } from "../domain/modifier-admin.policy.types";
import type {
  ArchiveModifierGroupCommand,
  ArchiveModifierOptionCommand,
  ModifiersUnitOfWork,
  ReorderModifierOptionsCommand,
} from "./modifiers.repository.types";

export class ManageModifiersUseCase {
  constructor(private readonly unitOfWork: ModifiersUnitOfWork) {}

  async archiveGroup(command: ArchiveModifierGroupCommand): Promise<void> {
    await this.unitOfWork.run(
      async (repository) => {
        const before = assertCurrentModifierGroup(
          await repository.findGroupById(command.groupId),
        );

        return { before, after: await repository.archiveGroup(before.id) };
      },
      (repository, result) =>
        repository.writeAudit({
          actorId: command.actorId,
          requestId: command.requestId,
          action: "MODIFIER_GROUP_ARCHIVED",
          entityType: "modifier_group",
          entityId: result.after.id,
          before: result.before,
          after: result.after,
        }),
    );
  }
  async reorderOptions(
    command: ReorderModifierOptionsCommand,
  ): Promise<AdminModifierOption[]> {
    return this.unitOfWork
      .run(
        async (repository) => {
          const before = assertCurrentModifierGroup(
            await repository.findGroupById(command.groupId),
          );

          assertFullModifierOptionReorder(
            before.options,
            command.groupId,
            command.optionIds,
          );
          const ordered = await repository.reorderOptions(
            before.options,
            command.optionIds,
          );
          const after = await saveModifierOptions(repository, before, ordered);

          return { before, after };
        },
        (repository, result) =>
          repository.writeAudit({
            actorId: command.actorId,
            requestId: command.requestId,
            action: "MODIFIER_OPTION_REORDERED",
            entityType: "modifier_group",
            entityId: result.after.id,
            before: result.before,
            after: result.after,
          }),
      )
      .then(({ after }) => after.options);
  }

  async archiveOption(command: ArchiveModifierOptionCommand): Promise<void> {
    await this.unitOfWork.run(
      async (repository) => {
        const option = assertCurrentModifierOption(
          await repository.findOptionById(command.optionId),
        );
        const before = assertCurrentModifierGroup(
          await repository.findGroupById(option.groupId),
        );
        const after = await saveModifierOptions(
          repository,
          before,
          before.options.filter((current) => current.id !== option.id),
        );

        return { before, after, option };
      },
      (repository, result) =>
        repository.writeAudit({
          actorId: command.actorId,
          requestId: command.requestId,
          action: "MODIFIER_OPTION_ARCHIVED",
          entityType: "modifier_option",
          entityId: result.option.id,
          before: result.before,
          after: result.after,
        }),
    );
  }
}
