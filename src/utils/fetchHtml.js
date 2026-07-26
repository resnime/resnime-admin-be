const DEFAULT_TIMEOUT_MS = 12000;

export class FetchHtmlError extends Error {
  constructor(code, message, status = 500) {
    super(message);
    this.name = "FetchHtmlError";
    this.code = code;
    this.status = status;
  }
}

export async function fetchHtml(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (response.status === 404) {
      throw new FetchHtmlError(
        "MAL_NOT_FOUND",
        "MyAnimeList page was not found.",
        404,
      );
    }
    if (response.status === 403 || response.status === 429) {
      throw new FetchHtmlError(
        "MAL_REQUEST_BLOCKED",
        "MyAnimeList blocked or rate-limited the request.",
        502,
      );
    }
    if (!response.ok) {
      throw new FetchHtmlError(
        "MAL_REQUEST_FAILED",
        `MyAnimeList returned HTTP ${response.status}.`,
        502,
      );
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      throw new FetchHtmlError(
        "MAL_NON_HTML_RESPONSE",
        "MyAnimeList did not return an HTML page.",
        502,
      );
    }

    return await response.text();
  } catch (error) {
    if (error.name === "AbortError") {
      throw new FetchHtmlError(
        "MAL_REQUEST_TIMEOUT",
        "MyAnimeList request timed out.",
        504,
      );
    }
    if (error instanceof FetchHtmlError) throw error;
    throw new FetchHtmlError(
      "MAL_NETWORK_ERROR",
      "Could not reach MyAnimeList.",
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
}
