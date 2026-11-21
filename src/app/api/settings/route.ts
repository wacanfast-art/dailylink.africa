import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    let settings = await prisma.websiteSettings.findUnique({
      where: { id: 'default' },
    });

    if (!settings) {
      settings = await prisma.websiteSettings.create({
        data: { id: 'default' },
      });
    }

    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Settings GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

function cleanOptionalUrl(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function cleanOptionalText(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const trimmed = String(val).trim();
  return trimmed || null;
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();

    const data: Record<string, any> = {};
    if (body.siteNameSo !== undefined) data.siteNameSo = String(body.siteNameSo).trim() || 'Dailylink Africa';
    if (body.siteNameEn !== undefined) data.siteNameEn = String(body.siteNameEn).trim() || 'Dailylink Africa';
    if (body.taglineSo !== undefined) data.taglineSo = String(body.taglineSo).trim();
    if (body.taglineEn !== undefined) data.taglineEn = String(body.taglineEn).trim();
    if (body.logoUrl !== undefined) data.logoUrl = cleanOptionalText(body.logoUrl);
    if (body.breakingNewsEnabled !== undefined) data.breakingNewsEnabled = Boolean(body.breakingNewsEnabled);
    if (body.breakingCustomTextSo !== undefined) data.breakingCustomTextSo = cleanOptionalText(body.breakingCustomTextSo);
    if (body.breakingCustomTextEn !== undefined) data.breakingCustomTextEn = cleanOptionalText(body.breakingCustomTextEn);
    if (body.contactEmail !== undefined) data.contactEmail = String(body.contactEmail).trim() || 'contact@dailylink.africa';
    if (body.contactPhone !== undefined) data.contactPhone = cleanOptionalText(body.contactPhone);
    if (body.twitterUrl !== undefined) data.twitterUrl = cleanOptionalUrl(body.twitterUrl);
    if (body.facebookUrl !== undefined) data.facebookUrl = cleanOptionalUrl(body.facebookUrl);
    if (body.youtubeUrl !== undefined) data.youtubeUrl = cleanOptionalUrl(body.youtubeUrl);
    if (body.telegramUrl !== undefined) data.telegramUrl = cleanOptionalUrl(body.telegramUrl);
    if (body.instagramUrl !== undefined) data.instagramUrl = cleanOptionalUrl(body.instagramUrl);
    if (body.defaultLanguage !== undefined) {
      data.defaultLanguage = body.defaultLanguage === 'en' ? 'en' : 'so';
    }

    const settings = await prisma.websiteSettings.upsert({
      where: { id: 'default' },
      update: data,
      create: { id: 'default', ...data },
    });

    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('Settings update error:', error);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}

