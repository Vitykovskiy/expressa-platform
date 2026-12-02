import type { OperatingSettingsDto } from "./settings.dto.types";
import type {
  OperatingSettings,
  SettingsDraft,
  SettingsInput,
} from "./settings.types";

export function mapSettings(dto: OperatingSettingsDto): OperatingSettings {
  return {
    weeklyHours: dto.weeklyHours.map(({ opensAt, closesAt }) => ({
      opensAt,
      closesAt,
    })),
    slotCapacity: dto.slotCapacity,
    slotMinutes: dto.slotMinutes,
    timeZone: dto.timeZone,
    updatedAt: dto.updatedAt,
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
    slotCapacity:
      draft.slotCapacity === baseline.slotCapacity
        ? fresh.slotCapacity
        : draft.slotCapacity,
  };
}

export function sameSettings(
  left: SettingsInput | SettingsDraft,
  right: SettingsInput | SettingsDraft,
): boolean {
  return (
    left.slotCapacity === right.slotCapacity &&
    left.weeklyHours.length === right.weeklyHours.length &&
    left.weeklyHours.every((day, index) => {
      const other = right.weeklyHours[index];

      return day.opensAt === other?.opensAt && day.closesAt === other.closesAt;
    })
  );
}
