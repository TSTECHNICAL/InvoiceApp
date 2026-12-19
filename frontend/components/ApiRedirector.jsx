"use client";

if (typeof window !== "undefined") {
  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  const LIVE_API = (process.env.NEXT_PUBLIC_API_BASE || "").replace(/\/+$/, "");

  if (!isLocal && LIVE_API && !window.__apiRedirectPatched) {
    window.__apiRedirectPatched = true;
    const LOCAL_ORIGIN = "http://localhost:4000";

    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (typeof input === "string" && input.startsWith(LOCAL_ORIGIN)) {
        input = input.replace(LOCAL_ORIGIN, LIVE_API);
      } else if (typeof input === "string" && input.startsWith("/api/")) {
        input = LIVE_API + input;
      } else if (input instanceof URL && input.origin === LOCAL_ORIGIN) {
        input = LIVE_API + input.pathname + input.search;
      } else if (input instanceof Request && input.url.startsWith(LOCAL_ORIGIN)) {
        input = new Request(input.url.replace(LOCAL_ORIGIN, LIVE_API), input);
      }
      return originalFetch(input, init);
    };

    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      if (typeof url === "string" && url.startsWith(LOCAL_ORIGIN)) {
        url = url.replace(LOCAL_ORIGIN, LIVE_API);
      } else if (typeof url === "string" && url.startsWith("/api/")) {
        url = LIVE_API + url;
      }
      return originalOpen.call(this, method, url, ...rest);
    };
  }
}

export default function ApiRedirector() {
  return null;
}
