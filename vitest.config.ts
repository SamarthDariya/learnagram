import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // `server-only` throws outside React Server Components; the react-server condition makes it a no-op in tests
    server: { deps: { inline: ["server-only"] } },
    alias: { "server-only": new URL("./src/test/empty.ts", import.meta.url).pathname },
  },
});
