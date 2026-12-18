import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const portals = {
  "imaging-center":"imaging-center-portal",
  admin: "super-admin-portal",
  lab: "lab-portal",
  provider: "provider-portal",
  hmo: "hmo",
};
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
http
  .createServer(async (req, res) => {
    try {
      const segments = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      )
        .split("/")
        .filter(Boolean);
      const portal = Object.hasOwn(portals, segments[0])
        ? portals[segments.shift()]
        : "patient-portal";
      const root = portal === "hmo" ? path.resolve("apps/hmo") : path.resolve("apps", portal, "dist");
      const file = path.resolve(root, segments.join("/") || "index.html");
      if (!file.startsWith(root + path.sep)) {
        res.writeHead(404).end();
        return;
      }
      const target = path.extname(file) ? file : path.join(root, "index.html");
      const bytes = await readFile(target);
      res
        .writeHead(200, {
          "Content-Type":
            types[path.extname(target)] || "application/octet-stream",
        })
        .end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(4180, "127.0.0.1");
