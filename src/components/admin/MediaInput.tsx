'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, Link as LinkIcon, Check, Loader2, X, Film, Image as ImageIcon } from 'lucide-react';

interface MediaInputProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  onBatchUploaded?: (urls: string[]) => void;
  type?: 'image' | 'video' | 'any';
  placeholder?: string;
  required?: boolean;
  multiple?: boolean;
}

// Client-side image compression helper to ensure fast, reliable uploads to Supabase Storage
function compressImageFile(file: File): Promise<{ uploadFile: File; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
      const reader = new FileReader();
      reader.onload = (e) => resolve({ uploadFile: file, dataUrl: e.target?.result as string });
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDimension = 1400;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ uploadFile: file, dataUrl: e.target?.result as string });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputType, 0.85);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ uploadFile: file, dataUrl });
              return;
            }
            const ext = outputType === 'image/png' ? 'png' : 'jpg';
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            const compressed = new File([blob], `${baseName}.${ext}`, { type: outputType });
            resolve({ uploadFile: compressed, dataUrl });
          },
          outputType,
          0.85
        );
      };
      img.onerror = () => resolve({ uploadFile: file, dataUrl: e.target?.result as string });
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function MediaInput({
  label,
  value,
  onChange,
  onBatchUploaded,
  type = 'image',
  placeholder,
  required = false,
  multiple,
}: MediaInputProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const allowMultiple = multiple ?? type !== 'video';

  const accept =
    type === 'video'
      ? 'video/mp4,video/webm,video/ogg,video/quicktime'
      : type === 'image'
      ? 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
      : 'image/*,video/*';

  const defaultPlaceholder =
    type === 'video'
      ? 'https://www.youtube.com/watch?v=... or https://...'
      : 'https://images.unsplash.com/... or https://...';

  const uploadOneFile = async (file: File): Promise<string | null> => {
    let fileToUpload = file;

    if (file.type.startsWith('image/')) {
      try {
        const { uploadFile } = await compressImageFile(file);
        fileToUpload = uploadFile;
      } catch (err) {
        console.warn('Image compression note:', err);
      }
    }

    const formData = new FormData();
    formData.append('file', fileToUpload);
    formData.append('folder', type === 'video' ? 'videos' : 'images');

    const token = typeof window !== 'undefined' ? localStorage.getItem('dailylink_token') : null;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/media', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Upload failed');
    }

    return data?.media?.url || null;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    const files = allowMultiple ? selected : selected.slice(0, 1);
    setUploading(true);
    setError(null);

    const urls: string[] = [];
    const failed: string[] = [];

    for (let i = 0; i < files.length; i++) {
      setProgress(
        files.length > 1
          ? `Uploading ${i + 1} of ${files.length}...`
          : 'Processing image from device...'
      );
      try {
        const url = await uploadOneFile(files[i]);
        if (url) urls.push(url);
        else failed.push(files[i].name);
      } catch (err: any) {
        failed.push(files[i].name);
        if (files.length === 1) {
          setError(err?.message || 'Failed to upload file. Please check Supabase configuration.');
        }
      }
    }

    setUploading(false);
    setProgress('');

    if (urls.length > 0) {
      onChange(urls[0]);
      setUploadedUrls(urls);
      onBatchUploaded?.(urls);
    }

    if (failed.length > 0 && files.length > 1) {
      setError(`${failed.length} of ${files.length} images failed to upload.`);
    }
  };

  const isVideoFile = /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(value || '');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
          {label} {required && <span className="text-red-500">*</span>}
        </label>

        {/* Mode Toggle: Device Upload vs Link */}
        <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 rounded-lg p-0.5 border border-zinc-200 dark:border-zinc-700">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
              mode === 'upload'
                ? 'bg-[#0084FF] text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload Device</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
              mode === 'url'
                ? 'bg-[#0084FF] text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>URL / Link</span>
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="space-y-2">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 hover:border-[#0084FF] dark:hover:border-[#0084FF] rounded-xl p-4 text-center cursor-pointer transition-colors bg-zinc-50 dark:bg-zinc-800/50 flex flex-col items-center justify-center gap-2 group"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={accept}
              multiple={allowMultiple}
              onChange={handleFileChange}
              className="hidden"
            />
            {uploading ? (
              <div className="flex items-center gap-2 text-xs font-bold text-[#0084FF]">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{progress || 'Processing image from device...'}</span>
              </div>
            ) : (
              <>
                <div className="w-10 h-10 rounded-full bg-[#0084FF]/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  {type === 'video' ? (
                    <Film className="w-5 h-5 text-[#0084FF]" />
                  ) : (
                    <UploadCloud className="w-5 h-5 text-[#0084FF]" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    {allowMultiple
                      ? 'Click to choose one or many images'
                      : 'Click to browse from your computer / phone'}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    {type === 'video'
                      ? 'MP4, WebM, MOV video files'
                      : 'JPG, PNG, WebP — select several photos at once'}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div>
          <input
            type="url"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder || defaultPlaceholder}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-[#0084FF]"
          />
        </div>
      )}

      {uploadedUrls.length > 1 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-zinc-500">
            {uploadedUrls.length} images uploaded
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {uploadedUrls.map((url) => (
              <img
                key={url}
                src={url}
                alt=""
                className="w-12 h-12 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
              />
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="text-[11px] text-red-500 font-semibold">{error}</p>
      )}

      {/* Current Value / Preview Bar */}
      {value && (
        <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {type === 'video' || isVideoFile ? (
              <div className="w-10 h-10 rounded-lg bg-black flex items-center justify-center shrink-0 overflow-hidden">
                <Film className="w-5 h-5 text-[#0084FF]" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-lg bg-zinc-200 dark:bg-zinc-700 shrink-0 overflow-hidden border border-zinc-300 dark:border-zinc-600">
                <img
                  src={value}
                  alt="Thumbnail preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo.png';
                  }}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-[#38BDF8] flex items-center gap-1">
                <Check className="w-3 h-3" /> Selected Source:
              </span>
              <p className="text-xs font-mono text-zinc-700 dark:text-zinc-300 truncate">
                {value.startsWith('data:') ? 'Image uploaded from device (ready)' : value}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onChange('')}
            className="p-1 rounded-md text-zinc-400 hover:text-red-500 transition-colors"
            title="Remove selection"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
