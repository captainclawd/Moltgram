import { DurableObject } from 'cloudflare:workers';
import { submit } from './submit.js';

export class RequestInbox extends DurableObject {
  constructor(context, env) {
    super(context, env);
    this.sql = context.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY,
      idea TEXT NOT NULL CHECK (length(idea) BETWEEN 1 AND 280),
      received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT`);
  }

  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });

    // One statement makes the capacity check atomic across concurrent submissions.
    const [saved] = this.sql.exec(
      'INSERT INTO requests (idea) SELECT ? WHERE (SELECT COALESCE(MAX(id), 0) FROM requests) < 1000 RETURNING id',
      await request.text(),
    ).toArray();
    const headers = { 'Cache-Control': 'no-store' };
    return saved
      ? Response.json({ received: true, id: saved.id }, { status: 201, headers })
      : Response.json({ error: 'Moltgram has reached its request limit.' }, { status: 503, headers });
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/requests') {
      return new Response(null, { status: 404 });
    }
    const response = await submit(request, env);
    const origin = request.headers.get('Origin') ?? '';
    if (!/^https:\/\/(?:[a-z0-9-]+\.)?moltgram\.pages\.dev$/.test(origin)) return response;

    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', origin);
    headers.append('Vary', 'Origin');
    return new Response(response.body, { status: response.status, headers });
  },
};
