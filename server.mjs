import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 4177);
const PUBLIC_DIR = path.join(__dirname, 'public');
const BRAIN_DIR = process.env.ANTIGRAVITY_BRAIN_DIR || path.join(os.homedir(), '.gemini', 'antigravity', 'brain');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// Map tool names to office zones & Turkish status messages
function classifyTool(toolName = '', rawArgs = {}) {
  const name = String(toolName).toLowerCase();
  let args = {};
  if (typeof rawArgs === 'string') {
    try { args = JSON.parse(rawArgs); } catch { args = {}; }
  } else if (rawArgs && typeof rawArgs === 'object') {
    args = rawArgs;
  }

  const pickFile = () => {
    const p = args.Path || args.path || args.TargetFile || args.AbsolutePath || '';
    const cleaned = String(p).replace(/^"|"$/g, '');
    return cleaned ? path.basename(cleaned) : '';
  };

  if (['write_file', 'edit_file', 'multi_replace_file_content', 'replace_file_content'].some(t => name.includes(t))) {
    const f = pickFile();
    return {
      activity: 'coding',
      zone: 'desk',
      bubble: f ? `Kodluyor: ${f}` : 'Kod yazıyor...',
      tool: toolName,
    };
  }
  if (['run_command', 'manage_task', 'command_status'].some(t => name.includes(t))) {
    const summary = String(args.toolSummary || '').replace(/^"|"$/g, '');
    return {
      activity: 'terminal',
      zone: 'server',
      bubble: summary ? `Terminal: ${summary.slice(0, 26)}` : 'Komut çalıştırıyor...',
      tool: toolName,
    };
  }
  if (['read_file', 'grep_search', 'find_by_name', 'list_dir', 'search_web', 'read_url', 'gemini_search', 'gemini_get_doc', 'list_resources'].some(t => name.includes(t))) {
    const f = pickFile();
    const q = String(args.query || args.Query || '').replace(/^"|"$/g, '');
    return {
      activity: 'researching',
      zone: 'library',
      bubble: f ? `Okuyor: ${f}` : q ? `Araştırıyor: ${q.slice(0, 22)}` : 'Dosya inceliyor...',
      tool: toolName,
    };
  }
  if (['invoke_subagent', 'send_message', 'swarm', 'define_subagent', 'run_workflow'].some(t => name.includes(t))) {
    const role = String(args.Role || args.name || args.TypeName || '').replace(/^"|"$/g, '');
    return {
      activity: 'delegating',
      zone: 'meeting',
      bubble: role ? `Görev veriyor: ${role.slice(0, 22)}` : 'Alt ajan yönetiyor...',
      tool: toolName,
    };
  }
  if (['update_steps', 'update_focus', 'ask_question'].some(t => name.includes(t))) {
    const focus = String(args.focus || '').replace(/^"|"$/g, '');
    return {
      activity: 'planning',
      zone: 'whiteboard',
      bubble: focus ? focus.slice(0, 28) : 'Plan yapıyor...',
      tool: toolName,
    };
  }
  return {
    activity: 'coding',
    zone: 'desk',
    bubble: `${toolName} çalışıyor...`,
    tool: toolName,
  };
}

function safeParseJsonLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function readTailLines(filePath, maxBytes = 120000) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size === 0) return { lines: [], mtimeMs: stat.mtimeMs };
    const start = Math.max(0, stat.size - maxBytes);
    const length = stat.size - start;
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(length);
    fs.readSync(fd, buf, 0, length, start);
    fs.closeSync(fd);
    let text = buf.toString('utf8');
    if (start > 0) {
      const nl = text.indexOf('\n');
      if (nl !== -1) text = text.slice(nl + 1);
    }
    const lines = text.split(/\r?\n/).filter(Boolean);
    return { lines, mtimeMs: stat.mtimeMs };
  } catch {
    return { lines: [], mtimeMs: 0 };
  }
}

