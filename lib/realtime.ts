import { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from './supabase';
import { RealtimeEvent } from './types';

export interface PresenceMember {
  participantId: string;
  nickname: string;
}

export interface QuizRealtimeClient {
  mode: 'supabase' | 'local';
  send: (event: RealtimeEvent) => Promise<void>;
  onEvent: (handler: (event: RealtimeEvent) => void) => () => void;
  onPresence: (handler: (members: PresenceMember[]) => void) => () => void;
  close: () => void;
}

/**
 * Abstracted real-time communication layer:
 * - Uses Supabase Realtime (Broadcast + Presence) when env vars are configured.
 * - Falls back to browser BroadcastChannel + localStorage presence when env vars are missing,
 *   allowing Host tab <-> Player tab testing in the same browser without crashes.
 */
export function createQuizChannel(
  pin: string,
  participantId: string,
  nickname = 'Host'
): QuizRealtimeClient {
  const supabase = getSupabaseClient();
  const channelName = `quiz:${pin}`;

  if (supabase) {
    const eventHandlers = new Set<(event: RealtimeEvent) => void>();
    const presenceHandlers = new Set<(members: PresenceMember[]) => void>();

    const channel: RealtimeChannel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: participantId },
      },
    });

    channel
      .on('broadcast', { event: 'quiz_event' }, ({ payload }) => {
        const evt = payload as RealtimeEvent;
        eventHandlers.forEach((h) => h(evt));
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceMember>();
        const members: PresenceMember[] = [];
        Object.values(state).forEach((entries) => {
          entries.forEach((entry) => {
            if (entry.participantId && entry.nickname) {
              members.push({
                participantId: entry.participantId,
                nickname: entry.nickname,
              });
            }
          });
        });
        presenceHandlers.forEach((h) => h(members));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ participantId, nickname });
        }
      });

    return {
      mode: 'supabase',
      send: async (event: RealtimeEvent) => {
        await channel.send({
          type: 'broadcast',
          event: 'quiz_event',
          payload: event,
        });
      },
      onEvent: (handler) => {
        eventHandlers.add(handler);
        return () => eventHandlers.delete(handler);
      },
      onPresence: (handler) => {
        presenceHandlers.add(handler);
        return () => presenceHandlers.delete(handler);
      },
      close: () => {
        supabase.removeChannel(channel);
      },
    };
  }

  // Local BroadcastChannel fallback
  const bc = typeof window !== 'undefined' ? new BroadcastChannel(channelName) : null;
  const eventHandlers = new Set<(event: RealtimeEvent) => void>();
  const presenceHandlers = new Set<(members: PresenceMember[]) => void>();
  const presenceKey = `kahoot_presence_${pin}`;

  const readPresence = (): PresenceMember[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(presenceKey);
      return raw ? (JSON.parse(raw) as PresenceMember[]) : [];
    } catch {
      return [];
    }
  };

  const writePresence = (members: PresenceMember[]) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(presenceKey, JSON.stringify(members));
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    const current = readPresence().filter((m) => m.participantId !== participantId);
    current.push({ participantId, nickname });
    writePresence(current);
  }

  const handleMessage = (msg: MessageEvent) => {
    const data = msg.data as { kind: string; payload?: unknown };
    if (data.kind === 'quiz_event' && data.payload) {
      eventHandlers.forEach((h) => h(data.payload as RealtimeEvent));
    } else if (data.kind === 'presence_sync') {
      presenceHandlers.forEach((h) => h(readPresence()));
    }
  };

  bc?.addEventListener('message', handleMessage);
  bc?.postMessage({ kind: 'presence_sync' });

  return {
    mode: 'local',
    send: async (event: RealtimeEvent) => {
      bc?.postMessage({ kind: 'quiz_event', payload: event });
    },
    onEvent: (handler) => {
      eventHandlers.add(handler);
      return () => eventHandlers.delete(handler);
    },
    onPresence: (handler) => {
      presenceHandlers.add(handler);
      handler(readPresence());
      return () => presenceHandlers.delete(handler);
    },
    close: () => {
      if (typeof window !== 'undefined') {
        const next = readPresence().filter((m) => m.participantId !== participantId);
        writePresence(next);
        bc?.postMessage({ kind: 'presence_sync' });
      }
      bc?.removeEventListener('message', handleMessage);
      bc?.close();
    },
  };
}
