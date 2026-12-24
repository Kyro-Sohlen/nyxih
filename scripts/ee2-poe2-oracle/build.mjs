// Build the test-only headless EE2 oracle. Run from the Nyxih repository root.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const root = process.cwd();
const scripts = path.join(root, "scripts", "ee2-poe2-oracle");
const ee2 = path.join(root, ".tools", "Exiled-Exchange-2", "renderer");
const modules = path.join(ee2, "node_modules");

if (!fs.existsSync(modules)) {
  throw new Error(
    "EE2 reference dependencies are missing. Run npm ci --ignore-scripts in .tools/Exiled-Exchange-2/renderer first."
  );
}

// EE2's checked-in public ndjson has no *.index.bin files: Vite normally
// generates them. Its own generator creates only ignored derived files.
execFileSync(process.execPath, [path.join(ee2, "src", "assets", "make-index-files.mjs")], {
  cwd: ee2,
  stdio: "inherit",
});

const mockPlugin = {
  name: "nyxih-ee2-oracle-mocks",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^@\/web\/background\/IPC$/ }, () => ({
      path: path.join(scripts, "mock-ipc.ts"),
    }));
    pluginBuild.onResolve(
      { filter: /(?:^@\/assets\/client-string-loader$|(?:^|\/)client-string-loader(?:\.ts)?$)/ },
      () => ({ path: path.join(scripts, "mock-clientstrings.ts") })
    );
    pluginBuild.onResolve(
      { filter: /(?:^@\/web\/Config$|(?:^|\/)Config(?:\.ts)?$)/ },
      () => ({ path: path.join(scripts, "mock-config.ts") })
    );
  },
};

await build({
  entryPoints: [path.join(scripts, "entry.ts")],
  outfile: path.join(root, ".smoke", "ee2-poe2-oracle-bundle.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  define: { "import.meta.env.BASE_URL": '""' },
  alias: { "@": path.join(ee2, "src") },
  plugins: [mockPlugin],
  logLevel: "warning",
});
console.log("Built .smoke/ee2-poe2-oracle-bundle.cjs");
