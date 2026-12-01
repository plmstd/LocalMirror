/**
 * Server-only crawler request reporting. This never reads cookies, IPs or bodies.
 * Path catalogs must remove private routes/identifiers before a report is queued.
 * Failures are bounded and cannot delay or reject the website response.
 *
 * @param {Request} request Incoming website request.
 * @param {{waitUntil: (promise: Promise<unknown>) => void} | undefined} event Runtime lifetime.
 * @param {{key?: string, hosts: string[], publicPath: (path: string) => string | null, production: boolean, fetcher?: typeof fetch}} options Server configuration.
 */
export function reportCrawler(
  request,
  event,
  { key, hosts, publicPath, production, fetcher = fetch },
) {
  if (
    !production ||
    !key ||
    typeof event?.waitUntil !== "function" ||
    request.method !== "GET"
  )
    return;
  const ua = request.headers.get("user-agent") || "";
  if (
    !/(bot|crawler|spider|slurp|facebookexternalhit|WhatsApp|Google-InspectionTool|ChatGPT-User|Claude-User|Perplexity-User)/i.test(
      ua,
    )
  )
    return;
  if (
    [
      "rsc",
      "next-router-prefetch",
      "next-router-state-tree",
      "x-nextjs-data",
    ].some((h) => request.headers.has(h))
  )
    return;
  if (
    /prefetch/i.test(
      request.headers.get("purpose") ||
        request.headers.get("sec-purpose") ||
        "",
    )
  )
    return;
  const destination = request.headers.get("sec-fetch-dest");
  if (destination && destination !== "document") return;
  let url, path;
  try {
    url = new URL(request.url);
    if (url.protocol !== "https:" || !hosts.includes(url.hostname)) return;
    path = url.pathname;
    for (let i = 0; i < 3 && path.includes("%"); i++)
      path = decodeURIComponent(path);
    path = path.replace(/\/+$/, "") || "/";
    if (
      /(?:^|\/)(?:preview|auth|api|internal|distribute|app|account|settings|login|signup|checkout)(?:\/|$)/i.test(
        path,
      )
    )
      return;
    path = publicPath(path);
    if (
      !path ||
      !path.startsWith("/") ||
      /[?#]/.test(path) ||
      path.length > 500
    )
      return;
  } catch {
    return;
  }
  const body = JSON.stringify({
    url: url.origin + path,
    user_agent: ua.slice(0, 1024),
  });
  const deliver = async () => {
    try {
      const response = await fetcher(
        "https://analytics.palmstudio.io/api/v1/bots",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${key}`,
            "content-type": "application/json",
          },
          body,
          signal: AbortSignal.timeout(3000),
          redirect: "error",
        },
      );
      if (response.status !== 202)
        console.warn(
          JSON.stringify({
            event: "crawler_report_failed",
            status: response.status,
          }),
        );
      // Do not retain response bodies, raw URLs, keys or user-agent strings in logs.
      await response.body?.cancel();
    } catch {
      console.warn(
        JSON.stringify({
          event: "crawler_report_failed",
          reason: "unavailable",
        }),
      );
    }
  };
  event.waitUntil(deliver());
}
