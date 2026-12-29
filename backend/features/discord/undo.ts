import type { Match, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma-db';

export class CannotUndo extends Error {}

const NOT_STARTED = ['scheduled', 'check-in', 'ready'];

// Takes the two teams back out of the matches this result sent them to.
async function pullBack(tx: Prisma.TransactionClient, match: Match) {
  const loserId = match.winnerId === match.teamAId ? match.teamBId : match.teamAId;
  for (const [key, teamId] of [[match.winnerTargetKey, match.winnerId], [match.loserTargetKey, loserId]]) {
    if (!key || !teamId) continue;
    const next = await tx.match.findFirst({ where: { tournamentId: match.tournamentId, matchKey: key, deletedAt: null } });
    if (!next || ![next.teamAId, next.teamBId].includes(teamId)) continue;
    // A team without an opponent was passed straight on, so follow it.
    if (next.status === 'bye') await pullBack(tx, next);
    else if (!NOT_STARTED.includes(next.status)) throw new CannotUndo(`Match ${next.matchNumber}, which comes after it, has already started or has a score. Correct the result on the site instead.`);
    await tx.match.update({ where: { id: next.id }, data: {
      ...(next.teamAId === teamId ? { teamAId: null } : { teamBId: null }),
      status: 'scheduled', winnerId: null, completedAt: null, roomId: null, roomPassword: null,
    } });
  }
  if (match.matchKey !== 'GF-1') return;
  const reset = await tx.match.findFirst({ where: { tournamentId: match.tournamentId, matchKey: 'GF-2', deletedAt: null } });
  if (!reset) return;
  if (![...NOT_STARTED, 'locked', 'cancelled'].includes(reset.status)) throw new CannotUndo('The deciding final has already started or has a score. Correct the result on the site instead.');
  await tx.match.update({ where: { id: reset.id }, data: { teamAId: null, teamBId: null, status: 'locked' } });
}

// Puts a finished match back to waiting for its result.
export async function undoResult(matchId: string, expected: { scoreA: number; scoreB: number }) {
  await prisma.$transaction(async tx => {
    const match = await tx.match.findUniqueOrThrow({ where: { id: matchId }, include: { tournament: true } });
    if (match.deletedAt || match.status !== 'completed' || match.scoreA !== expected.scoreA || match.scoreB !== expected.scoreB) throw new CannotUndo('This result was changed on the site after it was approved, so change it there.');
    if (match.tournament.pointsFinalized || match.tournament.status !== 'ongoing') throw new CannotUndo('This result finished the tournament. An owner can correct it on the site.');
    await pullBack(tx, match);
    await tx.match.update({ where: { id: match.id }, data: { winnerId: null, completedAt: null, status: 'pending-result', resultVersion: { increment: 1 } } });
  });
}
