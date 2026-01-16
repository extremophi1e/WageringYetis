import { AnimatePresence, motion } from "framer-motion";

type ConfirmModalProps = {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
};

const ConfirmModal = ({
  isOpen,
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}: ConfirmModalProps) => (
  <AnimatePresence>
    {isOpen && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
      >
        <motion.div
          initial={{ y: 20, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 10, opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-md rounded-3xl border border-[#5a3d20]/40 bg-[#fdf5e6] p-6 text-[#2b1c0f] shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
        >
          <div className="text-xs uppercase tracking-[0.2em] text-[#7b3b1a]">
            Confirmation
          </div>
          <div className="mt-3 text-xl font-semibold">{title}</div>
          <p className="mt-2 text-sm text-[#3b2a12]">{message}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <motion.button
              type="button"
              onClick={onCancel}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="rounded-full border border-[#5a3d20]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
            >
              Cancel
            </motion.button>
            <motion.button
              type="button"
              onClick={onConfirm}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="rounded-full bg-[#7b3b1a] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#fff2d6] shadow-[0_2px_0_#5a3d20]"
            >
              {confirmLabel}
            </motion.button>
          </div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

export default ConfirmModal;
