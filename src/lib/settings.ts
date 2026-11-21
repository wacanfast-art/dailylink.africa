import prisma from './prisma';
import { DEFAULT_WEBSITE_SETTINGS, WebsiteSettingsData } from './settingsTypes';

export type { WebsiteSettingsData };

export async function getWebsiteSettings(): Promise<WebsiteSettingsData> {
  try {
    const settings = await prisma.websiteSettings.findUnique({
      where: { id: 'default' },
    });
    if (!settings) return DEFAULT_WEBSITE_SETTINGS;
    return settings;
  } catch (error) {
    console.error('Failed to load website settings:', error);
    return DEFAULT_WEBSITE_SETTINGS;
  }
}
