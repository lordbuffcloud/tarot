import { createHash } from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

// Daily reading quotas, counted per UTC day in the `reading_usage` table:
//   create table reading_usage (bucket text, day date, count integer, primary key (bucket, day));
// The per-visitor bucket stops one person draining the OpenAI budget; the global
// bucket caps the whole site's spend if many addresses are used at once.

const GLOBAL_BUCKET = 'global';

export const perVisitorLimit = readLimit('READINGS_PER_VISITOR_PER_DAY', 5);
const globalLimit = readLimit('READINGS_GLOBAL_PER_DAY', 300);

type Sql = NeonQueryFunction<false, false>;

export type ReadingAllowance =
    | { kind: 'allowed'; remaining: number; release: () => Promise<void> }
    | { kind: 'denied'; scope: 'visitor' | 'global'; retryAfterSeconds: number }
    | { kind: 'unmetered' };

function readLimit(name: string, fallback: number): number {
    const parsed = Number.parseInt(process.env[name] ?? '', 10);

    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// Vercel overwrites x-forwarded-for with the connecting address, so its first entry is the client.
export function clientIp(headers: Headers): string {
    const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();

    return forwarded || headers.get('x-real-ip') || 'unknown';
}

// Store a hash, not the address itself.
function visitorBucket(ip: string): string {
    return `ip:${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;
}

export function secondsUntilUtcMidnight(now: Date = new Date()): number {
    const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);

    return Math.ceil((nextMidnight - now.getTime()) / 1000);
}

async function adjust(sql: Sql, bucket: string, delta: 1 | -1): Promise<number> {
    const rows = await sql`
        insert into reading_usage (bucket, day, count)
        values (${bucket}, current_date, ${Math.max(delta, 0)})
        on conflict (bucket, day) do update set count = greatest(reading_usage.count + ${delta}, 0)
        returning count`;

    const count = Number(rows[0]?.count);

    if (!Number.isFinite(count)) {
        throw new Error(`reading_usage upsert returned no count for ${bucket}`);
    }

    return count;
}

function denied(scope: 'visitor' | 'global'): ReadingAllowance {
    return { kind: 'denied', scope, retryAfterSeconds: secondsUntilUtcMidnight() };
}

export async function claimReading(ip: string): Promise<ReadingAllowance> {
    const url = process.env.DATABASE_URL;

    if (!url) {
        console.error('DATABASE_URL is not set; readings are unmetered');

        return { kind: 'unmetered' };
    }

    const sql = neon(url);
    const visitor = visitorBucket(ip);

    try {
        const visitorCount = await adjust(sql, visitor, 1);

        if (visitorCount > perVisitorLimit) {
            return denied('visitor');
        }

        const globalCount = await adjust(sql, GLOBAL_BUCKET, 1);

        if (globalCount > globalLimit) {
            await adjust(sql, visitor, -1);

            return denied('global');
        }

        const release = async () => {
            await Promise.all([adjust(sql, visitor, -1), adjust(sql, GLOBAL_BUCKET, -1)]);
        };

        return { kind: 'allowed', remaining: perVisitorLimit - visitorCount, release };
    } catch (error) {
        // Fail open: a store outage should not take readings down. max_tokens still bounds each call.
        console.error('Reading quota store unavailable; allowing reading:', error);

        return { kind: 'unmetered' };
    }
}
