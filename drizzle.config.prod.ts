import { defineConfig } from "drizzle-kit";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.CLOUDFLARE_DATABASE_ID;
const token = process.env.CLOUDFLARE_D1_TOKEN;

if (!accountId || !databaseId || !token) {
	throw new Error(
		"Missing required env vars: CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_DATABASE_ID, CLOUDFLARE_D1_TOKEN",
	);
}

export default defineConfig({
	dialect: "sqlite",
	driver: "d1-http",
	schema: "./src/db/schema/index.ts",
	out: "./db/migrations",
	dbCredentials: {
		accountId,
		databaseId,
		token,
	},
});
