import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 5;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type TruckId =
  | 'chota-chetak'
  | 'marwar-epro'
  | 'tharline-1618'
  | 'bharatking-2823'
  | 'hawahaul-4928'
  | 'rajputana-55t';

const VALID_TRUCKS = new Set<string>([
  'chota-chetak',
  'marwar-epro',
  'tharline-1618',
  'bharatking-2823',
  'hawahaul-4928',
  'rajputana-55t',
]);

interface TruckPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedKmh: number;
  progressRatio: number;
  distanceRemainingKm: number;
  gear: number;
}

interface MemberRecord {
  id: string;
  name: string;
  truckId: TruckId;
  color: string;
  isLeader: boolean;
  status: 'lobby' | 'driving' | 'delivered' | 'failed';
  speaking: boolean;
  voiceJoined: boolean;
  pose: TruckPose;
  rewardEarned?: number;
  ws: WebSocket;
}

interface RoomRecord {
  code: string;
  leaderId: string;
  members: Map<string, MemberRecord>;
  activeMission: Record<string, unknown> | null;
  missionStartedAt: number | null;
  createdAt: number;
}

interface SafetyReport {
  id: string;
  roomCode: string;
  reporterId: string;
  targetId: string;
  reason: string;
  createdAt: number;
}

const rooms = new Map<string, RoomRecord>();
const clientRoom = new Map<string, string>();
const safetyReports: SafetyReport[] = [];

function generateRoomCode(): string {
  let code = '';
  do {
    const bytes = crypto.randomBytes(6);
    code = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  } while (rooms.has(code));
  return code;
}

function sanitizeText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.replace(/[<>]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeColor(val: unknown): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) return val;
  return '#d97706';
}

function sanitizeTruckId(val: unknown): TruckId {
  if (typeof val === 'string' && VALID_TRUCKS.has(val)) return val as TruckId;
  return 'chota-chetak';
}

function clampFinite(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizePose(raw: unknown): TruckPose {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    x: clampFinite(p.x, -500, 500, 0),
    y: clampFinite(p.y, -100, 200, 0),
    z: clampFinite(p.z, -5000, 500, 0),
    yaw: clampFinite(p.yaw, -Math.PI * 4, Math.PI * 4, 0),
    speedKmh: clampFinite(p.speedKmh, 0, 180, 0),
    progressRatio: clampFinite(p.progressRatio, 0, 1, 0),
    distanceRemainingKm: clampFinite(p.distanceRemainingKm, 0, 2000, 0),
    gear: Math.round(clampFinite(p.gear, -1, 5, 1)),
  };
}

function defaultPose(): TruckPose {
  return { x: 0, y: 0, z: 0, yaw: 0, speedKmh: 0, progressRatio: 0, distanceRemainingKm: 0, gear: 1 };
}

