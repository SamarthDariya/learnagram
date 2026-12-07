"use client";

import type { SceneId } from "@/content/types";
import { Appear, Arrow, Badge, Label, Node, Packet, SceneSvg, useProgress, type SceneProps } from "./kit";
import { PHYSICS_SCENES } from "./physics";

/**
 * Diagrams drawn in code, one per SceneId. Each scene shows what happens at each step;
 * the captions live with the concept (Concept.visual.steps) and must have `steps` entries.
 */

const GOOD = "var(--good)";
const BAD = "var(--bad)";

function HttpRequest({ step, color }: SceneProps) {
  return (
    <SceneSvg label="A client sends an HTTP request to a server and gets a response">
      <Node x={62} y={120} w={96} h={50} label="Your app" sub="client" color={color} glow={step === 0 || step === 2} />
      <Node x={298} y={120} w={96} h={50} label="API server" sub="stateless" color={color} glow={step === 1 || step === 3} />
      <Arrow from={[112, 104]} to={[248, 104]} />
      <Arrow from={[248, 136]} to={[112, 136]} />
      <Label x={180} y={40} text="method + path + headers + body" show={step === 0} />
      <Packet path={[[150, 104], [210, 104]]} run={step === 1} color={color} label="GET /users/42" />
      <Packet path={[[210, 136], [150, 136]]} run={step === 2} color={GOOD} label="200 OK {…}" />
      <Packet path={[[150, 104], [210, 104]]} run={step === 3} color={color} label="GET /orders + token" />
      <Badge x={180} y={184} text="server: no memory of request #1" tone={color} show={step === 3} />
    </SceneSvg>
  );
}

function LoadBalancer({ step, color }: SceneProps) {
  const lb: [number, number] = [170, 120];
  const servers: [number, number][] = [
    [305, 50],
    [305, 120],
    [305, 190],
  ];
  const down = step === 3;
  const to = (i: number): [number, number][] => [[92, 120], lb, [238, servers[i][1]]];
  return (
    <SceneSvg label="A load balancer spreads requests across servers and skips an unhealthy one">
      <Node x={50} y={120} w={80} label="Users" color={color} />
      <Node x={170} y={120} w={112} label="Load balancer" color={color} glow={step > 0} />
      {servers.map(([x, y], i) => (
        <Node key={i} x={x} y={y} w={84} h={40} label={`Server ${i + 1}`} sub={down && i === 1 ? "unhealthy" : undefined} color={color} bad={down && i === 1} />
      ))}
      <Arrow from={[90, 120]} to={[112, 120]} />
      {servers.map(([, y], i) => (
        <Arrow key={i} from={[226, 120]} to={[261, y]} color={down && i === 1 ? BAD : "var(--border)"} dashed={down && i === 1} />
      ))}
      <Label x={170} y={34} text="one address for users, many servers behind it" show={step === 0} />
      <Packet path={to(0)} run={step === 1} color={color} label="req" dur={1300} />
      <Packet path={to(1)} run={step === 2} color={color} label="req" dur={1300} />
      <Packet path={to(2)} run={step === 2} color={color} label="req" dur={1300} delay={450} />
      <Packet path={to(0)} run={down} color={color} label="req" dur={1300} />
      <Packet path={to(2)} run={down} color={color} label="req" dur={1300} delay={450} />
      <Label x={170} y={226} text="each server takes a share of the load" show={step === 2} />
    </SceneSvg>
  );
}

function CacheAside({ step, color }: SceneProps) {
  const app: [number, number] = [100, 112];
  const cache: [number, number] = [168, 62];
  const db: [number, number] = [168, 178];
  return (
    <SceneSvg label="Cache-aside: check the cache, fall back to the database, store the result in the cache">
      <Node x={58} y={120} w={84} h={50} label="App" color={color} glow />
      <Node x={232} y={52} w={124} h={50} label="Cache" sub="in memory · ~1 ms" color={color} glow={step === 0 || step === 3 || step === 4} />
      <Node x={232} y={188} w={124} h={50} label="Database" sub="on disk · ~50 ms" color={color} glow={step === 2} />
      <Arrow from={app} to={cache} />
      <Arrow from={[100, 128]} to={db} />
      <Packet path={[app, cache]} run={step === 0} color={color} label="get user:42" />
      <Badge x={232} y={14} text="MISS" tone={BAD} show={step === 1} />
      <Packet path={[[100, 128], db]} run={step === 2} color={color} label="SELECT …" />
      <Packet path={[db, [100, 128]]} run={step === 2} color={GOOD} label="row" delay={1200} />
      <Packet path={[app, cache]} run={step === 3} color={color} label="set · TTL 60s" />
      <Packet path={[app, cache]} run={step === 4} color={color} label="get user:42" />
      <Badge x={232} y={14} text="HIT ⚡ ~1 ms" tone={GOOD} show={step === 4} />
    </SceneSvg>
  );
}

