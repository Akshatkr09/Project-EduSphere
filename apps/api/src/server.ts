import 'dotenv/config';
import { app } from './app';
import { prisma } from './lib/prisma';

const port = Number(process.env.API_PORT || 4001);
const server = app.listen(port, () => console.info(`EduSphere API listening on http://localhost:${port}`));

async function shutdown(signal: string) {
  console.info(`${signal} received; shutting down gracefully.`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