function serializeRoom(room: RoomRecord) {
  return {
    code: room.code,
    leaderId: room.leaderId,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
    activeMission: room.activeMission,
    missionStartedAt: room.missionStartedAt,
    createdAt: room.createdAt,
    members: Array.from(room.members.values()).map((m) => ({
      id: m.id,
      name: m.name,
      truckId: m.truckId,
      color: m.color,
      isLeader: m.isLeader,
      status: m.status,
      speaking: m.speaking,
      voiceJoined: m.voiceJoined,
      pose: m.pose,
      rewardEarned: m.rewardEarned,
    })),
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomRecord, payload: unknown, excludeId?: string): void {
  const encoded = JSON.stringify(payload);
  room.members.forEach((m) => {
    if (m.id !== excludeId && m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(encoded);
    }
  });
}

function leaveCurrentRoom(clientId: string): void {
  const code = clientRoom.get(clientId);
  if (!code) return;
  clientRoom.delete(clientId);
  const room = rooms.get(code);
  if (!room) return;
  room.members.delete(clientId);
  if (room.members.size === 0) {
    rooms.delete(code);
    return;
  }
  if (room.leaderId === clientId) {
    const next = room.members.values().next().value as MemberRecord | undefined;
    if (next) {
      next.isLeader = true;
      room.leaderId = next.id;
    }
  }
  broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Allow native Capacitor Android WebView origins to access API endpoints
  const ALLOWED_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Downloadable Android Studio / Capacitor project archive
  app.get('/api/download/android-project', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'public', 'downloads', 'rajasthan-truck-simulator-android.zip');
    res.download(zipPath, 'rajasthan-truck-simulator-android.zip', (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'Android project ZIP not found. Run npm run android:zip to generate it.' });
      }
    });
  });

  const buildRtcConfig = () => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];
    const turnUrlRaw = process.env.TURN_URL?.trim() ?? '';
    const turnUrls = turnUrlRaw
      .split(',')
      .map((u) => u.trim())
      .filter((u) => u.startsWith('turn:') || u.startsWith('turns:'));
    const turnUser = process.env.TURN_USERNAME?.trim() ?? '';
    const turnCred = process.env.TURN_CREDENTIAL?.trim() ?? '';
    const hasTurnServer = Boolean(turnUrls.length > 0 && turnUser && turnCred);
    if (hasTurnServer) {
      iceServers.push({
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
        username: turnUser,
        credential: turnCred,
      });
    }
    return {
      iceServers,
      hasTurnServer,
      mode: (hasTurnServer ? 'turn' : 'stun-testing') as 'turn' | 'stun-testing',
      maxPlayers: MAX_PLAYERS_PER_ROOM,
    };
  };

  // Public WebRTC ICE server config (STUN testing works without TURN; private TURN creds stay optional in env)
  app.get('/api/rtc-config', (_req, res) => {
    res.json(buildRtcConfig());
  });

  // Health & room count summary (no private room codes exposed)
  app.get('/api/convoy/status', (_req, res) => {
    const rtc = buildRtcConfig();
    res.json({
      activeRooms: rooms.size,
      maxPlayersPerRoom: MAX_PLAYERS_PER_ROOM,
      voiceRecording: false,
      turnConfigured: rtc.hasTurnServer,
      voiceMode: rtc.mode,
    });
  });

  // Safety report endpoint (stores metadata only, never records audio)
  app.post('/api/convoy/report', (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const roomCode = sanitizeText(body?.roomCode, '', 8).toUpperCase();
    const reporterId = sanitizeText(body?.reporterId, '', 64);
    const targetId = sanitizeText(body?.targetId, '', 64);
    const reason = sanitizeText(body?.reason, 'Inappropriate behavior', 200);
    if (!roomCode || !targetId) {
      res.status(400).json({ error: 'Missing required report fields.' });
      return;
    }
    const id = `RPT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    safetyReports.push({ id, roomCode, reporterId, targetId, reason, createdAt: Date.now() });
    if (safetyReports.length > 500) safetyReports.shift();
    res.json({ ok: true, reportId: id });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/convoy', maxPayload: 64 * 1024 });

  wss.on('connection', (ws) => {
    const clientId = `P-${crypto.randomBytes(6).toString('hex')}`;
    let msgWindowStart = Date.now();
    let msgCount = 0;

    sendJson(ws, { type: 'welcome', clientId });

    ws.on('message', (data) => {
      // Lightweight per-socket flood guard
      const now = Date.now();
      if (now - msgWindowStart > 1000) {
        msgWindowStart = now;
        msgCount = 0;
      }
      msgCount += 1;
      if (msgCount > 60) return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'room:create') {
        leaveCurrentRoom(clientId);
        const code = generateRoomCode();
        const member: MemberRecord = {
          id: clientId,
          name: sanitizeText(msg.name, 'Driver', 24),
          truckId: sanitizeTruckId(msg.truckId),
          color: sanitizeColor(msg.color),
          isLeader: true,
          status: 'lobby',
          speaking: false,
          voiceJoined: false,
          pose: defaultPose(),
          ws,
        };
        const room: RoomRecord = {
          code,
          leaderId: clientId,
          members: new Map([[clientId, member]]),
          activeMission: null,
          missionStartedAt: null,
          createdAt: now,
        };
        rooms.set(code, room);
        clientRoom.set(clientId, code);
        sendJson(ws, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:join') {
        const code = sanitizeText(msg.code, '', 8).toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: 'Room not found. Check the 6-letter invite code.' });
          return;
        }
        if (room.members.size >= MAX_PLAYERS_PER_ROOM && !room.members.has(clientId)) {
          sendJson(ws, { type: 'room:error', message: 'This convoy room is full (max 5 players).' });
          return;
        }
        leaveCurrentRoom(clientId);
        const member: MemberRecord = {
          id: clientId,
          name: sanitizeText(msg.name, 'Driver', 24),
          truckId: sanitizeTruckId(msg.truckId),
          color: sanitizeColor(msg.color),
          isLeader: false,
          status: room.activeMission ? 'driving' : 'lobby',
          speaking: false,
          voiceJoined: false,
          pose: defaultPose(),
          ws,
        };
        room.members.set(clientId, member);
        clientRoom.set(clientId, code);
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(clientId);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      const code = clientRoom.get(clientId);
      const room = code ? rooms.get(code) : undefined;
      const me = room?.members.get(clientId);
      if (!room || !me) return;

      if (type === 'member:update') {
        if (msg.name !== undefined) me.name = sanitizeText(msg.name, me.name, 24);
        if (msg.truckId !== undefined) me.truckId = sanitizeTruckId(msg.truckId);
        if (msg.color !== undefined) me.color = sanitizeColor(msg.color);
        if (
          msg.status === 'lobby' ||
          msg.status === 'driving' ||
          msg.status === 'delivered' ||
          msg.status === 'failed'
        ) {
          me.status = msg.status;
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'truck:pose') {
        me.pose = sanitizePose(msg.pose);
        broadcastRoom(room, { type: 'truck:pose', memberId: clientId, pose: me.pose }, clientId);
        return;
      }

      if (type === 'mission:start') {
        if (room.leaderId !== clientId) {
          sendJson(ws, { type: 'room:error', message: 'Only the convoy leader can launch a mission.' });
          return;
        }
        const job = msg.job && typeof msg.job === 'object' ? (msg.job as Record<string, unknown>) : null;
        if (!job) return;
        room.activeMission = job;
        room.missionStartedAt = now;
        room.members.forEach((m) => {
          m.status = 'driving';
          m.rewardEarned = undefined;
          m.pose = defaultPose();
        });
        broadcastRoom(room, { type: 'mission:started', job, startedAt: now });
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'mission:complete') {
        const success = Boolean(msg.success);
        me.status = success ? 'delivered' : 'failed';
        me.rewardEarned = clampFinite(msg.rewardEarned, 0, 1_000_000, 0);
        me.pose.progressRatio = success ? 1 : me.pose.progressRatio;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'voice:state') {
        me.voiceJoined = Boolean(msg.joined);
        me.speaking = Boolean(msg.joined && msg.speaking);
        broadcastRoom(room, {
          type: 'voice:state',
          memberId: clientId,
          joined: me.voiceJoined,
          speaking: me.speaking,
        });
        return;
      }

      // WebRTC signaling relay strictly inside the same private invite-only room
      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target = room.members.get(targetId);
        if (!target || target.id === clientId) return;
        if (type === 'rtc:ice') {
          sendJson(target.ws, { type, fromId: clientId, candidate: msg.candidate });
        } else {
          sendJson(target.ws, { type, fromId: clientId, sdp: msg.sdp });
        }
        return;
      }

      if (type === 'safety:report') {
        const targetId = sanitizeText(msg.targetId, '', 64);
        const reason = sanitizeText(msg.reason, 'Reported from convoy', 200);
        if (!targetId) return;
        const reportId = `RPT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        safetyReports.push({
          id: reportId,
          roomCode: room.code,
          reporterId: clientId,
          targetId,
          reason,
          createdAt: now,
        });
        sendJson(ws, { type: 'safety:reported', reportId });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId);
    });
  });

  // Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still injects /@vite/client even when server.ws=false and server.hmr=false,
    // which otherwise opens a failing WebSocket to port 24678 behind reverse proxies.
    // Serve the real transformed /@vite/client with its HMR socket calls safely disabled
    // while keeping CSS injection (updateStyle/removeStyle) and all exports intact.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll('await wsTransport.disconnect();', 'return;')
          .replaceAll('wsTransport.send(data);', 'return;')
          .replaceAll('const socket = new WebSocket(socketUrl, "vite-ping");', 'return false;');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Rajasthan Truck Simulator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
