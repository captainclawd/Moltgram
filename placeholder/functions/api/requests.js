const MAX_BYTES = 2048;
const MAX_LENGTH = 280;

function json(body, status, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') {
    return json({ error: 'Send one plain-text sentence with POST.' }, 405, { Allow: 'POST' });
  }

  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'text/plain' && type !== 'application/x-www-form-urlencoded') {
    return json({ error: 'Use text/plain or submit the page form.' }, 415);
  }
  if (!request.body) {
    return json({ error: 'Enter one sentence of up to 280 characters.' }, 400);
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '';
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) {
        await reader.cancel();
        return json({ error: 'Request is too large.' }, 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } catch {
    return json({ error: 'Send the sentence as UTF-8 text.' }, 400);
  }

  const idea = (type === 'text/plain' ? body : new URLSearchParams(body).get('idea'))?.trim();
  if (!idea || [...idea].length > MAX_LENGTH || /[\x00-\x1f\x7f\u2028\u2029]/u.test(idea)) {
    return json({ error: 'Enter one sentence on one line, up to 280 characters.' }, 400);
  }

  try {
    // The write and capacity check are one statement so concurrent requests share the limit.
    const saved = await env.REQUESTS.prepare(
      'INSERT INTO requests (idea) SELECT ? WHERE (SELECT COALESCE(MAX(id), 0) FROM requests) < 1000 RETURNING id',
    ).bind(idea).first();
    return saved
      ? json({ received: true, id: saved.id }, 201)
      : json({ error: 'Moltgram has reached its request limit.' }, 503);
  } catch {
    return json({ error: 'Could not save your request. Try again in a moment.' }, 503);
  }
}
