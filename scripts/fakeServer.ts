import { createHash } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { EntityBase, PolicyName, Snapshot, Tape } from '../src/api/types.ts';
import { runtimeConfig } from '../src/config/runtime.config.ts';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const GRID_CELLS = runtimeConfig.gridSize * runtimeConfig.gridSize;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodeGridBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

function makeGridBytes(tick: number, seed: number, offset: number): Uint8Array {
  const bytes = new Uint8Array(GRID_CELLS);
  const phase = (tick + offset) * 0.15;
  for (let y = 0; y < runtimeConfig.gridSize; y += 1) {
    for (let x = 0; x < runtimeConfig.gridSize; x += 1) {
      const wave =
        0.5 + 0.5 * Math.sin(x * 0.18 + phase + seed * 0.01) * Math.cos(y * 0.16 - phase * 0.7);
      bytes[y * runtimeConfig.gridSize + x] = Math.max(0, Math.min(255, Math.round(wave * 255)));
    }
  }
  return bytes;
}

export interface MockTapeOptions {
  seed?: number;
  policy?: PolicyName;
  ticks?: number;
  contractVersion?: string;
}

/**
 * Generates a deterministic mock Tape conforming to docs/CONTRACT.md.
 * Uses seeded Mulberry32 PRNG (no Math.random).
 */
