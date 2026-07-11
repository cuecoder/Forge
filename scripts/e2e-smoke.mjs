#!/usr/bin/env node
/**
 * End-to-end smoke test against a running Forge stack.
 *
 * Drives the full product surface through the public HTTP API only:
 * health probes, setup/login, tenant provisioning, knowledge-base ingestion,
 * connector tools, admin chat over SSE, and the published widget surface
 * including origin enforcement and token rotation.
 *
 * Requirements:
 *   - Node 22+ (built-in fetch / FormData / Blob), zero dependencies.
 *   - A running api + worker pair, ideally with fake providers
 *     (LLM_DEFAULT_PROVIDER=fake, EMBEDDING_PROVIDER=fake) so the run is
 *     fully offline except for the optional connector round trip.
 *
 * Environment:
 *   API_URL       Base URL of the API (default http://localhost:3999).
 *   E2E_EMAIL     Login email when setup is already complete
 *                 (default sahil@theintect.com).
 *   E2E_PASSWORD  Password for login, and for the admin created when the
 *                 instance still needs setup (default forge-admin-1).
 *
 * Exit code 0 when every step passes (skips allowed), 1 on the first failure.
 * Fixtures created by the run (agent, tool, data source, knowledge base) are
 * deleted at the end; a tenant created via the setup path is kept because it
 * is the instance's only login.
 */

const API_URL = (process.env.API_URL ?? 'http://localhost:3999').replace(/\/+$/, '');
const BASE = `${API_URL}/api/v1`;
const E2E_EMAIL = process.env.E2E_EMAIL ?? 'sahil@theintect.com';
const E2E_PASSWORD = process.env.E2E_PASSWORD ?? 'forge-admin-1';

const HTTP_TIMEOUT_MS = 30_000;
const SSE_TIMEOUT_MS = 60_000;
const POLL_DEADLINE_MS = 60_000;
const POLL_INTERVAL_MS = 2_000;
const WIDGET_ORIGIN = 'http://localhost:5173';
const EVIL_ORIGIN = 'https://evil.example';

/** Random per-run suffix so fixtures never collide with earlier runs. */
const RUN_SUFFIX = Math.random().toString(36).slice(2, 8);

const SMOKE_DOC_TEXT = [
  `Forge smoke fixture ${RUN_SUFFIX}.`,
  '',
  'The Aurora Deep-Sea Observatory sits four kilometres below the Pacific',
  'surface and hosts twelve autonomous survey drones. Each drone patrols a',
  'ten-square-kilometre grid, photographing hydrothermal vents and logging',
  'water chemistry every ninety seconds.',
  '',
  'Maintenance windows run every second Thursday. During a window the drones',
  'return to the charging cradle, upload their survey archives, and receive',
  'firmware updates from the surface relay buoy.',
  '',
  'The observatory operations handbook states that vent field Sigma-9 is',
  'off-limits to drones during seismic alerts, and that all archived imagery',
  'is retained for seven years before rotation.',
].join('\n');

// ---------------------------------------------------------------------------
// Shared state and helpers
// ---------------------------------------------------------------------------

const state = {
  token: null,
  tenantId: null,
  kbId: null,
  dataSourceId: null,
  documentId: null,
  toolId: null,
  agentId: null,
  publicToken: null,
  /** LIFO stack of { label, fn } fixture deleters. */
  cleanups: [],
};

/** Per-step outcome rows for the final summary table. */
const results = [];

/** Thrown by a step to report SKIP instead of FAIL. */
class SkipStep extends Error {}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function truncate(text, max = 300) {
  const value = String(text ?? '');
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * JSON-aware fetch wrapper. `path` is joined onto the api/v1 prefix unless it
 * is already absolute. Pass `form` (FormData) for multipart requests.
 */
async function http(method, path, { token, body, form, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token) {
    requestHeaders.authorization = `Bearer ${token}`;
  }
  let payload;
  if (form !== undefined) {
    payload = form;
  } else if (body !== undefined) {
    requestHeaders['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const url = path.startsWith('http') ? path : `${BASE}${path}`;
  const response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: payload,
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body; callers inspect `text`.
  }
  return { status: response.status, json, text };
}

/**
 * POSTs a chat request and consumes the SSE response to completion.
 * Returns the parsed events (in arrival order), whether the [DONE] sentinel
 * was seen, and whether any data arrived after it.
 */
async function sseChat(path, { token, body, origin } = {}) {
  const headers = {
    'content-type': 'application/json',
    accept: 'text/event-stream',
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (origin) {
    headers.origin = origin;
  }
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SSE_TIMEOUT_MS),
  });
  if (response.status !== 200) {
    const text = await response.text();
    const error = new Error(
      `expected SSE 200, got ${response.status}: ${truncate(text)}`,
    );
    error.status = response.status;
    throw error;
  }
  const events = [];
  let doneSeen = false;
  let trailingData = false;
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith('data:')) {
        continue;
      }
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        doneSeen = true;
        continue;
      }
      if (doneSeen) {
        trailingData = true;
        continue;
      }
      events.push(JSON.parse(data));
    }
  }
  return { events, doneSeen, trailingData };
}

