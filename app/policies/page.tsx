import { ShieldCheck } from "lucide-react";
import { POLICY } from "@/lib/policy";

export const metadata = { title: "Policies — Courts" };

export default function PoliciesPage() {
  const depositPct = Math.round(POLICY.DEPOSIT_RATE * 100);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="mb-2 flex items-center gap-2 text-3xl font-black">
        <ShieldCheck className="h-7 w-7 text-brand-500" />
        Booking Policies
      </h1>
      <p className="mb-8 text-slate-500 dark:text-slate-400">
        Please read these rules before booking. By paying a deposit you agree to
        them.
      </p>

      <div className="space-y-6">
        <Section title="Two ways to pay">
          At checkout you choose how to pay: pay a{" "}
          <strong>{depositPct}% deposit</strong> now and settle the rest online
          later, or <strong>pay in full</strong> up front. Either way, your slot
          is only reserved once payment is made. The {depositPct}% deposit is
          treated as the non-refundable cost of booking.
        </Section>

        <Section title="Paying the remaining balance (deposit option)">
          If you pay the deposit, you must pay the remaining{" "}
          <strong>
            {100 - depositPct}% online up to {POLICY.FREE_CANCEL_HOURS} hours
            before
          </strong>{" "}
          your start time. If the balance is not paid by then, the booking is
          released and the <strong>deposit is forfeited</strong>.
        </Section>

        <Section title="Cancellation policy">
          You may cancel for{" "}
          <strong>free up to {POLICY.FREE_CANCEL_HOURS} hours</strong> before
          your start time, and your deposit is refunded (simulated). If you
          cancel <strong>within {POLICY.FREE_CANCEL_HOURS} hours</strong> of the
          start time, the deposit is forfeited. If you{" "}
          <strong>paid in full</strong>, cancelling always refunds everything{" "}
          <strong>except the {depositPct}% deposit</strong>.
        </Section>

        <Section title="No-show policy">
          If you do not show up, the booking is marked a{" "}
          <strong>no-show</strong> and the {depositPct}% deposit is{" "}
          <strong>forfeited</strong>. If you had paid in full, the amount above
          the deposit is refunded.
        </Section>

        <Section title="Equipment orders & refunds">
          Equipment purchased from the Sport Store can be cancelled from the{" "}
          <strong>Refunds</strong> page for a <strong>full refund</strong>{" "}
          (simulated). Refunds are reviewed and processed by our team.
        </Section>

        <Section title="Booking window">
          Courts can be booked up to{" "}
          <strong>{POLICY.MAX_ADVANCE_DAYS} days</strong> in advance. Bookings
          must be made at least <strong>{POLICY.MIN_NOTICE_HOURS} hour</strong>{" "}
          before the slot starts. Past slots cannot be booked.
        </Section>

        <Section title="One booking per slot">
          Each court time slot can only be booked once. If someone reserves a
          slot before you complete payment, you&apos;ll be asked to pick another
          time.
        </Section>

        <Section title="Payments">
          Payments on this site are <strong>simulated</strong> for demonstration
          — no real card is charged.
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="glass rounded-2xl p-6">
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <p className="leading-relaxed text-slate-600 dark:text-slate-300">
        {children}
      </p>
    </div>
  );
}
