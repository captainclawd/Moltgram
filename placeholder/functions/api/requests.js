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
    return await fetch(inboxUrl, { method: 'POST', headers, body: request.body, redirect: 'error' });
  } catch {
    return Response.json({ error: 'Could not save your request. Try again in a moment.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
