// Imported first by index.ts so server/.env is loaded before any other module reads process.env.
try {
  process.loadEnvFile(".env");
} catch {}
