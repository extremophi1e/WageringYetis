import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { io, Socket } from "socket.io-client";
import type { ClientState } from "@/shared/types";

type UseGameSocketResult = {
  socket: Socket | null;
  connected: boolean;
  clientState: ClientState | null;
  commitError: string | null;
  lastKnownWords: Record<string, string[]>;
  createdRoomCode: string | null;
  setCommitError: (message: string | null) => void;
  clearLastKnownWords: () => void;
  createRoom: (name: string, code?: string) => void;
  joinRoom: (code: string, name: string) => void;
  quickplay: (name: string) => void;
  rename: (name: string) => void;
  startGame: () => void;
  drawTile: (type: "vowel" | "consonant") => void;
  redrawTile: () => void;
  commitWords: (words: string[]) => void;
  giveUp: () => void;
  leaveRoom: () => void;
};

const getPlayerToken = (cacheRef: MutableRefObject<string | null>) => {
  if (cacheRef.current) {
    return cacheRef.current;
  }
  if (typeof window === "undefined") {
    return null;
  }
  const storageKey = "yetis-player-token";
  let token = window.localStorage.getItem(storageKey);
  if (!token) {
    const fallback = Math.random().toString(36).slice(2);
    token =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `player-${fallback}`;
    window.localStorage.setItem(storageKey, token);
  }
  cacheRef.current = token;
  return token;
};

const useGameSocket = (): UseGameSocketResult => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [clientState, setClientState] = useState<ClientState | null>(null);
  const [connected, setConnected] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [lastKnownWords, setLastKnownWords] = useState<
    Record<string, string[]>
  >({});
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;

  useEffect(() => {
    const nextSocket = socketUrl ? io(socketUrl) : io();
    setSocket(nextSocket);

    nextSocket.on("connect", () => {
      setConnected(true);
      const token = getPlayerToken(tokenRef);
      if (token) {
        nextSocket.emit("player:reconnect", { token });
      }
    });

    nextSocket.on("disconnect", () => {
      setConnected(false);
    });

    nextSocket.on("state:update", (state: ClientState) => {
      setClientState(state);
      setCommitError(null);
      setLastKnownWords((prev) => {
        const next = { ...prev };
        state.room.players.forEach((player) => {
          if (player.lastCommitWords.length > 0) {
            next[player.id] = player.lastCommitWords;
          }
        });
        return next;
      });
    });

    nextSocket.on("room:created", ({ code }: { code: string }) => {
      setCreatedRoomCode(code);
    });

    nextSocket.on("room:error", ({ message }: { message: string }) => {
      setCommitError(message);
    });

    return () => {
      nextSocket.disconnect();
    };
  }, []);

  const createRoom = (name: string, code?: string) => {
    if (!socket) {
      return;
    }
    const token = getPlayerToken(tokenRef);
    socket.emit("room:create", { name, code, token });
  };

  const joinRoom = (code: string, name: string) => {
    if (!socket) {
      return;
    }
    const token = getPlayerToken(tokenRef);
    socket.emit("room:join", { code, name, token });
  };

  const quickplay = (name: string) => {
    if (!socket) {
      return;
    }
    const token = getPlayerToken(tokenRef);
    socket.emit("room:quickplay", { name, token });
  };

  const rename = (name: string) => {
    if (!socket) {
      return;
    }
    socket.emit("room:rename", { name });
  };

  const startGame = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:start");
  };

  const drawTile = (type: "vowel" | "consonant") => {
    if (!socket) {
      return;
    }
    socket.emit("game:draw", { type });
  };

  const redrawTile = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:redraw");
  };

  const commitWords = (words: string[]) => {
    if (!socket) {
      return;
    }
    socket.emit("game:commit", { words });
  };

  const giveUp = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:giveup");
  };

  const leaveRoom = () => {
    if (!socket) {
      return;
    }
    socket.emit("room:leave");
    setClientState(null);
    setCommitError(null);
    setLastKnownWords({});
  };

  const clearLastKnownWords = () => setLastKnownWords({});

  return {
    socket,
    connected,
    clientState,
    commitError,
    lastKnownWords,
    createdRoomCode,
    setCommitError,
    clearLastKnownWords,
    createRoom,
    joinRoom,
    quickplay,
    rename,
    startGame,
    drawTile,
    redrawTile,
    commitWords,
    giveUp,
    leaveRoom,
  };
};

export default useGameSocket;
