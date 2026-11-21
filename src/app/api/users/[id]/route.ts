import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAdminSession, hashPassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'EDITOR'] as const;

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!['SUPER_ADMIN', 'ADMIN'].includes(session.role)) {
    return NextResponse.json(
      { error: 'Only administrators can update users.' },
      { status: 403 }
    );
  }

  try {
    const { id } = params;
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (existing.role === 'SUPER_ADMIN' && session.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Only a SUPER_ADMIN can edit a SUPER_ADMIN account.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updateData: Record<string, any> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json({ error: 'Name cannot be empty.' }, { status: 400 });
      }
      updateData.name = name;
    }

    if (body.email !== undefined) {
      const email = String(body.email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
      }
      const duplicate = await prisma.user.findFirst({
        where: { email, id: { not: id } },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: 'Another user with this email address already exists.' },
          { status: 409 }
        );
      }
      updateData.email = email;
    }

    if (body.role !== undefined) {
      const requestedRole = String(body.role).toUpperCase();
      if (!ALLOWED_ROLES.includes(requestedRole as any)) {
        return NextResponse.json({ error: 'Invalid role selected.' }, { status: 400 });
      }
      if (requestedRole === 'SUPER_ADMIN' && session.role !== 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'Only a SUPER_ADMIN can assign the SUPER_ADMIN role.' },
          { status: 403 }
        );
      }
      if (id === session.userId && requestedRole !== existing.role) {
        return NextResponse.json(
          { error: 'You cannot change your own role while logged in.' },
          { status: 400 }
        );
      }
      updateData.role = requestedRole;
    }

    if (body.password !== undefined && String(body.password).length > 0) {
      const password = String(body.password);
      if (password.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters long.' },
          { status: 400 }
        );
      }
      updateData.passwordHash = await hashPassword(password);
    }

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!['SUPER_ADMIN', 'ADMIN'].includes(session.role)) {
    return NextResponse.json(
      { error: 'Only administrators can delete users.' },
      { status: 403 }
    );
  }

  try {
    const { id } = params;
    if (id === session.userId) {
      return NextResponse.json(
        { error: 'You cannot delete your own currently logged-in account.' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (existing.role === 'SUPER_ADMIN' && session.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Only a SUPER_ADMIN can delete another SUPER_ADMIN account.' },
        { status: 403 }
      );
    }

    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete user error:', error);
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}
