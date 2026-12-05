import { orderNotificationsMessages } from "@/entities/customer/model/order-notifications.store.constants";

function getAndroidInstallSteps(userAgent: string): string {
  if (/SamsungBrowser\//i.test(userAgent)) {
    return "Если в адресной строке Samsung Internet есть значок установки, нажмите его. Команда также может быть в меню браузера.";
  }

  if (/Firefox\//i.test(userAgent)) {
    return "Откройте меню Firefox ⋮, выберите «Установить», если команда доступна, и подтвердите установку.";
  }

  if (
    /Chrome\//i.test(userAgent) &&
    !/(?:EdgA|OPR|Vivaldi|YaBrowser|DuckDuckGo|UCBrowser|HuaweiBrowser|MiuiBrowser|Silk)\/|; wv\b/i.test(
      userAgent,
    )
  ) {
    return "Откройте меню Chrome ⋮. Выберите «Установить и создать ярлык» или «Добавить на главный экран», затем «Установить», если есть выбор.";
  }

  return "Проверьте меню браузера и адресную строку. Если есть команда «Установить», выберите её.";
}

export function getAccountGuidance() {
  const { maxTouchPoints, userAgent } = navigator;
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const iosVersion = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)_(\d+)/.exec(
    userAgent,
  );
  const iosInstallationSupported =
    iosVersion === null ||
    Number(iosVersion[1]) > 16 ||
    (Number(iosVersion[1]) === 16 && Number(iosVersion[2]) >= 4);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true);
  const safariOnMac =
    !ios && /Macintosh.*Version\/[\d.]+.*Safari\//.test(userAgent);
  const iosInstall = ios && !standalone && iosInstallationSupported;
  const androidInstall = /Android/i.test(userAgent) && !standalone;

  let blocked: string = orderNotificationsMessages.blocked;

  if (ios) {
    blocked =
      "Откройте «Настройки» → «Уведомления» → «Экспресса» и разрешите уведомления.";
  } else if (safariOnMac) {
    blocked =
      "Откройте Safari → «Настройки» → «Веб-сайты» → «Уведомления» и разрешите уведомления для сайта.";
  }

  return {
    iosInstall,
    androidInstall: androidInstall
      ? {
          title: "Установить «Экспрессу»",
          steps: getAndroidInstallSteps(userAgent),
        }
      : null,
    blocked,
  };
}