function parseTranscript(convId, filePath) {
  const { lines, mtimeMs } = readTailLines(filePath);
  if (!lines.length) return null;

  const steps = lines.map(safeParseJsonLine).filter(Boolean);
  if (!steps.length) return null;

  let model = 'Antigravity';
  let inputTokens = 0;
  let outputTokens = 0;
  let lastActivityMs = mtimeMs;
  let currentActivity = 'idle';
  let currentZone = 'lounge';
  let bubble = 'Hazır bekliyor';
  let lastTool = '';
  let recentTools = [];
  let userGoal = '';
  let subagentLinks = [];

  for (const step of steps) {
    if (step.model) model = step.model;
    if (typeof step.input_tokens === 'number') inputTokens += step.input_tokens;
    if (typeof step.output_tokens === 'number') outputTokens += step.output_tokens;

    if (step.type === 'USER_INPUT' && step.content) {
      const match = String(step.content).match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
      const clean = (match ? match[1] : String(step.content)).trim().replace(/\s+/g, ' ');
      if (clean) userGoal = clean.slice(0, 70);
    }

    if (Array.isArray(step.tool_calls)) {
      for (const tc of step.tool_calls) {
        if (!tc || !tc.name) continue;
        recentTools.push({
          name: tc.name,
          at: step.created_at || new Date(mtimeMs).toISOString(),
        });

        if (tc.name === 'invoke_subagent') {
          let args = tc.args || {};
          if (typeof args === 'string') {
            try { args = JSON.parse(args); } catch { args = {}; }
          }
          const role = String(args.Role || args.TypeName || 'Alt Ajan').replace(/^"|"$/g, '');
          const typeName = String(args.TypeName || 'subagent').replace(/^"|"$/g, '');
          subagentLinks.push({ role, typeName, at: step.created_at });
        }
      }
    }
  }

  const lastStep = steps[steps.length - 1];
  const lastCreated = lastStep.created_at ? Date.parse(lastStep.created_at) : mtimeMs;
  if (!Number.isNaN(lastCreated)) {
    lastActivityMs = Math.max(mtimeMs, lastCreated);
  }

  const ageSec = (Date.now() - lastActivityMs) / 1000;
  const isRunningStep = lastStep.status === 'RUNNING' || lastStep.status === 'IN_PROGRESS';

  // Find most recent meaningful planner response or tool call
  let latestToolCall = null;
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    if (Array.isArray(s.tool_calls) && s.tool_calls.length > 0) {
      latestToolCall = s.tool_calls[s.tool_calls.length - 1];
      break;
    }
  }

  if (isRunningStep || ageSec < 18) {
    if (latestToolCall) {
      const info = classifyTool(latestToolCall.name, latestToolCall.args);
      currentActivity = info.activity;
      currentZone = info.zone;
      bubble = info.bubble;
      lastTool = info.tool;
    } else if (lastStep.type === 'USER_INPUT') {
      currentActivity = 'planning';
      currentZone = 'whiteboard';
      bubble = 'İsteği analiz ediyor...';
    } else if (lastStep.thinking) {
      currentActivity = 'planning';
      currentZone = 'whiteboard';
      bubble = 'Düşünüyor...';
    } else {
      currentActivity = 'coding';
      currentZone = 'desk';
      bubble = 'Çalışıyor...';
    }
  } else {
    currentActivity = 'idle';
    currentZone = 'lounge';
    bubble = 'Boşta — takılıyor';
  }

  // Also check if this conversation is itself a subagent (heuristic: first USER_INPUT doesn't have <USER_REQUEST> or is shorter system prompt)
  const firstUser = steps.find(s => s.type === 'USER_INPUT');
  const isSubagent = Boolean(firstUser && !String(firstUser.content || '').includes('<USER_REQUEST>'));

  return {
    id: convId,
    shortId: convId.slice(0, 6),
    name: isSubagent ? `Alt Ajan #${convId.slice(0, 4)}` : `Ana Ajan (${convId.slice(0, 4)})`,
    role: isSubagent ? 'Subagent' : 'Ana Ajan',
    isSubagent,
    model,
    activity: currentActivity,
    zone: currentZone,
    bubble,
    lastTool,
    userGoal,
    tokens: inputTokens + outputTokens,
    stepCount: steps.length,
    recentTools: recentTools.slice(-8).reverse(),
    subagentLinks: subagentLinks.slice(-4),
    lastActivityMs,
    ageSec: Math.round(ageSec),
  };
}

function scanAntigravityAgents() {
  const result = {
    brainDir: BRAIN_DIR,
    available: false,
    scannedAt: Date.now(),
    agents: [],
  };

  if (!fs.existsSync(BRAIN_DIR)) {
    return result;
  }
  result.available = true;

  let entries = [];
  try {
    entries = fs.readdirSync(BRAIN_DIR, { withFileTypes: true });
  } catch {
    return result;
  }

  const candidates = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const logPath = path.join(BRAIN_DIR, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
    try {
      const st = fs.statSync(logPath);
      candidates.push({ id: entry.name, logPath, mtimeMs: st.mtimeMs });
    } catch {
      // No transcript yet
    }
  }

  // Sort by most recently updated, take top 6 within last 24h (always keep at least top 2 so user sees something)
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const now = Date.now();
  const activeCandidates = candidates.filter((c, idx) => idx < 2 || (now - c.mtimeMs) < 1000 * 60 * 120).slice(0, 6);

  for (const c of activeCandidates) {
    const parsed = parseTranscript(c.id, c.logPath);
    if (parsed) result.agents.push(parsed);
  }

  // Label the most recently active non-subagent as "Ana Ajan"
  const mainIdx = result.agents.findIndex(a => !a.isSubagent);
  if (mainIdx !== -1) {
    result.agents[mainIdx].name = 'Antigravity (Ana)';
    result.agents[mainIdx].isPrimary = true;
  }

  return result;
}

// SSE clients
const sseClients = new Set();
let lastSnapshot = scanAntigravityAgents();

setInterval(() => {
  lastSnapshot = scanAntigravityAgents();
  const payload = `data: ${JSON.stringify(lastSnapshot)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}, 1200);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/state') {
    lastSnapshot = scanAntigravityAgents();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(lastSnapshot));
    return;
  }

  if (url.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });
    res.write(`data: ${JSON.stringify(lastSnapshot)}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Static files
  let filePath = url.pathname === '/' ? '/index.html' : url.pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, filePath);

  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Antigravity Agent Office running at http://127.0.0.1:${PORT}`);
  console.log(`Watching Antigravity logs in: ${BRAIN_DIR}`);
});
