"use client";

import { getMyWithdrawPinStatus, setMyWithdrawPin } from "@/actions/withdrawPinActions";
import clsx from "clsx";
import { KeyRound, LockKeyhole, ShieldCheck, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "react-toastify";

/**
 * Withdrawal PIN popup shared by the customer cash-out page and the staff
 * payment-request forms.
 *
 *  mode="set"    — first withdrawal: "Set your withdrawal PIN" (enter + confirm)
 *  mode="verify" — every later withdrawal: enter the PIN (masked)
 *
 * The PIN only travels to the server inside the submit call; it is never kept
 * after the popup closes.
 */

export type WithdrawPinMode = "set" | "verify";

export type WithdrawActionResult = {
  success: boolean;
  message?: string;
  /** Set by the server when the failure was PIN-related (keep the popup open). */
  pinError?: string;
  [key: string]: unknown;
};

const PIN_REGEX = /^\d{4,6}$/;

const inputCls =
  "w-full h-12 rounded-md border border-[#d9e2f0] bg-white text-center text-[22px] tracking-[0.5em] font-extrabold text-[#16213a] placeholder:tracking-normal placeholder:text-[14px] placeholder:font-medium placeholder:text-[#9aa4b8] outline-none focus:border-[#1f7cf0] focus:ring-1 focus:ring-[#1f7cf0]";

export default function WithdrawPinPopup({
  mode,
  name,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  mode: WithdrawPinMode;
  name?: string | null;
  busy?: boolean;
  error?: string | null;
  onSubmit: (pin: string, confirmPin?: string) => void;
  onClose: () => void;
}) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  const isSet = mode === "set";
  const canSubmit = PIN_REGEX.test(pin) && (!isSet || confirmPin.length >= 4) && !busy;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!PIN_REGEX.test(pin)) return toast.error("PIN অবশ্যই ৪ থেকে ৬ সংখ্যার হতে হবে।");
    if (isSet && pin !== confirmPin) return toast.error("দুটি PIN মিলছে না। আবার চেষ্টা করুন।");
    onSubmit(pin, isSet ? confirmPin : undefined);
  };

  return (
    <div className="fixed inset-0 z-[95] bg-[#0b3d91]/30 backdrop-blur-[2px] flex items-center justify-center p-3" onClick={busy ? undefined : onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[400px] rounded-md bg-white border border-[#dfe6f2] px-4 pt-5 pb-4 flex flex-col items-center gap-3 text-center shadow-[0_20px_50px_rgba(11,61,145,0.25)]"
      >
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="absolute top-2 right-2 size-8 rounded-md text-[#5b6784] flex items-center justify-center disabled:opacity-40">
          <X size={18} />
        </button>

        <div className="relative size-24 flex items-center justify-center">
          <span className={clsx("absolute inset-0 rounded-full", isSet ? "bg-[#e9f9ef]" : "bg-[#eef4fd]")} />
          <span className={clsx("relative size-16 rounded-full bg-white border-[4px] flex items-center justify-center", isSet ? "border-[#1a9c4b] text-[#1a9c4b]" : "border-[#1f7cf0] text-[#1f7cf0]")}>
            {isSet ? <ShieldCheck size={30} strokeWidth={2.4} /> : <LockKeyhole size={30} strokeWidth={2.4} />}
          </span>
        </div>

        <h3 className="text-[19px] font-extrabold text-[#0b2a66]">
          {isSet ? "উইথড্র PIN সেট করুন" : "উইথড্র PIN দিন"}
        </h3>

        <p className={clsx("w-full rounded-md border p-3 text-[13px] leading-relaxed text-[#3d4a63]", isSet ? "bg-[#f3fbf6] border-[#cdebd8]" : "bg-[#eef4fd] border-[#dfe8f7]")}>
          {isSet ? (
            <>
              প্রিয় <b className="text-[#16213a]">{name || "ব্যবহারকারী"}</b>, আপনার টাকার সুরক্ষার জন্য প্রথমবার উত্তোলনের আগে একটি <b>৪–৬ সংখ্যার PIN</b> সেট করুন। এরপর প্রতিবার উত্তোলনে এই PIN লাগবে। PIN কাউকে জানাবেন না।
            </>
          ) : (
            <>উত্তোলন সম্পন্ন করতে আপনার <b>উইথড্র PIN</b> দিন। PIN ছাড়া উত্তোলন করা যাবে না।</>
          )}
        </p>

        <label className="w-full flex flex-col gap-1 text-left">
          <span className="text-[12.5px] font-bold text-[#3d4a63] inline-flex items-center gap-1.5"><KeyRound size={14} />{isSet ? "নতুন PIN" : "PIN"}</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete={isSet ? "new-password" : "current-password"}
            pattern="\d{4,6}"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(digits(e.target.value))}
            placeholder="৪–৬ সংখ্যার PIN"
            autoFocus
            disabled={busy}
            className={inputCls}
          />
        </label>

        {isSet && (
          <label className="w-full flex flex-col gap-1 text-left">
            <span className="text-[12.5px] font-bold text-[#3d4a63] inline-flex items-center gap-1.5"><KeyRound size={14} />PIN নিশ্চিত করুন</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{4,6}"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(digits(e.target.value))}
              placeholder="আবার PIN লিখুন"
              disabled={busy}
              className={clsx(inputCls, confirmPin && pin !== confirmPin && "border-[#e0243f] focus:border-[#e0243f] focus:ring-[#e0243f]")}
            />
          </label>
        )}

        {error && (
          <p className="w-full rounded-md bg-[#fff1f3] border border-[#f7c5cf] px-3 py-2 text-[12.5px] font-semibold text-[#b3142f] text-left">{error}</p>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className={clsx(
            "w-full h-11 rounded-md text-white text-[14px] font-extrabold transition-all active:scale-[0.98] disabled:opacity-50",
            isSet ? "bg-[linear-gradient(90deg,#1a9c4b,#0f7a38)]" : "bg-[linear-gradient(90deg,#1f7cf0,#0b3d91)]",
          )}
        >
          {busy ? "অপেক্ষা করুন..." : isSet ? "PIN সেট করে উত্তোলন করুন" : "নিশ্চিত করুন"}
        </button>

        {!isSet && (
          <span className="text-[11.5px] text-[#5b6784] font-medium">PIN ভুলে গেলে অফিস/অ্যাডমিনের সাথে যোগাযোগ করুন।</span>
        )}
      </form>
    </div>
  );
}

/**
 * Gate a withdrawal submit behind the PIN popup.
 *
 *   const { requirePin, pinPopup } = useWithdrawPinGate(name);
 *   requirePin((pin) => requestPayment(formDataWithPin(pin)), onDone);
 *
 * - No PIN yet  -> "set" popup; on save the PIN is stored, then the same PIN
 *                  is used to run the withdrawal immediately.
 * - PIN exists  -> "verify" popup; wrong PIN keeps the popup open with the
 *                  server's Bangla message.
 * `pinPopup` must be rendered by the caller.
 */
export function useWithdrawPinGate(name?: string | null) {
  const [mode, setMode] = useState<WithdrawPinMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef<{
    run: (pin: string) => Promise<WithdrawActionResult>;
    onDone?: (res: WithdrawActionResult) => void;
  } | null>(null);

  const close = useCallback(() => {
    setMode(null);
    setError(null);
    setBusy(false);
    pendingRef.current = null;
  }, []);

  const requirePin = useCallback(
    async (run: (pin: string) => Promise<WithdrawActionResult>, onDone?: (res: WithdrawActionResult) => void) => {
      pendingRef.current = { run, onDone };
      setError(null);
      setBusy(true);
      const status = await getMyWithdrawPinStatus();
      setBusy(false);
      if (!status.success) {
        pendingRef.current = null;
        toast.error(status.message || "PIN স্ট্যাটাস জানা যায়নি");
        return;
      }
      if (status.lockedUntil) {
        const mins = Math.max(1, Math.ceil((new Date(status.lockedUntil).getTime() - Date.now()) / 60000));
        pendingRef.current = null;
        toast.error(`অনেকবার ভুল PIN দেওয়ার কারণে উত্তোলন সাময়িকভাবে বন্ধ। ${mins} মিনিট পর আবার চেষ্টা করুন।`);
        return;
      }
      setMode(status.hasPin ? "verify" : "set");
    },
    [],
  );

  const handleSubmit = useCallback(
    async (pin: string, confirmPin?: string) => {
      const pending = pendingRef.current;
      if (!pending) return close();
      setBusy(true);
      setError(null);
      try {
        if (mode === "set") {
          const setRes = await setMyWithdrawPin({ pin, confirmPin: confirmPin ?? "" });
          if (!setRes.success) {
            setError(setRes.message || "PIN সেট করা যায়নি");
            // Someone already set one in the meantime -> switch to verify.
            if ((setRes as { code?: string }).code === "already_set") setMode("verify");
            return;
          }
          toast.success(setRes.message);
        }
        const res = await pending.run(pin);
        if (!res.success && res.pinError) {
          setError(res.message || "PIN সঠিক নয়");
          return; // keep the popup open for another try
        }
        close();
        pending.onDone?.(res);
      } finally {
        setBusy(false);
      }
    },
    [mode, close],
  );

  const pinPopup = mode ? (
    <WithdrawPinPopup mode={mode} name={name} busy={busy} error={error} onSubmit={handleSubmit} onClose={close} />
  ) : null;

  return { requirePin, pinPopup, pinBusy: busy };
}
