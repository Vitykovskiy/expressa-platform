import {
  appName,
  appToOpen,
  ordersHint,
  continueInBrowser,
  shortcutHint,
  backToAccount,
  homeScreen,
  share,
  add,
  install,
  menu,
} from "./account-install-guidance.constants";
import type {
  AccountBrowser,
  Browser,
  BrowserHints,
  GuidanceStep,
  Platform,
} from "./account-install-guidance.types";

export function readAccountBrowser(): AccountBrowser {
  const { userAgent, maxTouchPoints, userAgentData, standalone } =
    navigator as BrowserHints;
  const android =
    /Android/i.test(userAgent) || userAgentData?.platform === "Android";
  const mac = /Macintosh/.test(userAgent);
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (mac && maxTouchPoints > 1);
  const platform = identifyPlatform(ios, android, mac);
  const iosVersion = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)_(\d+)/.exec(
    userAgent,
  );
  const oldAppleMobile =
    platform === "ios" &&
    iosVersion !== null &&
    (Number(iosVersion[1]) < 16 ||
      (Number(iosVersion[1]) === 16 && Number(iosVersion[2]) < 4));

  return {
    platform,
    browser: identifyBrowser(userAgent, userAgentData),
    standalone:
      standalone === true ||
      window.matchMedia(
        "(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)",
      ).matches,
    oldAppleMobile,
  };
}

export function observeAccountNotificationAvailability(
  refresh: () => void,
): () => void {
  const { serviceWorker } = globalThis.navigator;
  let permissionStatus: PermissionStatus | undefined;
  let listening = true;

  function refreshWhenVisible() {
    if (globalThis.document.visibilityState === "visible") {
      refresh();
    }
  }

  globalThis.addEventListener("focus", refresh);
  globalThis.document.addEventListener("visibilitychange", refreshWhenVisible);

  if ("Notification" in globalThis) {
    void globalThis.navigator.permissions
      ?.query({ name: "notifications" })
      .then(
        (status) => {
          if (listening) {
            permissionStatus = status;
            status.addEventListener("change", refresh);
          }
        },
        () => undefined,
      );
  }

  serviceWorker?.addEventListener("controllerchange", refresh);

  return () => {
    listening = false;
    permissionStatus?.removeEventListener("change", refresh);
    globalThis.removeEventListener("focus", refresh);
    globalThis.document.removeEventListener(
      "visibilitychange",
      refreshWhenVisible,
    );
    serviceWorker?.removeEventListener("controllerchange", refresh);
  };
}

function identifyPlatform(
  ios: boolean,
  android: boolean,
  mac: boolean,
): Platform {
  if (ios) {
    return android ? "other" : "ios";
  }

  if (android) {
    return "android";
  }

  return mac ? "mac" : "other";
}

function identifyBrowser(
  userAgent: string,
  hints: BrowserHints["userAgentData"],
): Browser {
  if (
    /; wv\b|\b(?:FBAN|FBAV|Instagram|GSA|MicroMessenger|TikTok|Snapchat|Telegram|Line)\b/i.test(
      userAgent,
    )
  ) {
    return "embedded";
  }

  if (/SamsungBrowser\//i.test(userAgent)) {
    return "samsung";
  }

  if (/(?:Firefox|FxiOS)\//i.test(userAgent)) {
    return "firefox";
  }

  if (
    /(?:EdgA?|EdgiOS|OP[Ri]|Vivaldi|YaBrowser|DuckDuckGo|UCBrowser|HuaweiBrowser|MiuiBrowser|Silk|Brave)\//i.test(
      userAgent,
    )
  ) {
    return "other";
  }

  if (/CriOS\//i.test(userAgent)) {
    return "chrome";
  }

  if (/Chrome\//i.test(userAgent)) {
    const brands = hints?.brands;

    return brands?.length &&
      !brands.some(({ brand }) => brand === "Google Chrome")
      ? "other"
      : "chrome";
  }

  return /Version\/[\d.]+.*Safari\//.test(userAgent) ? "safari" : "other";
}

export function getNotificationGuidance(
  environment: AccountBrowser,
  availability: "unsupported" | "denied" | null,
): { status: string; steps?: readonly GuidanceStep[]; note?: string } | null {
  if (availability === "denied") {
    return {
      status: "Заблокированы",
      steps: blockedSteps(environment),
      note:
        !environment.standalone && environment.platform !== "ios"
          ? "Установка приложения не нужна."
          : undefined,
    };
  }

  if (availability !== "unsupported") {
    return null;
  }

  if (environment.oldAppleMobile) {
    return {
      status: "Чтобы включить уведомления, обновите устройство.",
      note: ordersHint,
    };
  }

  if (environment.platform === "ios" && !environment.standalone) {
    return {
      status: "Установите приложение",
      steps: appleInstallSteps(environment.browser),
    };
  }

  return { status: "Уведомления здесь недоступны", note: ordersHint };
}

