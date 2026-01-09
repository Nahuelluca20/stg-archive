import { defineConfig } from "drizzle-kit";

export default defineConfig({
	dialect: "sqlite",
	schema: "./src/db/schema/index.ts",
	out: "./db/migrations",
	dbCredentials: {
		url: ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/a06d8c0def50028211322e8a9db7dead1934b235ad2c34332ccf7fd5e2864d83.sqlite",
	},
});
