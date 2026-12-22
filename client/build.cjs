const { buildSync } = require("esbuild");

const apiKey = process.env.FIREBASE_API_KEY?.trim();
if (!apiKey) {
  console.error("Set FIREBASE_API_KEY in .env or in the environment before building.");
  process.exit(1);
}

buildSync({
  entryPoints: ["client/proposal-client.js"],
  bundle: true,
  format: "iife",
  target: "es2022",
  outfile: "build/proposal-client.js",
  define: { "process.env.FIREBASE_API_KEY": JSON.stringify(apiKey) },
});
