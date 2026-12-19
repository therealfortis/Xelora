const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

function getBrowserName(userAgent: string) {
  if (/Edg\//.test(userAgent)) return "Microsoft Edge";
  if (/OPR\/|Opera/.test(userAgent)) return "Opera";
  if (/Firefox\/|FxiOS\//.test(userAgent)) return "Firefox";
  if (/CriOS\/|Chrome\/|Chromium\//.test(userAgent)) return "Chrome";
  if (/Safari\//.test(userAgent)) return "Safari";
  if (/MSIE |Trident\//.test(userAgent)) return "Internet Explorer";
  return "Unknown";
}

function formatDuration(seconds: unknown) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return "Unavailable";
  }
  const totalSeconds = Math.floor(seconds);
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const webhook = Deno.env.get("VISIT_DISCORD_WEBHOOK_URL");
  if (!webhook) {
    return jsonResponse({ error: "Visit tracking is not configured." }, 503);
  }

  let payload: {
    type?: unknown;
    timeOnSiteSeconds?: unknown;
    totalTimeOnSiteSeconds?: unknown;
    page?: unknown;
  };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON." }, 400);
  }
  if (payload?.type !== "visit") {
    return jsonResponse({ error: "Invalid visit event." }, 400);
  }

  let webhookUrl: URL;
  try {
    webhookUrl = new URL(webhook);
  } catch {
    return jsonResponse({ error: "Visit tracking is misconfigured." }, 503);
  }
  if (
    webhookUrl.protocol !== "https:" ||
    webhookUrl.hostname !== "discord.com" ||
    !/^\/api\/webhooks\/\d+\/[^/]+$/.test(webhookUrl.pathname)
  ) {
    return jsonResponse({ error: "Visit tracking is misconfigured." }, 503);
  }

  const page = typeof payload.page === "string" ? payload.page.slice(0, 500) : "/";
  const visitTime = new Date();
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
          timestamp: visitTime.toISOString(),
          fields: [
            { name: "Browser", value: getBrowserName(request.headers.get("user-agent") || ""), inline: true },
            { name: "This visit", value: formatDuration(payload.timeOnSiteSeconds), inline: true },
            { name: "Total time on website", value: formatDuration(payload.totalTimeOnSiteSeconds), inline: true },
            { name: "Page", value: page, inline: false },
            { name: "Visited at (UTC)", value: visitTime.toISOString(), inline: false }
          ]
        }]
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!discordResponse.ok) {
      console.error(`Discord webhook returned status ${discordResponse.status}.`);
      return jsonResponse({ error: "Discord did not accept the visit notification." }, 502);
    }
    return jsonResponse({ ok: true });
  } catch {
    console.error("Discord visit webhook delivery failed.");
    return jsonResponse({ error: "Could not reach Discord." }, 502);
  }
});
