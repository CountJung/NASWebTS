import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

const TICKET_TTL_MS = 60_000;
const MAX_TICKETS = 1000;

export interface DownloadTicket {
  user: { userId?: string; email?: string; role?: string };
  paths: string[];
  expiresAt: number;
}

/**
 * Single-use, short-lived tickets for browser-native downloads.
 * The browser downloads straight from the backend (streamed to disk, not held in memory),
 * and a plain link cannot carry the Authorization header, so the signed-in request first
 * creates a ticket that is only good for these paths, once, for one minute.
 */
@Injectable()
export class DownloadTicketStore {
  private readonly tickets = new Map<string, DownloadTicket>();

  issue(
    user: DownloadTicket['user'],
    paths: string[],
    now = Date.now(),
  ): string {
    this.prune(now);
    if (this.tickets.size >= MAX_TICKETS) {
      // Drop the oldest ticket rather than growing without bound.
      for (const oldest of this.tickets.keys()) {
        this.tickets.delete(oldest);
        break;
      }
    }
    const ticket = randomBytes(32).toString('base64url');
    this.tickets.set(ticket, {
      user: { userId: user.userId, email: user.email, role: user.role },
      paths: [...paths],
      expiresAt: now + TICKET_TTL_MS,
    });
    return ticket;
  }

  redeem(ticket: string, now = Date.now()): DownloadTicket | null {
    const entry = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    if (!entry || entry.expiresAt < now) return null;
    return entry;
  }

  private prune(now: number) {
    for (const [ticket, entry] of this.tickets) {
      if (entry.expiresAt < now) this.tickets.delete(ticket);
    }
  }
}
