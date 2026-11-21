const verifiedBuckets = new Set<string>();

interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

function getSupabaseConfig(): SupabaseConfig | null {
  const rawUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || 'media').trim() || 'media';
  const url = rawUrl.trim().replace(/\/+$/, '');

  if (!url || !serviceRoleKey) {
    return null;
  }

  return { url, serviceRoleKey, bucket };
}

export function isSupabaseStorageConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function authHeaders(serviceRoleKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${serviceRoleKey}`,
    apikey: serviceRoleKey,
  };
}

async function ensurePublicBucket(config: SupabaseConfig): Promise<void> {
  if (verifiedBuckets.has(config.bucket)) {
    return;
  }

  const checkRes = await fetch(
    `${config.url}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`,
    {
      method: 'GET',
      headers: authHeaders(config.serviceRoleKey),
    }
  );

  if (checkRes.ok) {
    verifiedBuckets.add(config.bucket);
    return;
  }

  const createRes = await fetch(`${config.url}/storage/v1/bucket`, {
    method: 'POST',
    headers: {
      ...authHeaders(config.serviceRoleKey),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: config.bucket,
      name: config.bucket,
      public: true,
    }),
  });

  if (!createRes.ok && createRes.status !== 409) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Failed to ensure Supabase bucket "${config.bucket}": ${createRes.status} ${errText}`);
  }

  verifiedBuckets.add(config.bucket);
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9.\-_]/g, '');
  return cleaned || fallback;
}

export async function uploadToSupabaseStorage(
  buffer: Buffer,
  options: {
    folder?: string;
    fileName: string;
    contentType: string;
  }
): Promise<string> {
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }

  await ensurePublicBucket(config);

  const safeFolder = sanitizeSegment(options.folder || 'general', 'general');
  const safeFileName = sanitizeSegment(options.fileName, 'upload.bin');
  const uniqueSuffix = Math.random().toString(36).slice(2, 8);
  const objectPath = `${safeFolder}/${Date.now()}-${uniqueSuffix}-${safeFileName}`;

  const uploadUrl = `${config.url}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath}`;

  const doUpload = () =>
    fetch(uploadUrl, {
      method: 'POST',
      headers: {
        ...authHeaders(config.serviceRoleKey),
        'Content-Type': options.contentType || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: new Uint8Array(buffer),
    });

  let uploadRes = await doUpload();

  // If the bucket was deleted externally after caching, re-create once and retry.
  if (uploadRes.status === 404 || uploadRes.status === 400) {
    const errText = await uploadRes.clone().text().catch(() => '');
    if (errText.toLowerCase().includes('bucket')) {
      verifiedBuckets.delete(config.bucket);
      await ensurePublicBucket(config);
      uploadRes = await doUpload();
    }
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (${uploadRes.status}): ${errText}`);
  }

  return `${config.url}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/${objectPath}`;
}

export async function deleteFromSupabaseStorage(publicUrl: string): Promise<void> {
  const config = getSupabaseConfig();
  if (!config || !publicUrl) return;

  const publicPrefix = `${config.url}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/`;
  if (!publicUrl.startsWith(publicPrefix)) return;

  const objectPath = publicUrl.slice(publicPrefix.length);
  if (!objectPath) return;

  try {
    await fetch(
      `${config.url}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath}`,
      {
        method: 'DELETE',
        headers: authHeaders(config.serviceRoleKey),
      }
    );
  } catch (err) {
    console.warn('Supabase Storage delete note:', err);
  }
}
