export function cleanText(value = "") {
  return String(value)
    .replace(/\s+/g, " ")
    .replace(/\s+([,.:;])/g, "$1")
    .trim();
}

export function textFrom(element) {
  return cleanText(element?.textContent || "");
}

export function firstText(document, selectors) {
  for (const selector of selectors) {
    const value = textFrom(document.querySelector(selector));
    if (value) return value;
  }
  return "";
}

export function attrFrom(element, names) {
  for (const name of names) {
    const value = element?.getAttribute?.(name);
    if (value) return value;
  }
  return "";
}

export function imageSrc(element) {
  if (!element) return "";
  return attrFrom(element, [
    "data-src",
    "data-lazyload",
    "data-original",
    "src",
    "content",
  ]);
}

export function absoluteUrl(value, baseUrl) {
  if (!value) return "";
  try {
    return new URL(value, baseUrl).toString();
  } catch {
    return "";
  }
}

export function numberFrom(value) {
  const match = cleanText(value).match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

export function episodeTotalFrom(value) {
  const text = cleanText(value);
  if (!text || /^unknown$/i.test(text)) return null;
  const match = text.match(/^\d+$/);
  return match ? Number(match[0]) : null;
}

export function uniqueStrings(values) {
  return [...new Set(values.map(cleanText).filter(Boolean))];
}

export function stripMalNoise(value) {
  return cleanText(
    value
      .replace(/\[Written by MAL Rewrite\]/gi, "")
      .replace(/\(Source:.*?\)/gi, "")
      .replace(/EditSynopsis/gi, ""),
  );
}
