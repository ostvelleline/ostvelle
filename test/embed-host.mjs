// A separate origin for checking the embed: node test/embed-host.mjs <job id>
import http from "node:http";

const id = process.argv[2] ?? "";
const site = process.env.OSTVELLE_URL ?? "http://localhost:4173";
if (!/^[0-9a-f]{32}$/.test(id)) {
  console.error("Pass the id of a funded job.");
  process.exit(1);
}
http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><title>Another site</title><h1>Another site</h1><script async src="${site}/embed.js" data-job="${id}"></script>`);
}).listen(4180, () => console.log("Embed test page: http://localhost:4180"));
