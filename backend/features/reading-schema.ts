import { z } from 'zod';

// What the reader gives back for one map. The game shows the phone owner's team on the left.
export const seenSchema = z.object({
  isResult: z.boolean(),
  mode: z.enum(['Hardpoint', 'Search and Destroy', 'Control', 'Other']),
  map: z.string(),
  leftScore: z.number().int().nullable(),
  rightScore: z.number().int().nullable(),
  players: z.array(z.object({
    side: z.enum(['left', 'right']),
    name: z.string(),
    score: z.number().int().nullable(),
    kills: z.number().int().nullable(),
    deaths: z.number().int().nullable(),
    assists: z.number().int().nullable(),
    time: z.string().nullable(),
    damage: z.number().int().nullable(),
    mvp: z.enum(['gold', 'silver', 'none']),
  })),
});
export type Seen = z.infer<typeof seenSchema>;
