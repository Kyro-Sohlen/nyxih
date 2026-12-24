const config: any = {
  language: "en",
  preferredTradeSite: "default",
  realm: "pc-ggg",
  widgets: [
    {
      wmType: "price-check",
      savedAugments: {},
      searchStatRange: 10,
      apiLatencySeconds: 0,
    },
  ],
};

export function AppConfig(type?: string) {
  return type
    ? config.widgets.find((widget: any) => widget.wmType === type)
    : config;
}

export function poeWebApi() {
  return "https://www.pathofexile.com";
}

export function updateConfig() {}
export function saveConfig() {}
export function pushHostConfig() {}
export async function initConfig() {}
export const TipsFrequency = { Always: 1 };
