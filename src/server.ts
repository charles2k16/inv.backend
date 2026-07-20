import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { buildSchema } from './graphql/buildSchema.js';
import { createContext } from './graphql/context.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';

async function main() {
  const app = express();
  const httpServer = http.createServer(app);
  const schema = buildSchema();

  const apollo = new ApolloServer({
    schema,
    plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
  });
  await apollo.start();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  // Coarse per-IP limiter on the whole endpoint (Phase 2 §5's edge-level
  // protection). Finer, per-mutation limits specifically on login/OTP
  // (Phase 4 §6.2) belong in an Apollo plugin that inspects the operation
  // name before execution — not yet wired into this scaffold.
  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 });

  app.use('/graphql', apiLimiter, expressMiddleware(apollo, { context: createContext }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  await new Promise<void>((resolve) => httpServer.listen({ port: env.PORT }, resolve));
  logger.info(`API ready at http://localhost:${env.PORT}/graphql`);
}

main().catch((err) => {
  logger.error(err, 'Fatal error during startup');
  process.exit(1);
});
