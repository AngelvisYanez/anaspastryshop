const DEFAULT_SITE_URL = "https://anaspastryshop.com";
const VERCEL_SITE_ALIAS = "anaspastryshop.vercel.app";

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!URL.canParse(configured)) return DEFAULT_SITE_URL;

  const url = new URL(configured);
  const isWebUrl = url.protocol === "https:" || url.protocol === "http:";
  const isVercelHost = /(^|\.)vercel\.app\.?$/.test(url.hostname);
  return isWebUrl && !isVercelHost ? url.origin : DEFAULT_SITE_URL;
}

export function normalizeSiteImageUrl(value: string): string {
  if (!/^(?:https?:)?\/\//i.test(value) || !URL.canParse(value, DEFAULT_SITE_URL)) return value;

  const url = new URL(value, DEFAULT_SITE_URL);
  if (url.hostname.replace(/\.$/, "") !== VERCEL_SITE_ALIAS) return value;
  return `${getSiteUrl()}${url.pathname}${url.search}${url.hash}`;
}
