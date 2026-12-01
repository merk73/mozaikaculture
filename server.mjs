import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHome } from "./scripts/render-home.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const homePath = join(root, "index.html");
const homePage = Buffer.from(await renderHome());
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
};

async function handleStatic(request, response) {
  let decodedPath;
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Некорректный адрес страницы");
    return;
  }
  const safePath = normalize(decodedPath).replace(/^(\.\.[/\\])+/, "");
  let filePath = join(root, safePath === "/" ? "index.html" : safePath);

  try {
    let fileStat = await stat(filePath);
    if (fileStat.isDirectory()) {
      filePath = join(filePath, "index.html");
      fileStat = await stat(filePath);
    }

    const generatedHome = filePath === homePath ? homePage : null;
    const size = generatedHome?.length ?? fileStat.size;

    const headers = {
      "Content-Type": mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Content-Length": size,
    };
    let start = 0;
    let end = size - 1;
    let status = 200;
    if (request.headers.range && request.method === "GET") {
      const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
      if (match && (match[1] || match[2])) {
        start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
        end = match[1] && match[2] ? Math.min(Number(match[2]), end) : end;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) {
          response.writeHead(416, { "Content-Range": `bytes */${size}` });
          response.end();
          return;
        }
        status = 206;
        headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
        headers["Content-Length"] = end - start + 1;
      }
    }
    response.writeHead(status, headers);

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    if (generatedHome) {
      response.end(status === 206 ? generatedHome.subarray(start, end + 1) : generatedHome);
      return;
    }

    const stream = createReadStream(filePath, status === 206 ? { start, end } : {});
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Страница не найдена");
  }
}

const server = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Method not allowed");
    return;
  }

  handleStatic(request, response);
});

server.listen(port, host, () => {
  console.log(`Mozaika site: http://127.0.0.1:${port}`);
  console.log(`Network access: http://<your-computer-ip>:${port}`);
});
