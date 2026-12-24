// Test-only oracle: compile unmodified Exiled Exchange 2's parser and filter
// engine for the PoE2 behavioral differential. Never imported by Nyxih itself.
export { init } from "../../.tools/Exiled-Exchange-2/renderer/src/assets/data/index.ts";
export { parseClipboard } from "../../.tools/Exiled-Exchange-2/renderer/src/parser/index.ts";
export { createPresets } from "../../.tools/Exiled-Exchange-2/renderer/src/web/price-check/filters/create-presets.ts";
export { createFilters } from "../../.tools/Exiled-Exchange-2/renderer/src/web/price-check/filters/create-item-filters.ts";
export { createTradeRequest } from "../../.tools/Exiled-Exchange-2/renderer/src/web/price-check/trade/pathofexile-trade.ts";
export * as fixtures from "../../.tools/Exiled-Exchange-2/renderer/specs/Parser/items.ts";
