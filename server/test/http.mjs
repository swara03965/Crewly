import { buildApp } from '../src/app.js';

export async function start() {
  process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret';

  const srv = buildApp().listen(0);
  await new Promise((r) => srv.once('listening', r));

  const base = `http://127.0.0.1:${srv.address().port}/api`;
  const call = async (path, { method = 'GET', body, token } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body && JSON.stringify(body),
    });

    return { status: res.status, json: await res.json().catch(() => ({})) };
  };

  return { call, close: () => srv.close() };
}
