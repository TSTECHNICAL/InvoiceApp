"use client";

if (typeof window !== "undefined") {
  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  if (!isLocal && !window.__apiRedirectPatched) {
    window.__apiRedirectPatched = true;
    const LOCAL_ORIGIN = "http://localhost:4000";

    // 1. Patch global fetch()
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (typeof input === "string" && input.startsWith(LOCAL_ORIGIN)) {
        input = input.replace(LOCAL_ORIGIN, "");
      } else if (input instanceof URL && input.origin === LOCAL_ORIGIN) {
        input = input.pathname + input.search;
      } else if (input instanceof Request && input.url.startsWith(LOCAL_ORIGIN)) {
        input = new Request(input.url.replace(LOCAL_ORIGIN, ""), input);
      }
      return originalFetch(input, init);
    };

    // 2. Patch XMLHttpRequest (in case Axios is used anywhere)
    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      if (typeof url === "string" && url.startsWith(LOCAL_ORIGIN)) {
        url = url.replace(LOCAL_ORIGIN, "");
      }
      return originalOpen.call(this, method, url, ...rest);
    };
  }
}

export default function ApiRedirector() {
  return null;
}
