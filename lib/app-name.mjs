/** The app name for markdown text: no line breaks, special characters escaped. */
export function plainName(appName) {
  return String(appName)
    .replace(/[\r\n]+/g, '')
    .replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, '\\$&');
}
