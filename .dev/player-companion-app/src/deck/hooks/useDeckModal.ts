import { useEffect, useRef } from "react";
import { CCLib } from "../CCLib";

/** Keep the card visible until its flip and flash finish, then enter the modal top layer. */
export function useDeckModal(sourceSlot?: number) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    let cancelled = false;
    void (async () => {
      await CCLib.WaitForMotion();
      if (cancelled) return;
      if (sourceSlot) await CCLib.FlashCard(sourceSlot);
      if (!cancelled && element?.isConnected) element.showModal();
    })();
    return () => {
      cancelled = true;
      element?.close();
    };
  }, [sourceSlot]);
  return dialog;
}
