export function formatAppDocumentTitle(section?: string): string {
  const appName = import.meta.env.APP_NAME;

  if (!section) {
    return appName;
  }

  return import.meta.env.APP_NAME_PREFIXED
    ? `${appName} — ${section}`
    : `${section} — ${appName}`;
}
