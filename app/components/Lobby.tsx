import { motion } from "framer-motion";

type LobbyProps = {
  nameInput: string;
  roomCodeInput: string;
  onNameChange: (value: string) => void;
  onRoomCodeChange: (value: string) => void;
  onCreateRoom: () => void;
  onQuickplay: () => void;
  onJoinRoom: () => void;
  commitError: string | null;
};

const Lobby = ({
  nameInput,
  roomCodeInput,
  onNameChange,
  onRoomCodeChange,
  onCreateRoom,
  onQuickplay,
  onJoinRoom,
  commitError,
}: LobbyProps) => (
  <div className="mt-6 grid gap-4 rounded-2xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
          Your name
        </div>
        <input
          type="text"
          value={nameInput}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="Enter your name"
          className="mt-2 w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
        />
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
          Room code
        </div>
        <input
          type="text"
          value={roomCodeInput}
          onChange={(event) => onRoomCodeChange(event.target.value.toUpperCase())}
          placeholder="ABCD"
          className="mt-2 w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
        />
      </div>
    </div>
    <div className="flex flex-wrap gap-3">
      <motion.button
        type="button"
        onClick={onQuickplay}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        className="rounded-full bg-[#2b1c0f] px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20]"
      >
        Quickplay
      </motion.button>
      <motion.button
        type="button"
        onClick={onCreateRoom}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        className="rounded-full border border-[#5a3d20]/40 bg-white px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
      >
        Create room
      </motion.button>
      <motion.button
        type="button"
        onClick={onJoinRoom}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        className="rounded-full border border-[#5a3d20]/40 bg-white px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
      >
        Join room
      </motion.button>
    </div>
    {commitError && (
      <div className="rounded-xl border border-[#b45a2a]/40 bg-[#ffe7c8] px-4 py-2 text-sm text-[#7b3b1a]">
        {commitError}
      </div>
    )}
  </div>
);

export default Lobby;
