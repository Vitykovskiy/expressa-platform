import { computed } from "vue";
import {
  MODAL_MAX_WIDTH,
  MODAL_SHEET_STYLE,
} from "../../../shared/ui/operations/OperationsModal.constants";
import { useMobileSheetViewport } from "../../../shared/ui/operations/useMobileSheetViewport";
import { USER_DIALOG_CONTENT_STYLE } from "./Users.constants";

export function useUserDialogViewport(desktopWidth: number) {
  const mobileViewport = useMobileSheetViewport();

  const dialogWidth = computed(() =>
    mobileViewport.value ? MODAL_SHEET_STYLE.width : desktopWidth,
  );
  const dialogMaxWidth = computed(() =>
    mobileViewport.value ? MODAL_SHEET_STYLE.maxWidth : MODAL_MAX_WIDTH,
  );
  const dialogStyle = computed(() =>
    mobileViewport.value ? MODAL_SHEET_STYLE : USER_DIALOG_CONTENT_STYLE,
  );

  return {
    mobileViewport,
    dialogWidth,
    dialogMaxWidth,
    dialogStyle,
  };
}
