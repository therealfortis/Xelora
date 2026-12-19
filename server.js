const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 8192;
const MAX_REPORT_LENGTH = 2000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const submissions = new Map();
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/config.js", ["config.js", "text/javascript; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/xelora1.png", ["xelora1.png", "image/png"]],
  ["/google-classroom-icon.png", ["google-classroom-icon.png", "image/png"]]
]);

function getWebhookUrl() {
  const value = process.env.DISCORD_WEBHOOK_URL;
  if (!value) return null;

  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "discord.com" ||
      !/^\/api\/webhooks\/\d+\/[^/]+$/.test(url.pathname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(data));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request must contain valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function isRateLimited(ipAddress) {
  const now = Date.now();
  const recent = (submissions.get(ipAddress) || []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS
  );

  if (recent.length >= RATE_LIMIT) {
    submissions.set(ipAddress, recent);
    return true;
  }

  recent.push(now);
  submissions.set(ipAddress, recent);

  if (submissions.size > 1000) {
    for (const [ip, timestamps] of submissions) {
      if (timestamps.every((timestamp) => now - timestamp >= RATE_WINDOW_MS)) {
        submissions.delete(ip);
      }
    }
  }

  return false;
}

function getBrowserName(userAgent) {
  if (/Edg\//.test(userAgent)) return "Microsoft Edge";
  if (/OPR\/|Opera/.test(userAgent)) return "Opera";
  if (/Firefox\/|FxiOS\//.test(userAgent)) return "Firefox";
  if (/CriOS\/|Chrome\/|Chromium\//.test(userAgent)) return "Chrome";
  if (/Safari\//.test(userAgent)) return "Safari";
  if (/MSIE |Trident\//.test(userAgent)) return "Internet Explorer";
  return "Unknown";
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "Unavailable";
  const totalSeconds = Math.floor(seconds);
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}

async function handleReport(request, response) {
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    sendJson(response, 503, { error: "Bug reports are not configured on the server yet." });
    return;
  }

  if (!request.headers["content-type"]?.startsWith("application/json")) {
    sendJson(response, 415, { error: "Send the report as JSON." });
    return;
  }

  let payload;
  try {
    payload = await readJsonBody(request);
  } catch (error) {
    sendJson(response, error.statusCode || 400, { error: error.message });
    return;
  }

  if (
    !payload ||
    typeof payload.details !== "string" ||
    !payload.details.trim() ||
    payload.details.trim().length > MAX_REPORT_LENGTH
  ) {
    sendJson(response, 400, {
      error: `Enter a report between 1 and ${MAX_REPORT_LENGTH} characters.`
    });
    return;
  }

  const ipAddress = request.socket.remoteAddress || "Unavailable";
  if (isRateLimited(ipAddress)) {
    sendJson(response, 429, { error: "Too many reports. Please try again in a few minutes." });
    return;
  }

  let discordResponse;
  const submittedAt = new Date();
  const browser = getBrowserName(request.headers["user-agent"] || "");
  const timeOnSite = Number.isFinite(payload.timeOnSiteSeconds)
    ? formatDuration(payload.timeOnSiteSeconds)
    : "Unavailable";
  const requestedSiteVersion = typeof payload.siteVersion === "string"
    ? payload.siteVersion.trim()
    : "";
  const siteVersion = requestedSiteVersion && requestedSiteVersion.toLowerCase() !== "unknown"
    ? requestedSiteVersion.slice(0, 80)
    : "1.0.3";

  try {
    discordResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [{
          title: "Xelora bug report",
          description: payload.details.trim(),
          color: 0x9b59f6,
          timestamp: submittedAt.toISOString(),
          fields: [
            { name: "IP address", value: ipAddress.slice(0, 100), inline: true },
            { name: "Browser", value: browser, inline: true },
            { name: "Time on page", value: timeOnSite, inline: true },
            { name: "Site version", value: siteVersion, inline: true },
            { name: "Submitted at (UTC)", value: submittedAt.toISOString() }
          ]
        }]
      }),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    console.error("Discord webhook delivery failed.");
    sendJson(response, 502, { error: "Discord could not be reached. Please try again later." });
    return;
  }

  if (!discordResponse.ok) {
    console.error(`Discord webhook returned status ${discordResponse.status}.`);
    sendJson(response, 502, { error: "Discord did not accept the report. Please try again later." });
    return;
  }

  sendJson(response, 200, { ok: true });
}

async function handleVisit(request, response) {
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    sendJson(response, 503, { error: "Visit tracking is not configured on the server yet." });
    return;
  }

  let payload;
  try {
    payload = await readJsonBody(request);
  } catch (error) {
    sendJson(response, error.statusCode || 400, { error: error.message });
    return;
  }

  const browser = getBrowserName(request.headers["user-agent"] || "");
  const timeOnSite = Number.isFinite(payload?.timeOnSiteSeconds)
    ? formatDuration(payload.timeOnSiteSeconds)
    : "Unavailable";
  const totalTimeOnSite = Number.isFinite(payload?.totalTimeOnSiteSeconds)
    ? formatDuration(payload.totalTimeOnSiteSeconds)
    : timeOnSite;
  const page = typeof payload?.page === "string"
    ? payload.page.slice(0, 500)
    : "/";
  const visitedAt = new Date();

  try {
    const discordResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [{
          title: "Xelora website visit",
          description: "A visitor left the website.",
          color: 0x58b8ff,
          timestamp: visitedAt.toISOString(),
          fields: [
            { name: "Browser", value: browser, inline: true },
            { name: "This visit", value: timeOnSite, inline: true },
            { name: "Total time on website", value: totalTimeOnSite, inline: true },
            { name: "Page", value: page, inline: false },
            { name: "Visited at (UTC)", value: visitedAt.toISOString(), inline: false }
          ]
        }]
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!discordResponse.ok) {
      sendJson(response, 502, { error: "Discord did not accept the visit notification." });
      return;
    }

    sendJson(response, 200, { ok: true });
  } catch {
    console.error("Discord visit webhook delivery failed.");
    sendJson(response, 502, { error: "Could not deliver the visit notification." });
  }
}

const server = http.createServer(async (request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch {
    sendJson(response, 400, { error: "Invalid request URL." });
    return;
  }

  if (pathname === "/api/report") {
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "POST" });
      response.end();
      return;
    }
    await handleReport(request, response);
    return;
  }

  if (pathname === "/api/visit") {
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "POST" });
      response.end();
      return;
    }
    await handleVisit(request, response);
    return;
  }

  const gameRoute = /^\/(?:xelora\/)?games(?:\/[a-z0-9-]+)?\/?$/i.test(pathname);
  const routeAssetPath = pathname.startsWith("/xelora/")
    ? pathname.slice("/xelora".length)
    : pathname;
  const gameAssetPath = routeAssetPath.startsWith("/games/")
    ? routeAssetPath.slice("/games".length)
    : routeAssetPath;
  const nestedConfigAsset = /^(?:\/xelora)?\/games\/[a-z0-9-]+\/config\.js$/i.test(pathname)
    ? publicFiles.get("/config.js")
    : undefined;
  const publicFile =
    publicFiles.get(pathname) ||
    publicFiles.get(routeAssetPath) ||
    publicFiles.get(gameAssetPath) ||
    nestedConfigAsset ||
    (gameRoute ? publicFiles.get("/index.html") : undefined);
  if (!publicFile || (request.method !== "GET" && request.method !== "HEAD")) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const [fileName, contentType] = publicFile;
  const filePath = path.join(ROOT, fileName);
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      console.error(`Could not read public file: ${fileName}`);
      response.writeHead(500);
      response.end("Server error");
      return;
    }

    response.writeHead(200, {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : contents);
  });
});

server.listen(PORT, () => {
  console.log(`Xelora is available at http://localhost:${PORT}`);
  if (!getWebhookUrl()) {
    console.warn("Set DISCORD_WEBHOOK_URL to enable bug report delivery.");
  }
});
