import { buildApp } from '../src/app.js';

export async function start() {
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';

  const srv = buildApp().listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    srv.once('listening', resolve);
    srv.once('error', reject);
  });

  const base = `http://127.0.0.1:${srv.address().port}/api`;
  const call = async (path, { method = 'GET', body, token, headers = {} } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body && JSON.stringify(body),
    });

    return { status: res.status, json: await res.json().catch(() => ({})) };
  };

  return { call, close: () => new Promise((resolve, reject) => srv.close((err) => err ? reject(err) : resolve())) };
}
