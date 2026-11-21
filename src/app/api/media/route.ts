import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAdminSession } from '@/lib/auth';
import {
  deleteFromSupabaseStorage,
  isSupabaseStorageConfigured,
  uploadToSupabaseStorage,
} from '@/lib/supabaseStorage';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const folder = searchParams.get('folder');
    const q = searchParams.get('q');

    const where: any = {};
    if (folder) where.folder = folder;
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { altTextSo: { contains: q } },
        { altTextEn: { contains: q } },
      ];
    }

    const media = await prisma.media.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ media });
  } catch (error) {
    console.error('Media GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch media' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const contentType = req.headers.get('content-type') || '';

    // Handle JSON URL registration
    if (contentType.includes('application/json')) {
      const { name, url, fileType = 'image/jpeg', altTextSo, altTextEn, folder = 'general' } = await req.json();
      if (!url) {
        return NextResponse.json({ error: 'URL is required' }, { status: 400 });
      }

      const media = await prisma.media.create({
        data: {
          name: name || 'Remote Image',
          url,
          fileType,
          altTextSo: altTextSo || null,
          altTextEn: altTextEn || null,
          folder,
          sizeBytes: 150000,
        },
      });
      return NextResponse.json({ success: true, media });
    }

    // Handle Multipart form-data file upload
    const formData = await req.formData();
    const file = formData.get('file') as File;
    const folder = (formData.get('folder') as string) || 'uploads';
    const altTextSo = formData.get('altTextSo') as string;
    const altTextEn = formData.get('altTextEn') as string;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const mime = file.type || 'image/jpeg';

    let publicUrl = '';
    if (isSupabaseStorageConfigured()) {
      try {
        publicUrl = await uploadToSupabaseStorage(buffer, {
          folder,
          fileName: file.name || `upload-${Date.now()}`,
          contentType: mime,
        });
      } catch (storageErr: any) {
        console.error('Supabase Storage upload error:', storageErr);
        return NextResponse.json(
          { error: storageErr?.message || 'Failed to upload media to Supabase Storage' },
          { status: 502 }
        );
      }
    } else {
      // Never write to ephemeral local disk (public/uploads) which gets wiped on server restarts.
      if (!mime.startsWith('image/') || buffer.length > 4 * 1024 * 1024) {
        return NextResponse.json(
          {
            error:
              'Supabase Storage is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
          },
          { status: 500 }
        );
      }
      const base64 = buffer.toString('base64');
      publicUrl = `data:${mime};base64,${base64}`;
    }

    const media = await prisma.media.create({
      data: {
        name: file.name,
        url: publicUrl,
        fileType: mime,
        sizeBytes: file.size,
        altTextSo: altTextSo || null,
        altTextEn: altTextEn || null,
        folder,
      },
    });

    return NextResponse.json({ success: true, media });
  } catch (error) {
    console.error('Media upload error:', error);
    return NextResponse.json({ error: 'Failed to upload media' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await req.json();
    const existing = await prisma.media.findUnique({ where: { id } });
    if (existing?.url) {
      await deleteFromSupabaseStorage(existing.url);
    }
    await prisma.media.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Media delete error:', error);
    return NextResponse.json({ error: 'Failed to delete media' }, { status: 500 });
  }
}

