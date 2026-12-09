// Rough device and in-app-browser detection from the user agent, for test reports.

export function deviceName(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): string {
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Mac OS X/.test(ua)
          ? touchPoints > 1
            ? 'iPad'
            : 'Mac'
          : /Windows/.test(ua)
            ? 'Windows'
            : /CrOS/.test(ua)
              ? 'ChromeOS'
              : /Linux/.test(ua)
                ? 'Linux'
                : 'unknown OS'
  const app = inAppName(ua)
  const browser =
    /SamsungBrowser\/(\d+)/.exec(ua)?.[0] ??
    /EdgA?\/(\d+)/.exec(ua)?.[0] ??
    /CriOS\/(\d+)/.exec(ua)?.[0] ??
    /FxiOS\/(\d+)/.exec(ua)?.[0] ??
    /Firefox\/(\d+)/.exec(ua)?.[0] ??
    /Chrome\/(\d+)/.exec(ua)?.[0] ??
    (/Version\/(\d+[.\d]*).*Safari/.exec(ua) ? `Safari/${/Version\/(\d+)/.exec(ua)?.[1]}` : 'unknown browser')
  return `${os}, ${browser.replace('/', ' ')}${app ? `, in ${app}` : ''}`
}

export function inAppName(ua = navigator.userAgent): string | undefined {
  const apps: [RegExp, string][] = [
    [/FBAN|FBAV|FB_IAB/, 'Facebook/Messenger'],
    [/Instagram/, 'Instagram'],
    [/WhatsApp/, 'WhatsApp'],
    [/Line\//, 'LINE'],
    [/MicroMessenger/, 'WeChat'],
    [/Snapchat/, 'Snapchat'],
    [/musical_ly|TikTok/, 'TikTok'],
    [/Twitter/, 'X/Twitter'],
    [/Discord/, 'Discord'],
    [/Telegram/, 'Telegram'],
    [/GSA\//, 'Google app'],
    [/; wv\)/, 'an Android WebView'],
  ]
  return apps.find(([re]) => re.test(ua))?.[1]
}