/**
 * Asserts the wire protocol for one chat turn:
 * message_start first, at least one token, message_complete as the final
 * event, then the [DONE] sentinel and nothing after it. Auxiliary events
 * (rag_sources, tool_call_*) may interleave between start and complete.
 */
function assertChatStream(stream, label) {
  const { events, doneSeen, trailingData } = stream;
  assert(doneSeen, `${label}: stream ended without the [DONE] sentinel`);
  assert(!trailingData, `${label}: data arrived after the [DONE] sentinel`);
  assert(events.length > 0, `${label}: stream contained no events`);
  const errorEvent = events.find((event) => event.type === 'error');
  assert(
    !errorEvent,
    `${label}: stream reported error ${errorEvent?.code}: ${errorEvent?.message}`,
  );
  assert(
    events[0].type === 'message_start',
    `${label}: first event was '${events[0].type}', expected 'message_start'`,
  );
  const tokenCount = events.filter((event) => event.type === 'token').length;
  assert(tokenCount >= 1, `${label}: expected at least one 'token' event`);
  const completeIndex = events.findIndex(
    (event) => event.type === 'message_complete',
  );
  assert(completeIndex !== -1, `${label}: missing 'message_complete' event`);
  assert(
    completeIndex === events.length - 1,
    `${label}: 'message_complete' must be the last event before [DONE] ` +
      `(found at ${completeIndex} of ${events.length - 1})`,
  );
  return { tokenCount, conversationId: events[0].conversationId };
}

