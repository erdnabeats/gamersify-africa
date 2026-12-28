// Creates an admin, or gives an existing one a new password, without asking questions.
import argon2 from 'argon2';
import { prisma } from './lib/prisma-db';

const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
if (!email || password.length < 12) throw new Error('Set ADMIN_EMAIL, and an ADMIN_PASSWORD of at least 12 characters.');

const account = { passwordHash: await argon2.hash(password), role: 'Super Admin', active: true, deletedAt: null };
const admin = await prisma.adminUser.upsert({ where: { email }, update: account, create: { email, ...account } });
await prisma.session.deleteMany({ where: { userId: admin.id } });
await prisma.$disconnect();
console.log('Admin account is ready.');