export function makeMockTapeData(options: MockTapeOptions = {}): Tape {
  const seed = options.seed ?? 2027;
  const policy = options.policy ?? 'sentinel_full';
  const ticks = options.ticks ?? 24;
  const contractVersion = options.contractVersion ?? runtimeConfig.contractVersion;
  const rng = mulberry32(seed);

  const policyMultiplier =
    policy === 'baseline' ? 1.35 : policy === 'sentinel_no_trust' ? 1.05 : 0.72;
  const startX = 12 + rng() * 6;
  const startY = 18 + rng() * 6;
  const baseSpice = Math.round(rng() * 10);

  const frames: Snapshot[] = [];
  for (let tick = 0; tick < ticks; tick += 1) {
    const minutes = tick * 15;
    const day = Math.floor(minutes / 1440) + 1;
    const hour = Math.floor((minutes % 1440) / 60);
    const min = minutes % 60;
    const simTime = `D${day} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

    const hx = Number((startX + tick * 0.8 * policyMultiplier).toFixed(4));
    const hy = Number((startY + Math.sin(tick * 0.25) * 2.5).toFixed(4));
    const cx = Number((30 - tick * 0.4).toFixed(4));
    const cy = Number((32 + Math.cos(tick * 0.2) * 3).toFixed(4));

    const entities: EntityBase[] = [
      {
        id: 'harv-1',
        kind: 'harvester',
        name: 'Harvester Alpha',
        pos: [hx, hy],
        trust: Number(Math.max(0.25, 0.92 - (policy === 'baseline' ? tick * 0.01 : 0)).toFixed(4)),
        status: 'ok',
        task: 'extract',
        cargo_t: Number((tick * 0.5).toFixed(4)),
        fuel: Number(Math.max(10, 100 - tick * 1.2).toFixed(4)),
      },
      {
        id: 'carr-1',
        kind: 'carrier',
        name: 'Water Carrier 1',
        pos: [cx, cy],
        trust: 0.95,
        status: 'ok',
      },
      {
        id: 'outpost-1',
        kind: 'outpost',
        name: 'Outpost North',
        pos: [8, 12],
        trust: 0.98,
        status: 'ok',
        pop: 120,
        tank_l: Math.max(150, 800 - tick * 12),
        cap_l: 1000,
        forecast_p10: 0.42,
        forecast_p50: 0.58,
        forecast_p90: 0.74,
        shortage: false,
      },
      {
        id: 'sensor-1',
        kind: 'sensor',
        name: 'Seismic Array 1',
        pos: [24, 24],
        trust: 0.9,
        status: 'ok',
        reading: Number((0.2 + 0.1 * Math.sin(tick * 0.3)).toFixed(4)),
        consistency: 0.92,
      },
    ];

    frames.push({
      tick,
      sim_time: simTime,
      speed: 1,
      policy,
      risk_b64: encodeGridBase64(makeGridBytes(tick, seed, 0)),
      storm_b64: encodeGridBase64(makeGridBytes(tick, seed, 7)),
      entities,
      hotspots: [
        {
          cell: [Math.min(63, Math.round(hx) + 2), Math.min(63, Math.round(hy) + 1)],
          p: Number(Math.min(0.99, 0.25 + (tick % 10) * 0.05).toFixed(4)),
          eta_ticks: Math.max(1, 12 - (tick % 10)),
          drivers: ['seismic_spike'],
        },
      ],
      shipments: [],
      alerts: [],
      flagged_tx: [],
      ledger_head: {
        index: tick,
        hash: createHash('sha256').update(`${seed}:${policy}:${tick}`).digest('hex').slice(0, 16),
        ok: true,
        first_bad: null,
      },
      kpis: {
        spice_delivered: Number((baseSpice + tick * (policy === 'sentinel_full' ? 1.4 : 0.9)).toFixed(4)),
        harvesters_lost: policy === 'baseline' && tick > 15 ? 1 : 0,
        water_shortage_hours: Number((policy === 'baseline' ? tick * 0.2 : 0).toFixed(4)),
        fraud_loss: Number((policy === 'baseline' ? tick * 20 : 0).toFixed(4)),
        mission_health: Number(Math.max(40, 96 - tick * (policy === 'baseline' ? 1.5 : 0.2)).toFixed(4)),
      },
      active_events: [],
      preset: {
        name: 'arrakis',
        aliases: {
          harvester: 'Harvester',
          outpost: 'Outpost',
          carrier: 'Carryall',
          sensor: 'Thumper Sensor',
        },
      },
    });
  }

  const tapeHash = createHash('sha256').update(JSON.stringify(frames)).digest('hex');

  return {
    meta: {
      seed,
      policy,
      ticks: frames.length,
      tape_hash: tapeHash,
      contract_version: contractVersion,
    },
    world: {
      grid_size: runtimeConfig.gridSize,
      preset: 'arrakis',
      mock: true,
    },
    frames,
  };
}

export function gzipTape(tape: Tape): Buffer {
  return gzipSync(Buffer.from(JSON.stringify(tape), 'utf8'));
}

function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const length = payload.length;
  let header: Buffer;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendWsText(socket: Socket, text: string): void {
  if (socket.destroyed || !socket.writable) return;
  socket.write(encodeWsFrame(0x1, Buffer.from(text, 'utf8')));
}

interface ParsedWsFrame {
  opcode: number;
  payload: Buffer;
  bytesConsumed: number;
}

function parseWsFrame(buffer: Buffer): ParsedWsFrame | null {
  if (buffer.length < 2) return null;
  const first = buffer[0];
  const second = buffer[1];
  if (first === undefined || second === undefined) return null;

  const opcode = first & 0x0f;
  const masked = (second & 0x80) !== 0;
  let payloadLength = second & 0x7f;
  let offset = 2;

  if (payloadLength === 126) {
    if (buffer.length < 4) return null;
    payloadLength = buffer.readUInt16BE(2);
    offset = 4;
  } else if (payloadLength === 127) {
    if (buffer.length < 10) return null;
    payloadLength = Number(buffer.readBigUInt64BE(2));
    offset = 10;
  }

  const maskBytes = masked ? 4 : 0;
  const totalBytes = offset + maskBytes + payloadLength;
  if (buffer.length < totalBytes) return null;

  let payload: Buffer;
  if (masked) {
    const mask = buffer.subarray(offset, offset + 4);
    offset += 4;
    payload = Buffer.alloc(payloadLength);
    for (let i = 0; i < payloadLength; i += 1) {
      const byte = buffer[offset + i] ?? 0;
      const maskByte = mask[i % 4] ?? 0;
      payload[i] = byte ^ maskByte;
    }
  } else {
    payload = buffer.subarray(offset, offset + payloadLength);
  }

  return { opcode, payload, bytesConsumed: totalBytes };
}

export interface FakeServerOptions {
  port?: number;
  host?: string;
  intervalMs?: number;
  autoPlay?: boolean;
  loop?: boolean;
  tape?: Tape;
  tapesByPolicy?: Partial<Record<PolicyName, Tape>>;
}

export interface FakeServerControlMessage {
  type: string;
  payload?: Record<string, unknown>;
}

export interface FakeServerHandle {
  readonly port: number;
  readonly url: string;
  readonly httpUrl: string;
  getConnectedClients: () => number;
  getReceivedMessages: () => FakeServerControlMessage[];
  setPlaying: (playing: boolean) => void;
  close: () => Promise<void>;
}

/**
 * Starts a minimal RFC 6455 WebSocket + HTTP mock server (zero extra dependencies)
 * that replays a seeded mock tape over WS /ws and serves gzipped tapes at /tapes/*.tape.gz.
 */
export async function createFakeServer(options: FakeServerOptions = {}): Promise<FakeServerHandle> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 0;
  const baseIntervalMs = options.intervalMs ?? 125;
  const loop = options.loop ?? true;

  const tapes: Record<PolicyName, Tape> = {
    baseline: options.tapesByPolicy?.baseline ?? makeMockTapeData({ policy: 'baseline' }),
    sentinel_no_trust:
      options.tapesByPolicy?.sentinel_no_trust ?? makeMockTapeData({ policy: 'sentinel_no_trust' }),
    sentinel_full:
      options.tapesByPolicy?.sentinel_full ?? options.tape ?? makeMockTapeData({ policy: 'sentinel_full' }),
  };

  let activeTape: Tape = options.tape ?? tapes.sentinel_full;
  let tickIndex = 0;
  let playing = options.autoPlay ?? true;
  let speed = 1;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clients = new Set<Socket>();
  const receivedMessages: FakeServerControlMessage[] = [];

  const sendCurrentFrame = (target?: Socket) => {
    const frame = activeTape.frames[tickIndex];
    if (!frame) return;
    const message = JSON.stringify({ type: 'snapshot', payload: frame });
    if (target) {
      sendWsText(target, message);
      return;
    }
    for (const client of clients) {
      sendWsText(client, message);
    }
  };

  const stopTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleNext = () => {
    stopTimer();
    if (!playing) return;
    timer = setTimeout(() => {
      timer = null;
      if (!playing) return;
      if (clients.size > 0) {
        if (tickIndex + 1 < activeTape.frames.length) {
          tickIndex += 1;
        } else if (loop) {
          tickIndex = 0;
        } else {
          playing = false;
          return;
        }
        sendCurrentFrame();
      }
      scheduleNext();
    }, Math.max(10, baseIntervalMs / speed));
  };

  const handleControl = (msg: FakeServerControlMessage) => {
    if (msg.type === 'inject' && msg.payload) {
      const eventMessage = JSON.stringify({ type: 'event', payload: msg.payload });
      for (const client of clients) {
        sendWsText(client, eventMessage);
      }
      return;
    }
    if (msg.type !== 'control' || !msg.payload) return;

    const action = msg.payload.action;
    const value = msg.payload.value;

    switch (action) {
      case 'play': {
        playing = true;
        scheduleNext();
        break;
      }
      case 'pause': {
        playing = false;
        stopTimer();
        break;
      }
      case 'step': {
        playing = false;
        stopTimer();
        const delta = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 1;
        tickIndex = Math.max(0, Math.min(activeTape.frames.length - 1, tickIndex + delta));
        sendCurrentFrame();
        break;
      }
      case 'step_back': {
        playing = false;
        stopTimer();
        const delta =
          typeof value === 'number' && Number.isFinite(value) ? Math.max(1, Math.abs(Math.trunc(value))) : 1;
        tickIndex = Math.max(0, tickIndex - delta);
        sendCurrentFrame();
        break;
      }
      case 'speed': {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          speed = Math.max(0.25, Math.min(16, value));
          if (playing) scheduleNext();
        }
        break;
      }
      case 'seek':
      case 'scrub': {
        if (typeof value === 'number' && Number.isFinite(value)) {
          const found = activeTape.frames.findIndex((f) => f.tick === value);
          tickIndex =
            found >= 0 ? found : Math.max(0, Math.min(activeTape.frames.length - 1, Math.trunc(value)));
          sendCurrentFrame();
        }
        break;
      }
      case 'reset': {
        playing = false;
        stopTimer();
        tickIndex = 0;
        sendCurrentFrame();
        break;
      }
      case 'set_policy': {
        if (value === 'baseline' || value === 'sentinel_no_trust' || value === 'sentinel_full') {
          const currentTick = activeTape.frames[tickIndex]?.tick ?? 0;
          activeTape = tapes[value];
          const found = activeTape.frames.findIndex((f) => f.tick === currentTick);
          tickIndex = found >= 0 ? found : Math.min(tickIndex, activeTape.frames.length - 1);
          sendCurrentFrame();
        }
        break;
      }
    }
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${host}`);
    if (reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const tapeMatch = /^\/tapes\/(baseline|sentinel_no_trust|sentinel_full)\.tape\.gz$/.exec(
      reqUrl.pathname,
    );
    if (tapeMatch) {
      const policy = tapeMatch[1] as PolicyName;
      const payload = gzipTape(tapes[policy]);
      res.writeHead(200, {
        'Content-Type': 'application/gzip',
        'Content-Length': payload.byteLength,
      });
      res.end(payload);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.on('upgrade', (req, socket) => {
    const reqUrl = new URL(req.url ?? '/', `http://${host}`);
    if (reqUrl.pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = createHash('sha1').update(`${key}${WS_MAGIC_GUID}`).digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n'),
    );

    const netSocket = socket as Socket;
    clients.add(netSocket);
    let rxBuffer = Buffer.alloc(0);

    netSocket.on('data', (chunk: Buffer) => {
      rxBuffer = Buffer.concat([rxBuffer, chunk]);
      for (;;) {
        const frame = parseWsFrame(rxBuffer);
        if (!frame) break;
        rxBuffer = rxBuffer.subarray(frame.bytesConsumed);

        if (frame.opcode === 0x8) {
          // Close frame
          netSocket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
          clients.delete(netSocket);
          return;
        }
        if (frame.opcode === 0x9) {
          // Ping -> Pong
          netSocket.write(encodeWsFrame(0xa, frame.payload));
          continue;
        }
        if (frame.opcode === 0x1) {
          try {
            const parsed = JSON.parse(frame.payload.toString('utf8')) as FakeServerControlMessage;
            receivedMessages.push(parsed);
            handleControl(parsed);
          } catch {
            // Ignore malformed client messages in mock server.
          }
        }
      }
    });

    const cleanup = () => {
      clients.delete(netSocket);
    };
    netSocket.on('close', cleanup);
    netSocket.on('error', cleanup);

    sendCurrentFrame(netSocket);
    if (playing && timer === null) {
      scheduleNext();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo;
  const actualPort = address.port;
  const httpUrl = `http://${host}:${actualPort}`;
  const url = `ws://${host}:${actualPort}/ws`;

  if (playing) {
    scheduleNext();
  }

  return {
    port: actualPort,
    url,
    httpUrl,
    getConnectedClients: () => clients.size,
    getReceivedMessages: () => [...receivedMessages],
    setPlaying: (nextPlaying: boolean) => {
      playing = nextPlaying;
      if (playing) {
        scheduleNext();
      } else {
        stopTimer();
      }
    },
    close: async () => {
      playing = false;
      stopTimer();
      for (const client of clients) {
        try {
          client.end(encodeWsFrame(0x8, Buffer.alloc(0)));
          client.destroy();
        } catch {
          // Ignore close errors.
        }
      }
      clients.clear();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  const port = Number(process.env.PORT ?? 8765);
  createFakeServer({ port })
    .then((handle) => {
      console.log(`fakeServer listening on ${handle.url} (HTTP ${handle.httpUrl})`);
      const shutdown = () => {
        void handle.close().then(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err: unknown) => {
      console.error('fakeServer failed to start:', err);
      process.exit(1);
    });
}
