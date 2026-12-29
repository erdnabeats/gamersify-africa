import { generateVAPIDKeys } from 'web-push';
import { prisma } from './prisma-db';

export async function pushKeys() {
  const saved = await prisma.pushKey.findUnique({ where: { id: 'web' } });
  if (saved) return saved;
  // Two requests can get here at once; both then use the pair that was saved first.
  await prisma.pushKey.createMany({ data: { id: 'web', ...generateVAPIDKeys() }, skipDuplicates: true });
  return prisma.pushKey.findUniqueOrThrow({ where: { id: 'web' } });
}
