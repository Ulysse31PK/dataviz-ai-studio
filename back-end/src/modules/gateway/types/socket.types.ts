import { JwtPayload } from '@common/decorators';
import { Socket } from 'socket.io';
import { z } from 'zod';

export interface AuthenticatedSocket extends Socket {
  data: {
    user?: JwtPayload;
  };
}

export const WsEvents = {
  // Server → Client
  NOTIFICATION: 'notification',
  USER_NEW: 'user:new',
  USER_UPDATED: 'user:updated',
  USER_DELETED: 'user:deleted',
  COMMODITY_TICKER: 'commodity:ticker',
  COMMODITY_CHART_UPDATED: 'commodity:chart:updated',

  // Client → Server
  JOIN_ROOM: 'room:join',
  LEAVE_ROOM: 'room:leave',
  PING: 'ping',
  PONG: 'pong',
} as const;

export const joinRoomSchema = z.object({
  room: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9_:.-]+$/, 'Room name contains invalid characters'),
});

export type JoinRoomPayload = z.infer<typeof joinRoomSchema>;

export const leaveRoomSchema = z.object({
  room: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9_:.-]+$/, 'Room name contains invalid characters'),
});

export type LeaveRoomPayload = z.infer<typeof leaveRoomSchema>;

export const notificationPayloadSchema = z.object({
  type: z.string(),
  message: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;
