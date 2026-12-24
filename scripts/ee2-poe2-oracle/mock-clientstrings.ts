import fs from "node:fs";
import path from "node:path";

export async function loadClientStrings(lang: string) {
  const root = process.env.NYXIH_EE2_PUBLIC_DATA;
  if (!root) throw new Error("Nyxih EE2 public data environment is missing");
  const file = path.join(root, lang, "client_strings.js");
  const source = fs.readFileSync(file, "utf8");
  const dataUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
  return (await import(dataUrl)).default;
}
