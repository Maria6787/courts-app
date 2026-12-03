"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Check,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  Smartphone,
} from "lucide-react";
import { formatIDR } from "@/lib/format";
import type { PaymentMethod } from "@/lib/types";

const METHODS: {
  key: PaymentMethod;
  label: string;
  desc: string;
  icon: typeof CreditCard;
}[] = [
  {
    key: "CARD",
    label: "Credit / Debit Card",
    desc: "Visa, Mastercard, JCB",
    icon: CreditCard,
  },
  {
    key: "BANK_TRANSFER",
    label: "Bank Transfer (Virtual Account)",
    desc: "BCA, Mandiri, BNI",
    icon: Banknote,
  },
  {
    key: "EWALLET",
    label: "E-Wallet",
    desc: "GoPay, OVO, DANA",
    icon: Smartphone,
  },
];

const BANKS = ["BCA", "Mandiri", "BNI"];
const WALLETS = ["GoPay", "OVO", "DANA"];

const METHOD_LABEL: Record<PaymentMethod, string> = {
  CARD: "Credit / Debit Card",
  BANK_TRANSFER: "Bank Transfer",
  EWALLET: "E-Wallet",
};

export { METHOD_LABEL };

interface Props {
  /** Amount to be paid now (deposit for bookings, full total for orders). */
  amount: number;
  disabled?: boolean;
  /** Called once the simulated payment is confirmed. */
  onPaid: (method: PaymentMethod) => void | Promise<void>;
}

