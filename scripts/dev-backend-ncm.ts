// Keep Scopify's backend port while retaining the upstream startup sequence.
process.env.PORT ||= "3838";
await import("../repo/backend/ncm-api/app.js");