/** Polls `probe` until it returns a value, failing after `deadlineMs`. */
async function pollUntil(label, probe, deadlineMs = POLL_DEADLINE_MS) {
  const deadline = Date.now() + deadlineMs;
  for (;;) {
    const value = await probe();
    if (value !== undefined) {
      return value;
    }
    if (Date.now() + POLL_INTERVAL_MS > deadline) {
      throw new Error(`${label} did not complete within ${deadlineMs / 1000}s`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

function onCleanup(label, fn) {
  state.cleanups.push({ label, fn });
}

/** Deletes fixtures in reverse creation order; failures are non-fatal. */
async function runCleanup() {
  const pending = state.cleanups.splice(0).reverse();
  for (const { label, fn } of pending) {
    try {
      const { status, text } = await fn();
      if (status === 200) {
        console.log(`  cleanup: deleted ${label}`);
      } else {
        console.warn(`  cleanup: could not delete ${label} (${status}): ${truncate(text, 120)}`);
      }
    } catch (error) {
      console.warn(`  cleanup: could not delete ${label}: ${error.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

const step1Health = async () => {
  const health = await http('GET', `${API_URL}/healthz`);
  assert(
    health.status === 200 && health.json?.status === 'ok',
    `GET /healthz answered ${health.status}: ${truncate(health.text)}`,
  );
  const ready = await http('GET', `${API_URL}/readyz`);
  assert(
    ready.status === 200 && ready.json?.status === 'ok',
    `GET /readyz answered ${ready.status}: ${truncate(ready.text)}`,
  );
  return `db=${ready.json.db} redis=${ready.json.redis} tenantPools=${ready.json.tenantPools}`;
};

const step2Auth = async () => {
  const status = await http('GET', '/setup/status');
  assert(
    status.status === 200,
    `GET /setup/status answered ${status.status}: ${truncate(status.text)}`,
  );
  if (status.json?.needsSetup === true) {
    const slug = `smoke-${RUN_SUFFIX}`;
    const setup = await http('POST', '/setup', {
      body: {
        adminName: 'Smoke Admin',
        email: 'smoke@example.com',
        password: E2E_PASSWORD,
        tenantName: 'Smoke Tenant',
        tenantSlug: slug,
      },
    });
    assert(
      setup.status === 201,
      `POST /setup answered ${setup.status}: ${truncate(setup.text)}`,
    );
    assert(setup.json?.accessToken, 'setup response missing accessToken');
    state.token = setup.json.accessToken;
    state.tenantId = setup.json.tenant.id;
    return `setup path (tenant ${slug})`;
  }
  const login = await http('POST', '/auth/login', {
    body: { email: E2E_EMAIL, password: E2E_PASSWORD },
  });
  assert(
    login.status === 200,
    `POST /auth/login answered ${login.status}: ${truncate(login.text)}`,
  );
  assert(login.json?.accessToken, 'login response missing accessToken');
  state.token = login.json.accessToken;
  state.tenantId = login.json.user.tenantId;
  return `login path (${E2E_EMAIL})`;
};

const step3TenantActive = async () => {
  const tenant = await pollUntil('tenant provisioning', async () => {
    const res = await http('GET', `/tenants/${state.tenantId}`, {
      token: state.token,
    });
    assert(
      res.status === 200,
      `GET /tenants/${state.tenantId} answered ${res.status}: ${truncate(res.text)}`,
    );
    const tenantStatus = res.json?.status;
    if (tenantStatus === 'active') {
      return res.json;
    }
    assert(
      tenantStatus === 'provisioning',
      `tenant reached terminal status '${tenantStatus}'`,
    );
    return undefined;
  });
  return `tenant ${tenant.slug ?? state.tenantId} active`;
};

const step4Ingestion = async () => {
  const kb = await http('POST', '/knowledge-bases', {
    token: state.token,
    body: {
      name: `Smoke KB ${RUN_SUFFIX}`,
      description: 'Temporary knowledge base created by the e2e smoke script.',
    },
  });
  assert(
    kb.status === 201,
    `POST /knowledge-bases answered ${kb.status}: ${truncate(kb.text)}`,
  );
  state.kbId = kb.json.id;
  onCleanup(`knowledge base ${state.kbId}`, () =>
    http('DELETE', `/knowledge-bases/${state.kbId}`, { token: state.token }),
  );

  const ds = await http('POST', `/knowledge-bases/${state.kbId}/data-sources`, {
    token: state.token,
    body: { name: `Smoke uploads ${RUN_SUFFIX}`, config: { type: 'upload' } },
  });
  assert(
    ds.status === 201,
    `POST data-sources answered ${ds.status}: ${truncate(ds.text)}`,
  );
  state.dataSourceId = ds.json.id;
  onCleanup(`data source ${state.dataSourceId}`, () =>
    http('DELETE', `/data-sources/${state.dataSourceId}`, { token: state.token }),
  );

  const form = new FormData();
  form.append(
    'files',
    new Blob([SMOKE_DOC_TEXT], { type: 'text/plain' }),
    `smoke-${RUN_SUFFIX}.txt`,
  );
  const upload = await http('POST', `/data-sources/${state.dataSourceId}/upload`, {
    token: state.token,
    form,
  });
  assert(
    upload.status === 201,
    `POST upload answered ${upload.status}: ${truncate(upload.text)}`,
  );
  assert(
    Array.isArray(upload.json?.documents) && upload.json.documents.length === 1,
    `upload accepted ${upload.json?.documents?.length ?? 0} documents, expected 1 ` +
      `(failed: ${JSON.stringify(upload.json?.failed ?? [])})`,
  );
  state.documentId = upload.json.documents[0].id;

  const document = await pollUntil('document ingestion', async () => {
    const res = await http('GET', `/documents/${state.documentId}`, {
      token: state.token,
    });
    assert(
      res.status === 200,
      `GET /documents/${state.documentId} answered ${res.status}: ${truncate(res.text)}`,
    );
    if (res.json.status === 'ready') {
      return res.json;
    }
    assert(
      res.json.status !== 'failed',
      `document ingestion failed: ${res.json.error ?? 'unknown error'}`,
    );
    return undefined;
  });
  assert(
    document.chunkCount > 0,
    `document is ready but chunkCount is ${document.chunkCount}`,
  );
  return `document ready, ${document.chunkCount} chunk(s)`;
};

const NETWORK_ERROR_RE =
  /dns lookup|getaddrinfo|enotfound|eai_again|econnrefused|econnreset|ehostunreach|enetunreach|etimedout|timed?\s?out|timeouterror|aborted|fetch failed|socket|network/i;

const step5Connector = async () => {
  const catalog = await http('GET', '/connectors', { token: state.token });
  assert(
    catalog.status === 200,
    `GET /connectors answered ${catalog.status}: ${truncate(catalog.text)}`,
  );
  assert(
    catalog.json.templates?.some((t) => t.slug === 'jsonplaceholder-todos'),
    'connector catalog is missing the jsonplaceholder-todos template',
  );

  const tool = await http('POST', '/connectors/jsonplaceholder-todos/instantiate', {
    token: state.token,
    body: {
      slug: 'jsonplaceholder-todos',
      name: `Smoke todo lookup ${RUN_SUFFIX}`,
      secrets: {},
    },
  });
  assert(
    tool.status === 201,
    `instantiate answered ${tool.status}: ${truncate(tool.text)}`,
  );
  state.toolId = tool.json.id;
  onCleanup(`tool ${state.toolId}`, () =>
    http('DELETE', `/tools/${state.toolId}`, { token: state.token }),
  );

  // The template declares `id` as a number field; string values are rejected
  // by the tool's input schema, so the arg travels as a number.
  const test = await http('POST', `/tools/${state.toolId}/test`, {
    token: state.token,
    body: { args: { id: 1 } },
  });
  assert(
    test.status === 200,
    `POST /tools/:id/test answered ${test.status}: ${truncate(test.text)}`,
  );
  const outcome = test.json;
  if (outcome.status === 0 && NETWORK_ERROR_RE.test(outcome.error ?? '')) {
    throw new SkipStep(
      `outbound network unavailable, connector execution not verified (${truncate(outcome.error, 120)})`,
    );
  }
  assert(
    outcome.status === 200,
    `upstream answered ${outcome.status}${outcome.error ? ` (${truncate(outcome.error, 160)})` : ''}`,
  );
  const payload = JSON.stringify(outcome.mappedResult ?? outcome.rawBody ?? '');
  assert(
    payload.includes('userId'),
    `tool response does not contain 'userId': ${truncate(payload, 160)}`,
  );
  return 'jsonplaceholder todo #1 fetched, userId present';
};

const step6AdminChat = async () => {
  const agent = await http('POST', '/agents', {
    token: state.token,
    body: {
      name: `Smoke Agent ${RUN_SUFFIX}`,
      description: 'Temporary agent created by the e2e smoke script.',
      systemPrompt: 'You answer questions about the Aurora Deep-Sea Observatory.',
      status: 'active',
      knowledgeBaseIds: [state.kbId],
    },
  });
  assert(
    agent.status === 201,
    `POST /agents answered ${agent.status}: ${truncate(agent.text)}`,
  );
  state.agentId = agent.json.id;
  onCleanup(`agent ${state.agentId}`, () =>
    http('DELETE', `/agents/${state.agentId}`, { token: state.token }),
  );

  const stream = await sseChat('/chat', {
    token: state.token,
    body: {
      agentId: state.agentId,
      message: 'How many survey drones does the Aurora Deep-Sea Observatory host?',
    },
  });
  const { tokenCount } = assertChatStream(stream, 'admin chat');
  return `SSE ok (${tokenCount} token event(s))`;
};

const step7Widget = async () => {
  const publish = await http('POST', `/agents/${state.agentId}/publish`, {
    token: state.token,
  });
  assert(
    publish.status === 200,
    `publish answered ${publish.status}: ${truncate(publish.text)}`,
  );
  state.publicToken = publish.json.publicToken;
  assert(
    typeof state.publicToken === 'string' && state.publicToken.startsWith('pub_'),
    'publish did not return a pub_ token',
  );

  const widget = await http('PATCH', `/agents/${state.agentId}/widget`, {
    token: state.token,
    body: { enabled: true, allowedOrigins: [WIDGET_ORIGIN] },
  });
  assert(
    widget.status === 200 && widget.json.enabled === true,
    `widget update answered ${widget.status}: ${truncate(widget.text)}`,
  );

  const config = await http('GET', '/public/widget/config', {
    token: state.publicToken,
    headers: { origin: WIDGET_ORIGIN },
  });
  assert(
    config.status === 200 && typeof config.json?.agentName === 'string',
    `public config answered ${config.status}: ${truncate(config.text)}`,
  );

  const stream = await sseChat('/public/chat', {
    token: state.publicToken,
    origin: WIDGET_ORIGIN,
    body: { message: 'When do the observatory maintenance windows run?' },
  });
  assertChatStream(stream, 'public chat');

  const forbidden = await http('POST', '/public/chat', {
    token: state.publicToken,
    headers: { origin: EVIL_ORIGIN },
    body: { message: 'This origin must be rejected.' },
  });
  assert(
    forbidden.status === 403,
    `disallowed origin answered ${forbidden.status}, expected 403: ${truncate(forbidden.text)}`,
  );

  const rotate = await http('POST', `/agents/${state.agentId}/rotate-token`, {
    token: state.token,
  });
  assert(
    rotate.status === 200 && rotate.json.publicToken?.startsWith('pub_'),
    `rotate-token answered ${rotate.status}: ${truncate(rotate.text)}`,
  );
  const oldToken = state.publicToken;
  state.publicToken = rotate.json.publicToken;

  const revoked = await http('GET', '/public/widget/config', {
    token: oldToken,
    headers: { origin: WIDGET_ORIGIN },
  });
  assert(
    revoked.status === 401,
    `revoked token answered ${revoked.status}, expected 401: ${truncate(revoked.text)}`,
  );
  return 'config + chat ok, bad origin 403, rotated token 401';
};

const STEPS = [
  ['1. liveness + readiness probes', step1Health],
  ['2. setup or login', step2Auth],
  ['3. tenant active', step3TenantActive],
  ['4. knowledge base ingestion', step4Ingestion],
  ['5. connector tool round trip', step5Connector],
  ['6. admin chat over SSE', step6AdminChat],
  ['7. widget publish + origin enforcement', step7Widget],
];

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function printSummary() {
  const nameWidth = Math.max(...results.map((row) => row.name.length), 4);
  const line = '-'.repeat(nameWidth + 42);
  console.log(`\n${line}`);
  console.log(`${'step'.padEnd(nameWidth)}  ${'result'.padEnd(8)}${'time'.padEnd(9)}note`);
  console.log(line);
  for (const row of results) {
    const time = row.ms === null ? '-' : `${row.ms}ms`;
    console.log(
      `${row.name.padEnd(nameWidth)}  ${row.status.padEnd(8)}${time.padEnd(9)}${truncate(row.note, 100)}`,
    );
  }
  console.log(line);
}

async function main() {
  if (typeof fetch !== 'function' || typeof FormData !== 'function') {
    console.error('This script requires Node 22 or newer (built-in fetch).');
    process.exit(1);
  }
  console.log(`Forge e2e smoke — ${API_URL} (run ${RUN_SUFFIX})\n`);

  let failed = false;
  for (const [name, fn] of STEPS) {
    if (failed) {
      results.push({ name, status: 'NOT RUN', ms: null, note: 'skipped after earlier failure' });
      continue;
    }
    const startedAt = Date.now();
    try {
      const note = await fn();
      results.push({
        name,
        status: 'PASS',
        ms: Date.now() - startedAt,
        note: typeof note === 'string' ? note : '',
      });
      console.log(`PASS  ${name} — ${typeof note === 'string' ? note : 'ok'}`);
    } catch (error) {
      if (error instanceof SkipStep) {
        results.push({
          name,
          status: 'SKIP',
          ms: Date.now() - startedAt,
          note: error.message,
        });
        console.warn(`SKIP  ${name} — WARNING: ${error.message}`);
        continue;
      }
      results.push({
        name,
        status: 'FAIL',
        ms: Date.now() - startedAt,
        note: error.message,
      });
      console.error(`FAIL  ${name} — ${error.message}`);
      failed = true;
    }
  }

  if (state.cleanups.length > 0) {
    console.log('\ncleaning up fixtures:');
    await runCleanup();
  }
  printSummary();
  process.exit(failed ? 1 : 0);
}

main().catch(async (error) => {
  console.error(`unexpected error: ${error.stack ?? error.message}`);
  try {
    await runCleanup();
  } catch {
    // Best effort only.
  }
  process.exit(1);
});
