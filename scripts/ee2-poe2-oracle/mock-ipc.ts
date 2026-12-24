import fs from "node:fs";

export const Host = {
  async proxy(url: string) {
    const statsFile = process.env.NYXIH_EE2_TRADE_STATS_CACHE;
    const itemsFile = process.env.NYXIH_EE2_TRADE_ITEMS_CACHE;
    if (!statsFile || !itemsFile) {
      throw new Error("Nyxih EE2 oracle cache environment is missing");
    }
    let text: string;
    if (String(url).endsWith("/stats")) {
      const cached = JSON.parse(fs.readFileSync(statsFile, "utf8"));
      text = JSON.stringify({ result: cached.groups || cached.result });
    } else if (String(url).endsWith("/items")) {
      text = fs.readFileSync(itemsFile, "utf8");
    } else {
      throw new Error(`Unexpected EE2 oracle proxy URL: ${url}`);
    }
    return {
      ok: true,
      status: 200,
      text: async () => text,
      json: async () => JSON.parse(text),
    };
  },
};

export default { Host };