const ROWS = 8;
const TARGET = 6;

function ScanRows({ run }: { run: boolean }) {
  const t = useProgress(run, 2200);
  const at = run ? Math.min(TARGET, Math.floor(t * (TARGET + 1))) : -1;
  return (
    <>
      {Array.from({ length: ROWS }, (_, i) => {
        const found = run && t >= 1 && i === TARGET;
        const lit = i === at;
        return (
          <rect
            key={i}
            x={20}
            y={46 + i * 20}
            width={128}
            height={14}
            rx={4}
            fill={found ? GOOD : lit ? BAD : "var(--surface-2)"}
            opacity={found || lit ? 0.85 : 1}
            stroke="var(--border)"
          />
        );
      })}
    </>
  );
}

function DbIndex({ step, color }: SceneProps) {
  const tree = step >= 2;
  const leaves = [180, 228, 276, 324];
  return (
    <SceneSvg label="Finding a row by scanning every row versus walking a sorted index tree">
      <Label x={84} y={34} text="users table · 1,000,000 rows" anchor="middle" />
      <ScanRows run={step === 1} />
      <Badge x={84} y={226} text="full scan: checks every row" tone={BAD} show={step === 1} />
      <Badge x={180} y={18} text="WHERE email = 'ada@…'" tone={color} show={step === 0} />

      <Appear show={tree}>
        <line x1={252} y1={62} x2={204} y2={102} stroke="var(--border)" />
        <line x1={252} y1={62} x2={300} y2={102} stroke="var(--border)" />
        {leaves.map((x, i) => (
          <line key={x} x1={i < 2 ? 204 : 300} y1={130} x2={x} y2={170} stroke="var(--border)" />
        ))}
      </Appear>
      <Node x={252} y={48} w={64} h={28} label="a – z" color={color} show={tree} glow={step === 2} />
      <Node x={204} y={116} w={60} h={28} label="a – m" color={color} show={tree} glow={step === 2} />
      <Node x={300} y={116} w={60} h={28} label="n – z" color={color} show={tree} />
      {leaves.map((x, i) => (
        <Node key={x} x={x} y={184} w={44} h={28} label={["a–c", "d–m", "n–s", "t–z"][i]} color={color} show={tree} glow={step === 2 && i === 0} />
      ))}
      <Packet path={[[252, 48], [204, 116], [180, 184]]} run={step === 2} color={GOOD} label="ada" dur={1500} />
      <Badge x={252} y={226} text="index: 3 hops" tone={GOOD} show={step === 2} />
      <Badge x={252} y={226} text="INSERT updates table + index" tone={color} show={step === 3} />
      <Appear show={step === 3}>
        <rect x={20} y={46 + ROWS * 20} width={128} height={14} rx={4} fill={color} opacity={0.5} />
      </Appear>
    </SceneSvg>
  );
}

