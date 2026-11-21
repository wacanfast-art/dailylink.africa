import React from 'react';
import prisma from '@/lib/prisma';
import { getWebsiteSettings } from '@/lib/settings';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ContactClient from './ContactClient';

export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const [categories, settings] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: 'asc' },
    }),
    getWebsiteSettings(),
  ]);

  return (
    <div className="flex flex-col min-h-screen">
      <Header categories={categories} settings={settings} />
      <main className="flex-1 py-12 bg-white dark:bg-[#101010]">
        <ContactClient settings={settings} />
      </main>
      <Footer categories={categories} settings={settings} />
    </div>
  );
}

