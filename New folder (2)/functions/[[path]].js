// مسیر فایل: functions/[[path]].js

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

export async function onRequest(context) {
  const { request, env } = context;
  
  // دریافت متغیر محیطی
  const TARGET_BASE = (env.TARGET_DOMAIN || "").replace(/\/$/, "");

  if (!TARGET_BASE) {
    return new Response("Misconfigured: TARGET_DOMAIN is not set", { status: 500 });
  }

  try {
    const url = new URL(request.url);
    const targetUrl = TARGET_BASE + url.pathname + url.search;

    const headers = new Headers();
    // در کلودفلر، آی‌پی کاربر در هدر cf-connecting-ip قرار می‌گیرد
    let clientIp = request.headers.get("cf-connecting-ip") || null;

    for (const [key, value] of request.headers) {
      const k = key.toLowerCase();
      if (STRIP_HEADERS.has(k)) continue;
      // حذف هدرهای اختصاصی کلودفلر برای جلوگیری از تداخل
      if (k.startsWith("cf-") && k !== "cf-connecting-ip") continue; 
      
      headers.set(k, value);
    }

    if (clientIp) headers.set("x-forwarded-for", clientIp);

    const method = request.method;
    const hasBody = method !== "GET" && method !== "HEAD";

    const fetchOptions = {
      method,
      headers,
      redirect: "manual",
    };

    if (hasBody) {
      fetchOptions.body = request.body; // بدنه درخواست (مثل کانکشن‌های xhttp)
    }

    // ارسال درخواست به سرور سنایی شما
    const upstream = await fetch(targetUrl, fetchOptions);

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("transfer-encoding");

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    return new Response("Bad Gateway: Relay Failed", { status: 502 });
  }
}