import { parseSettingsCapacity } from "./settings.validation";
import type { OperatingSettingsDto } from "./settings.dto.types";
import type {
  DailyHours,
  SettingsDraft,
  SettingsInput,
} from "./settings.types";

export function mapSettings(dto: OperatingSettingsDto): SettingsInput {
  return {
    weeklyHours: dto.weeklyHours.map(({ opensAt, closesAt }) => ({
      opensAt,
      closesAt,
    })),
    slotCapacity: dto.slotCapacity,
  };
}

export function settingsToDraft(settings: SettingsInput): SettingsDraft {
  return {
    weeklyHours: settings.weeklyHours,
    slotCapacity: String(settings.slotCapacity),
  };
}

export function rebaseSettingsDraft(
  draft: SettingsDraft,
  baseline: SettingsDraft,
  fresh: SettingsDraft,
): SettingsDraft {
  const draftCapacity = parseSettingsCapacity(draft.slotCapacity);
  const keepDraftCapacity =
    draftCapacity === null ||
    (draftCapacity !== parseSettingsCapacity(baseline.slotCapacity) &&
      draftCapacity !== parseSettingsCapacity(fresh.slotCapacity));

  return {
    weeklyHours: draft.weeklyHours.map((day, index) => {
      const original = baseline.weeklyHours[index];
      const server = fresh.weeklyHours[index];

      if (!original || !server) {
        throw new Error("Incomplete weekly schedule");
      }

      // Каждая из двух ячеек может независимо меняться у сотрудника и на сервере.
      return {
        opensAt:
          day.opensAt === original.opensAt ? server.opensAt : day.opensAt,
        closesAt:
          day.closesAt === original.closesAt ? server.closesAt : day.closesAt,
      };
    }),
    slotCapacity: keepDraftCapacity ? draft.slotCapacity : fresh.slotCapacity,
  };
}

export function sameWeeklyHours(
  left: readonly DailyHours[],
  right: readonly DailyHours[],
): boolean {
  return (
    left.length === right.length &&
    left.every((day, index) => {
      const other = right[index];

      return (
        other !== undefined &&
        day.opensAt === other.opensAt &&
        day.closesAt === other.closesAt
      );
    })
  );
}
