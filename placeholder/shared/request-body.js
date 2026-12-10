export async function readRequestBody(request) {
  if (!request.body) return new Uint8Array();

  const buffer = new Uint8Array(4096);
  const reader = request.body.getReader();
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return buffer.subarray(0, length);
    if (length + value.byteLength > buffer.byteLength) {
      await reader.cancel();
      throw new RangeError('Request is too large.');
    }
    buffer.set(value, length);
    length += value.byteLength;
  }
}