function MessageQueue({ step, color }: SceneProps) {
  const filled = [3, 1, 1, 4][step] ?? 0;
  const q: [number, number] = [180, 120];
  const w1: [number, number] = [262, 65];
  const w2: [number, number] = [262, 175];
  const crashed = step === 2;
  return (
    <SceneSvg label="A producer puts jobs in a queue; workers take them out at their own pace">
      <Node x={52} y={120} w={84} h={50} label="Checkout" sub="producer" color={color} />
      <rect x={128} y={96} width={104} height={48} rx={12} fill="var(--surface-2)" stroke={color} strokeWidth={2} />
      <text x={180} y={88} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text)">
        Queue
      </text>
      {Array.from({ length: 4 }, (_, i) => (
        <rect
          key={i}
          x={140 + i * 21}
          y={112}
          width={16}
          height={16}
          rx={4}
          fill={i < filled ? color : "transparent"}
          stroke={i < filled ? color : "var(--border)"}
          style={{ transition: `fill 0.3s ease ${i * 0.35}s` }}
        />
      ))}
      <Node x={308} y={65} w={96} h={44} label="Email" sub="worker" color={color} glow={step === 1} />
      <Node x={308} y={175} w={96} h={44} label="Invoices" sub={crashed ? "crashed" : "worker"} color={color} bad={crashed} glow={step === 1} />
      <Arrow from={[94, 120]} to={[126, 120]} />
      <Arrow from={[232, 110]} to={[260, 75]} />
      <Arrow from={[232, 130]} to={[260, 165]} color={crashed ? BAD : "var(--border)"} dashed={crashed} />
      {[0, 1, 2].map((i) => (
        <Packet key={`in${i}`} path={[[60, 120], [150, 120]]} run={step === 0} color={color} label={`#${i + 1}`} dur={800} delay={i * 350} />
      ))}
      <Packet path={[q, w1]} run={step === 1} color={color} label="#1" dur={900} />
      <Packet path={[q, w2]} run={step === 1} color={color} label="#2" dur={900} delay={300} />
      <Badge x={180} y={218} text="#3 waits → retried later" tone={color} show={crashed} />
      {[0, 1, 2].map((i) => (
        <Packet key={`spike${i}`} path={[[60, 120], [150, 120]]} run={step === 3} color={color} label={`#${i + 4}`} dur={700} delay={i * 250} />
      ))}
      <Label x={180} y={224} text="the queue absorbs the spike; nothing is lost" show={step === 3} />
    </SceneSvg>
  );
}

function RateLimiter({ step, color }: SceneProps) {
  const tokens = [2, 0, 5, 3][step] ?? 5;
  const path: [number, number][] = [
    [90, 120],
    [180, 120],
    [270, 120],
  ];
  return (
    <SceneSvg label="A token bucket rate limiter lets requests through while tokens last, then returns 429">
      <Node x={48} y={120} w={76} h={46} label="Client" color={color} />
      <Node x={180} y={120} w={108} h={50} label="Rate limiter" sub="token bucket" color={color} glow />
      <Node x={312} y={120} w={76} h={46} label="API" color={color} />
      <Arrow from={[86, 120]} to={[124, 120]} />
      <Arrow from={[236, 120]} to={[272, 120]} />
      {Array.from({ length: 5 }, (_, i) => (
        <circle
          key={i}
          cx={152 + i * 14}
          cy={170}
          r={5}
          fill={i < tokens ? color : "transparent"}
          stroke={i < tokens ? color : "var(--border)"}
          style={{ transition: `fill 0.3s ease ${step === 2 ? i * 0.35 : 0.9 + (4 - i) * 0.35}s` }}
        />
      ))}
      <Label x={180} y={192} text="tokens left" size={9.5} />
      {[0, 1, 2].map((i) => (
        <Packet key={`a${i}`} path={path} run={step === 0} color={color} label="req" dur={1100} delay={i * 350} />
      ))}
      <Packet path={path} run={step === 1} color={color} label="req" dur={1100} />
      <Packet path={path} run={step === 1} color={color} label="req" dur={1100} delay={300} />
      <Packet path={[[90, 120], [150, 120], [70, 82]]} run={step === 1} color={BAD} label="429" dur={1300} delay={700} />
      <Badge x={180} y={40} text="out of tokens → 429 Too Many Requests" tone={BAD} show={step === 1} />
      <Badge x={180} y={40} text="+1 token every second" tone={GOOD} show={step === 2} />
      {[0, 1].map((i) => (
        <Packet key={`c${i}`} path={path} run={step === 3} color={color} label="req" dur={1100} delay={i * 400} />
      ))}
    </SceneSvg>
  );
}

export const SCENES: Record<SceneId, { steps: number; Scene: (p: SceneProps) => React.ReactElement }> = {
  "http-request": { steps: 4, Scene: HttpRequest },
  "load-balancer": { steps: 4, Scene: LoadBalancer },
  "cache-aside": { steps: 5, Scene: CacheAside },
  "db-index": { steps: 4, Scene: DbIndex },
  "message-queue": { steps: 4, Scene: MessageQueue },
  "rate-limiter": { steps: 4, Scene: RateLimiter },
  ...PHYSICS_SCENES,
};