function appleInstallSteps(browser: Browser): readonly GuidanceStep[] {
  const launch: GuidanceStep = [
    `Откройте ${appToOpen} с экрана «Домой». Включите уведомления в «Аккаунте».`,
  ];

  if (browser === "safari") {
    return [
      ["В Safari нажмите ", share, " и выберите ", homeScreen, "."],
      [
        "Если есть настройка ",
        { command: "«Открыть как веб-приложение»" },
        ", включите её. Нажмите ",
        add,
        ".",
      ],
      launch,
    ];
  }

  if (browser === "chrome" || browser === "firefox") {
    return [
      [
        "Нажмите ",
        share,
        " и выберите ",
        homeScreen,
        ", если есть такой пункт.",
      ],
      [
        "Подтвердите добавление. Если пункта нет, откройте сайт в Safari и добавьте его на экран «Домой».",
      ],
      launch,
    ];
  }

  return [
    [
      "Откройте сайт в ",
      { command: "Safari" },
      " и добавьте его на экран «Домой».",
    ],
    [
      "В Safari нажмите ",
      share,
      ", выберите ",
      homeScreen,
      " и нажмите ",
      add,
      ".",
    ],
    launch,
  ];
}

export function getAndroidInstallation(
  environment: AccountBrowser,
): { steps: readonly GuidanceStep[]; note: string } | null {
  if (environment.platform !== "android" || environment.standalone) {
    return null;
  }

  if (environment.browser === "embedded") {
    return {
      steps: [
        ["Откройте сайт в обычном браузере, например Chrome."],
        ["Выберите установку, если браузер её предложит."],
      ],
      note: continueInBrowser,
    };
  }

  return {
    steps: [
      ...androidBrowserSteps(environment.browser),
      [`Откройте ${appToOpen} с главного экрана.`],
    ],
    note: `${shortcutHint} ${continueInBrowser}`,
  };
}

function androidBrowserSteps(browser: Browser): readonly GuidanceStep[] {
  switch (browser) {
    case "chrome":
      return [
        ["Откройте ", menu, " в Chrome."],
        [
          "Выберите ",
          { command: "«Установить и создать ярлык»" },
          " и нажмите ",
          install,
          ", если есть такой выбор. Пункт также может называться «Добавить на главный экран».",
        ],
      ];
    case "firefox":
      return [
        [
          "В Firefox откройте ",
          menu,
          " и выберите ",
          install,
          ", если есть такой пункт.",
        ],
        ["Подтвердите добавление значка."],
      ];
    case "samsung":
      return [
        [
          "Нажмите ",
          { command: "значок установки" },
          " в адресной строке Samsung Internet. Если значка нет, проверьте меню браузера.",
        ],
        ["Подтвердите установку, если она доступна."],
      ];
    case "embedded":
    case "safari":
    case "other":
      return [
        ["Проверьте меню браузера и адресную строку."],
        [
          "Выберите ",
          install,
          " или «Добавить на главный экран», если есть такой пункт.",
        ],
      ];
  }
}

function blockedSteps(environment: AccountBrowser): readonly GuidanceStep[] {
  const { platform, browser, standalone } = environment;
  const returnStep: GuidanceStep = [backToAccount];

  if ((platform === "ios" || platform === "mac") && standalone) {
    return [
      [
        "Откройте ",
        { command: "«Настройки» → «Уведомления»" },
        ` и выберите ${appName}.`,
      ],
      ["Разрешите уведомления.", " ", backToAccount],
    ];
  }

  if (platform === "mac" && browser === "safari") {
    return [
      [
        "В Safari откройте ",
        { command: "«Настройки» → «Веб-сайты» → «Уведомления»" },
        ".",
      ],
      ["Разрешите уведомления для сайта.", " ", backToAccount],
    ];
  }

  if (platform === "android" && browser === "chrome" && !standalone) {
    return [
      [
        "Откройте ",
        { command: "«Настройки сайта»" },
        " рядом с адресом или в меню Chrome. В разрешениях уведомлений выберите ",
        { command: "«Разрешить»" },
        " или сбросьте запрет.",
      ],
      [
        "Если уведомления отключены и в Android, разрешите их для Chrome в настройках телефона.",
      ],
      returnStep,
    ];
  }

  if (platform === "android") {
    return [
      [
        "Откройте разрешения сайта в настройках браузера. Разрешите уведомления или сбросьте запрет.",
      ],
      [
        "Если уведомления отключены и в Android, разрешите их для браузера в настройках телефона.",
      ],
      returnStep,
    ];
  }

  return [
    [
      "Откройте настройки сайта рядом с адресом. В разрешениях уведомлений выберите ",
      { command: "«Разрешить»" },
      " или сбросьте запрет.",
    ],
    returnStep,
  ];
}
