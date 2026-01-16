import http from "http";
import { Server as IOServer } from "socket.io";
import next from "next";
import { loadDictionary } from "./state";
import { registerSocketHandlers } from "./handlers";

type NextApp = ReturnType<typeof next>;

type CreateServerOptions = {
  app?: NextApp;
  ioFactory?: (server: http.Server) => IOServer;
};

export const createServer = async (
  options: CreateServerOptions = {},
) => {
  const app =
    options.app ?? next({ dev: process.env.NODE_ENV !== "production" });
  const handle = app.getRequestHandler();

  loadDictionary();
  await app.prepare();

  const server = http.createServer((req, res) => {
    handle(req, res);
  });

  const io =
    options.ioFactory?.(server) ??
    new IOServer(server, {
      cors: { origin: "*", methods: ["GET", "POST"] },
    });

  io.on("connection", (socket) => {
    registerSocketHandlers(io, socket);
  });

  return { app, server, io };
};

export const startServer = async (
  port?: number,
  options?: CreateServerOptions,
) => {
  const { server } = await createServer(options);
  const resolvedPort = port ?? (Number(process.env.PORT) || 3000);
  await new Promise<void>((resolve) => {
    server.listen(resolvedPort, () => {
      console.log(`> Ready on http://localhost:${resolvedPort}`);
      resolve();
    });
  });
  return server;
};

export const autoStart = (start: () => Promise<http.Server> = startServer) => {
  if (process.env.NODE_ENV !== "test") {
    start();
  }
};

autoStart();
