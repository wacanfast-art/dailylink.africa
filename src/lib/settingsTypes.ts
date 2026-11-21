export interface WebsiteSettingsData {
  id: string;
  siteNameSo: string;
  siteNameEn: string;
  taglineSo: string;
  taglineEn: string;
  logoUrl?: string | null;
  breakingNewsEnabled: boolean;
  breakingCustomTextSo?: string | null;
  breakingCustomTextEn?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  twitterUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  telegramUrl?: string | null;
  instagramUrl?: string | null;
  defaultLanguage: string;
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettingsData = {
  id: 'default',
  siteNameSo: 'Dailylink Africa',
  siteNameEn: 'Dailylink Africa',
  taglineSo: 'News | Insights | Africa | Beyond',
  taglineEn: 'News | Insights | Africa | Beyond',
  logoUrl: null,
  breakingNewsEnabled: true,
  breakingCustomTextSo: null,
  breakingCustomTextEn: null,
  contactEmail: 'newsroom@dailylink.africa',
  contactPhone: '+252 906 592 946',
  twitterUrl: 'https://twitter.com/dailylinkafrica',
  facebookUrl: 'https://facebook.com/dailylinkafrica',
  youtubeUrl: 'https://youtube.com/@dailylinkafrica',
  telegramUrl: 'https://t.me/dailylinkafrica',
  instagramUrl: 'https://instagram.com/dailylinkafrica',
  defaultLanguage: 'so',
};

export function normalizeExternalUrl(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