export function PaymentMethods({ amount, disabled, onPaid }: Props) {
  const [method, setMethod] = useState<PaymentMethod>("CARD");

  return (
    <div>
      {/* Method picker */}
      <div className="mb-5 grid gap-2 sm:grid-cols-3">
        {METHODS.map((m) => {
          const active = method === m.key;
          const Icon = m.icon;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setMethod(m.key)}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition ${
                active
                  ? "border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30"
                  : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${active ? "text-brand-600 dark:text-brand-400" : "text-slate-500"}`}
              />
              <span className="text-sm font-semibold leading-tight">
                {m.label}
              </span>
              <span className="text-xs text-slate-400">{m.desc}</span>
            </button>
          );
        })}
      </div>

      {method === "CARD" && (
        <CardForm
          amount={amount}
          disabled={disabled}
          onPaid={() => onPaid("CARD")}
        />
      )}
      {method === "BANK_TRANSFER" && (
        <BankTransferFlow
          amount={amount}
          disabled={disabled}
          onPaid={() => onPaid("BANK_TRANSFER")}
        />
      )}
      {method === "EWALLET" && (
        <EwalletFlow
          amount={amount}
          disabled={disabled}
          onPaid={() => onPaid("EWALLET")}
        />
      )}

      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
        <Lock className="h-3.5 w-3.5" />
        Simulated payment — no real money is charged.
      </p>
    </div>
  );
}

// ── Card ────────────────────────────────────────────────────────────────────
function CardForm({
  amount,
  disabled,
  onPaid,
}: {
  amount: number;
  disabled?: boolean;
  onPaid: () => void;
}) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [processing, setProcessing] = useState(false);

  const onNumber = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 16);
    setNumber(d.replace(/(.{4})/g, "$1 ").trim());
  };
  const onExpiry = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 4);
    setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  };

  const valid =
    name.trim() &&
    number.replace(/\s/g, "").length === 16 &&
    expiry.length === 5 &&
    cvc.length >= 3;

  const pay = () => {
    setProcessing(true);
    setTimeout(() => onPaid(), 1600); // simulate gateway
  };

  const brand = number.startsWith("4")
    ? "VISA"
    : number.startsWith("5")
      ? "Mastercard"
      : "Card";

  return (
    <div className="space-y-4">
      {/* Card visual */}
      <div className="brand-gradient relative h-44 w-full overflow-hidden rounded-2xl p-5 text-white shadow-lg">
        <div className="absolute right-5 top-5 text-sm font-bold opacity-90">
          {brand}
        </div>
        <div className="mt-6 h-8 w-12 rounded-md bg-white/30" />
        <div className="mt-4 font-mono text-lg tracking-widest">
          {number || "•••• •••• •••• ••••"}
        </div>
        <div className="mt-4 flex justify-between text-xs uppercase">
          <span>{name || "CARDHOLDER NAME"}</span>
          <span>{expiry || "MM/YY"}</span>
        </div>
      </div>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name on card"
        className="w-full rounded-xl border border-slate-300 bg-white/70 px-4 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900/70"
      />
      <input
        value={number}
        onChange={(e) => onNumber(e.target.value)}
        inputMode="numeric"
        placeholder="4242 4242 4242 4242"
        className="w-full rounded-xl border border-slate-300 bg-white/70 px-4 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900/70"
      />
      <div className="flex gap-4">
        <input
          value={expiry}
          onChange={(e) => onExpiry(e.target.value)}
          inputMode="numeric"
          placeholder="MM/YY"
          className="flex-1 rounded-xl border border-slate-300 bg-white/70 px-4 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900/70"
        />
        <input
          value={cvc}
          onChange={(e) =>
            setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))
          }
          inputMode="numeric"
          placeholder="CVC"
          className="flex-1 rounded-xl border border-slate-300 bg-white/70 px-4 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900/70"
        />
      </div>

      <PayButton
        disabled={!valid || disabled || processing}
        processing={processing}
        amount={amount}
        onClick={pay}
      />
    </div>
  );
}

// ── Bank transfer (Virtual Account) ──────────────────────────────────────────
function BankTransferFlow({
  amount,
  disabled,
  onPaid,
}: {
  amount: number;
  disabled?: boolean;
  onPaid: () => void;
}) {
  const [bank, setBank] = useState(BANKS[0]);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  // A deterministic-looking fake VA number per bank.
  const va = useMemo(() => {
    const prefix =
      { BCA: "8808", Mandiri: "8950", BNI: "9888" }[bank] ?? "8800";
    const rand = Math.floor(100000000 + Math.random() * 899999999);
    return `${prefix}${rand}`;
  }, [bank]);

  useEffect(() => {
    const t = setInterval(
      () => setSecondsLeft((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(t);
  }, []);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const copy = () => {
    navigator.clipboard?.writeText(va).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const confirm = () => {
    setChecking(true);
    setTimeout(() => onPaid(), 1600); // simulate bank confirming the transfer
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {BANKS.map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBank(b)}
            className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
              bank === b
                ? "border-brand-500 bg-brand-500/10"
                : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            {b}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {bank} Virtual Account
        </p>
        <div className="mt-1 flex items-center justify-between">
          <span className="font-mono text-lg font-bold tracking-wider">
            {va}
          </span>
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy
              </>
            )}
          </button>
        </div>
        <hr className="my-3 border-slate-200 dark:border-slate-800" />
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500 dark:text-slate-400">Amount</span>
          <span className="font-bold">{formatIDR(amount)}</span>
        </div>
        <p className="mt-3 text-center text-xs text-slate-400">
          Complete the transfer within{" "}
          <span className="font-semibold text-brand-600 dark:text-brand-400">
            {mm}:{ss}
          </span>
        </p>
      </div>

      <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-500 dark:text-slate-400">
        <li>Open your {bank} mobile/internet banking.</li>
        <li>Choose Transfer → Virtual Account and enter the number above.</li>
        <li>Confirm the amount and complete the transfer.</li>
      </ol>

      <PayButton
        disabled={disabled || checking || secondsLeft === 0}
        processing={checking}
        label={checking ? "Verifying transfer…" : "I've completed the transfer"}
        amount={amount}
        onClick={confirm}
      />
    </div>
  );
}

// ── E-wallet (QR) ────────────────────────────────────────────────────────────
function EwalletFlow({
  amount,
  disabled,
  onPaid,
}: {
  amount: number;
  disabled?: boolean;
  onPaid: () => void;
}) {
  const [wallet, setWallet] = useState(WALLETS[0]);
  const [scanning, setScanning] = useState(false);

  const pay = () => {
    setScanning(true);
    setTimeout(() => onPaid(), 1800); // simulate user approving in the app
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {WALLETS.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => setWallet(w)}
            className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
              wallet === w
                ? "border-brand-500 bg-brand-500/10"
                : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            {w}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
        {/* Fake QR code */}
        <div className="relative flex h-44 w-44 items-center justify-center rounded-xl bg-white p-3 shadow-inner">
          <QrCode className="h-full w-full text-slate-900" strokeWidth={0.5} />
          <span className="absolute inset-0 m-auto flex h-10 w-10 items-center justify-center rounded-md bg-white">
            <span className="brand-gradient flex h-8 w-8 items-center justify-center rounded text-[10px] font-black text-white">
              {wallet[0]}
            </span>
          </span>
        </div>
        <p className="mt-3 text-sm font-semibold">Scan with {wallet}</p>
        <p className="text-xs text-slate-400">
          Pay {formatIDR(amount)} and approve in your app
        </p>
      </div>

      <PayButton
        disabled={disabled || scanning}
        processing={scanning}
        label={
          scanning ? "Waiting for approval…" : `Simulate ${wallet} payment`
        }
        amount={amount}
        onClick={pay}
      />
    </div>
  );
}

// ── Shared pay button ─────────────────────────────────────────────────────────
function PayButton({
  disabled,
  processing,
  amount,
  label,
  onClick,
}: {
  disabled?: boolean;
  processing?: boolean;
  amount: number;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="brand-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 font-semibold text-white shadow-lg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {processing ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {label ?? "Processing payment…"}
        </>
      ) : (
        <>
          <Lock className="h-4 w-4" />
          {label ?? `Pay ${formatIDR(amount)}`}
        </>
      )}
    </button>
  );
}
