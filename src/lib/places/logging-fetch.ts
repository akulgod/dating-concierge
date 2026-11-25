// Beta debugging: wraps fetch so every Google Places call is printed with its full request and response.
// This is a deliberate exception to the never-log-Google-bodies rule; remove with the feature.
// The API key is never printed: the key header is dropped and any `key=` query value is masked.

const MAX_BODY_CHARS = 100_000;

export type PlacesCallRecord = {
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody: string | null;
  status: number | null;
  contentType: string | null;
  responseBody: string | null;
  error: string | null;
  ms: number;
};

const SECRET_HEADERS = new Set(["x-goog-api-key", "authorization", "cookie"]);

export function redactUrl(url: string): string {
  return url.replace(/([?&]key=)[^&]*/gi, "$1REDACTED");
}

function plainHeaders(h: HeadersInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  new Headers(h).forEach((v, k) => {
    out[k] = SECRET_HEADERS.has(k.toLowerCase()) ? "REDACTED" : v;
  });
  return out;
}

function clip(s: string): string {
  return s.length > MAX_BODY_CHARS ? `${s.slice(0, MAX_BODY_CHARS)}…[truncated ${s.length - MAX_BODY_CHARS} chars]` : s;
}

// A response with no content type is treated as binary, so an unknown body is never read in full.
const isTextual = (contentType: string | null) => contentType !== null && /json|text|xml/i.test(contentType);

export function loggingFetch(inner: typeof fetch, log: (r: PlacesCallRecord) => void): typeof fetch {
  const emit = (r: PlacesCallRecord) => {
    try {
      log(r);
    } catch {
      // Logging must never change what the caller sees.
    }
  };
  return async (input, init) => {
    const started = Date.now();
    const url = redactUrl(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const record: PlacesCallRecord = {
      method: init?.method ?? "GET",
      url,
      requestHeaders: plainHeaders(init?.headers),
      requestBody: typeof init?.body === "string" ? clip(init.body) : init?.body ? "[non-text body]" : null,
      status: null,
      contentType: null,
      responseBody: null,
      error: null,
      ms: 0,
    };
    let res: Response;
    try {
      res = await inner(input, init);
    } catch (err) {
      record.error = err instanceof Error ? err.name : "error";
      record.ms = Date.now() - started;
      emit(record);
      throw err;
    }
    record.status = res.status;
    record.contentType = res.headers.get("content-type");
    if (isTextual(record.contentType)) {
      // The caller gets the response straight away, so its timeout and error handling are unchanged.
      // The body is read from a clone in the background and logged when it arrives.
      void res
        .clone()
        .text()
        .then(clip, () => "[unreadable body]")
        .then((body) => {
          record.responseBody = body;
          record.ms = Date.now() - started;
          emit(record);
        });
    } else {
      record.responseBody = "[binary body omitted]";
      record.ms = Date.now() - started;
      emit(record);
    }
    return res;
  };
}

export const printPlacesCall = (r: PlacesCallRecord): void => {
  console.log(`[places-call] ${JSON.stringify(r)}`);
};
