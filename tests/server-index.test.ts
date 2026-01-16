import assert from "node:assert/strict";
import http from "http";
import type { NextServer } from "next";
import { autoStart, createServer, startServer } from "../server/index";
import { resetServerState } from "./helpers";

resetServerState();

const appStub = {
  prepare: async () => undefined,
  getRequestHandler: () => (_req: http.IncomingMessage, res: http.ServerResponse) => {
    res.statusCode = 200;
    res.end("ok");
  },
} as unknown as NextServer;

let connectionHandler: ((socket: unknown) => void) | null = null;
const ioFactory = () =>
  ({
    on: (event: string, handler: (socket: unknown) => void) => {
      if (event === "connection") {
        connectionHandler = handler;
      }
    },
  }) as any;

const run = async () => {
  const { server } = await createServer({ app: appStub, ioFactory });
  assert.ok(server.listening === false, "createServer does not auto-listen");
  assert.ok(connectionHandler, "createServer registers connection handler");
  connectionHandler?.({ on: () => undefined } as any);
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });

  const { server: defaultServer, io: defaultIo } = await createServer({ app: appStub });
  await new Promise<void>((resolve) => {
    defaultServer.listen(0, () => resolve());
  });
  const address = defaultServer.address();
  if (address && typeof address === "object") {
    await new Promise<void>((resolve) => {
      http.get(`http://localhost:${address.port}`, () => resolve());
    });
  }
  defaultIo.close();
  await new Promise<void>((resolve) => {
    defaultServer.close(() => resolve());
  });

  let autoStarted = false;
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  autoStart(async () => {
    autoStarted = true;
    return server;
  });
  process.env.NODE_ENV = originalEnv;
  assert.equal(autoStarted, true, "autoStart triggers when not in test");

  let skipped = false;
  process.env.NODE_ENV = "test";
  autoStart(async () => {
    skipped = true;
    return server;
  });
  process.env.NODE_ENV = originalEnv;
  assert.equal(skipped, false, "autoStart skips in test env");

  const listeningServer = await startServer(0, { app: appStub, ioFactory });
  assert.ok(listeningServer.listening, "startServer listens on a port");
  await new Promise<void>((resolve) => {
    listeningServer.close(() => resolve());
  });
};

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
