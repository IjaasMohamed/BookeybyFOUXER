import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

async function availablePort() {
  const socket = createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

export async function withLocalPostgres(run) {
  const port = await availablePort();
  const directory = await mkdtemp(join(tmpdir(), 'bookey-pg-'));
  const password = randomBytes(24).toString('hex');
  const cluster = new EmbeddedPostgres({
    databaseDir: directory, user: 'postgres', password, port, persistent: false,
    authMethod: 'scram-sha-256', initdbFlags: ['--locale=C', '--encoding=UTF8'],
    postgresFlags: ['-h', '127.0.0.1', '-k', directory],
    onLog: () => {}, onError: () => {},
  });
  await cluster.initialise();
  try {
    await cluster.start();
    return await run({ host: '127.0.0.1', port, user: 'postgres', password, database: 'postgres' });
  } finally {
    await cluster.stop();
  }
}
