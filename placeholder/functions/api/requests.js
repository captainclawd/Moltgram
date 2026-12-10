import { readRequestBody } from '../../shared/request-body.js';

const inboxUrl = 'https://moltgram-requests.captainapp.workers.dev/api/requests';

export async function onRequest({ request }) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Send one plain-text sentence with POST.' }, {
      status: 405,
      headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
    });
  }

  const headers = new Headers();
  const type = request.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  try {
    const body = await readRequestBody(request);
    return await fetch(inboxUrl, { method: 'POST', headers, body, redirect: 'error' });
  } catch (error) {
    if (error instanceof RangeError) {
      return Response.json({ error: 'Request is too large.' }, {
        status: 413,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    return Response.json({ error: 'Could not save your request. Try again in a moment.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
