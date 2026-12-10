const form = document.querySelector('form');
const status = document.querySelector('#status');
const button = form.querySelector('button');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.hidden = false;
  status.textContent = 'Sending your request…';

  try {
    const response = await fetch(form.action, {
      method: 'POST',
      credentials: 'omit',
      body: new URLSearchParams(new FormData(form)),
    });
    const result = await response.json();
    if (!response.ok) {
      status.textContent = result.error;
      return;
    }
    form.reset();
    status.textContent = 'Request received.';
  } catch {
    status.textContent = 'Your request could not be sent. Try again in a moment.';
  } finally {
    button.disabled = false;
  }
});
