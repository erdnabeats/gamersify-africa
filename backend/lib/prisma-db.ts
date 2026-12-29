import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not defined');
}

const adapter = new PrismaPg({
  connectionString,
  max: Number(process.env.DATABASE_POOL_MAX || 10),
});

export const prisma = new PrismaClient({
  adapter,
});

const MODEL_MAP: Record<string, string> = {
  codm_settings: 'setting',
  codm_tiers: 'tier',
  codm_teams: 'team',
  codm_players: 'player',
  codm_seasons: 'season',
  codm_tournaments: 'tournament',
  codm_tournament_registrations: 'tournamentRegistration',
  codm_matches: 'match',
  codm_point_events: 'pointEvent',
  codm_point_ledger: 'pointLedger',
  codm_admin_users: 'adminUser',
  codm_audit_logs: 'auditLog',
  codm_backup_manifests: 'backupManifest',
  codm_sessions: 'session',
  codm_transfer_news: 'transferNews',
  codm_disputes: 'dispute',
  codm_sanctions: 'sanction',
  codm_sponsors: 'sponsor',
  codm_prize_payouts: 'prizePayout',
  codm_notifications: 'notification',
  codm_fans: 'fan',
  codm_predictions: 'prediction',
  codm_awards: 'award',
  codm_award_votes: 'awardVote',
  codm_organiser_applications: 'organiserApplication',
  codm_player_match_stats: 'playerMatchStat',
  codm_match_maps: 'matchMap',
  codm_rivalry_votes: 'rivalryVote',
  codm_bracket_picks: 'bracketPick',
  codm_fantasy_squads: 'fantasySquad',
  codm_board_posts: 'boardPost',
  codm_admin_applications: 'adminApplication',
  codm_email_subscribers: 'emailSubscriber',
  codm_email_notices: 'emailNotice',
  codm_pick_bans: 'pickBan',
  codm_match_submissions: 'matchSubmission',
  codm_map_readings: 'mapReading',
  codm_match_messages: 'matchMessage',
  codm_solo_tournaments: 'soloTournament',
  codm_solo_players: 'soloPlayer',
  codm_solo_matches: 'soloMatch',
  codm_royale_tournaments: 'royaleTournament',
  codm_royale_teams: 'royaleTeam',
  codm_royale_groups: 'royaleGroup',
  codm_royale_lobbies: 'royaleLobby',
};

function model(table: string): any {
  const modelName = MODEL_MAP[table];

  if (!modelName) {
    throw new Error(`Unknown database table: ${table}`);
  }

  return (prisma as any)[modelName];
}

export const db = {
  async list<T = any>(
    table: string,
    options: { limit?: number } = {}
  ): Promise<{ items: T[] }> {
    const delegate = model(table);

    const ORDER_FIELD_MAP: Record<string, string> = {
  codm_audit_logs: 'timestamp',
};

// Some tables have no creation date, such as player stats and match maps.
const orderField = ORDER_FIELD_MAP[table] ?? (delegate.fields.createdAt ? 'createdAt' : 'id');

const items = await delegate.findMany({
  take: options.limit ?? 500,
  orderBy: { [orderField]: 'desc' },
});

    return { items };
  },

  async get<T = any>(
    table: string,
    ids: string[]
  ): Promise<T[]> {
    const delegate = model(table);

    if (!ids.length) {
      return [];
    }

    return delegate.findMany({
      where: {
        id: {
          in: ids,
        },
      },
    });
  },

  async add<T = any>(
    table: string,
    records: T[]
  ): Promise<string[]> {
    const delegate = model(table);
    const ids: string[] = [];

    for (const record of records as any[]) {
      const created = await delegate.create({
        data: record,
      });

      ids.push(created.id);
    }

    return ids;
  },

  async update<T = any>(
    table: string,
    updates: Array<{ id: string; record: T }>
  ): Promise<void> {
    const delegate = model(table);

    for (const update of updates as any[]) {
      await delegate.update({
        where: {
          id: update.id,
        },
        data: update.record,
      });
    }
  },

  async delete(
    table: string,
    ids: string[]
  ): Promise<void> {
    const delegate = model(table);

    if (!ids.length) {
      return;
    }

    await delegate.deleteMany({
      where: {
        id: {
          in: ids,
        },
      },
    });
  },
};