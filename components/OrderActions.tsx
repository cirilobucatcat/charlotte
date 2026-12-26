"use client";

import { useLayoutEffect, useState, useTransition } from "react";
import { advanceOrderAction, cancelOrderAction } from "@/app/admin/(frame)/orders/actions";
import { STAGE_LABELS, canCancel, nextStage, type OrderStage } from "@/lib/order-stages";
import { Button } from "./Button";
import { rowButtonClass } from "./MoveButtons";

const STEP_LABELS: Partial<Record<OrderStage, string>> = {
  preparing: "Start preparing",
  ready: "Mark as Ready",
  completed: "Mark as Completed",
};

/**
 * The next step for an Order, and Cancel after a confirmation. The server checks each against the
 * stage it has saved. While a refund is under way (or its outcome unknown) only Cancel is offered.
 */
export function OrderActions({
  orderId,
  number,
  stage,
  isSample,
  refundStarted,
}: {
  orderId: string;
  number: number;
  stage: OrderStage;
  isSample: boolean;
  refundStarted: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, startTransition] = useTransition();

  const next = refundStarted ? null : nextStage(stage);

  // Pages stay mounted but hidden (<Activity>): come back without an old question or message.
  useLayoutEffect(
    () => () => {
      setConfirming(false);
      setError(undefined);
      setNotice(undefined);
    },
    [],
  );

  function run(to: OrderStage) {
    setError(undefined);
    setNotice(undefined);
    startTransition(async () => {
      try {
        const result = to === "cancelled" ? await cancelOrderAction(orderId) : await advanceOrderAction(orderId, to);
        setConfirming(false);
        if (result.error) setError(result.error);
        else setNotice(`Order ${number} is now ${STAGE_LABELS[to]}.`);
      } catch {
        setError("That could not be saved. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {refundStarted && canCancel(stage) && (
        <p className="text-[13px] font-light text-muted">
          A refund was started and has not been confirmed: it may still be processing. Cancel the Order again later to finish;
          it will not be refunded twice.
        </p>
      )}
      {next && !confirming && (
        <Button disabled={pending} onClick={() => run(next)} className="self-start">
          {STEP_LABELS[next]}
        </Button>
      )}
      {canCancel(stage) &&
        (confirming ? (
          <div role="group" aria-label={`Cancel Order ${number}?`} className="flex flex-col items-start gap-3">
            <p className="text-[15px] font-light">
              Cancel Order {number}?{" "}
              {isSample ? "It is a sample, so there is no payment to refund." : "The test payment is refunded."} This cannot be
              undone.
            </p>
            <div className="flex flex-wrap items-center gap-x-6">
              <Button variant="outline" disabled={pending} onClick={() => run("cancelled")}>
                {pending ? "Cancelling" : "Yes, cancel it"}
              </Button>
              <button type="button" className={rowButtonClass} disabled={pending} onClick={() => setConfirming(false)}>
                Keep Order
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`${rowButtonClass} self-start`}
            disabled={pending}
            onClick={() => {
              setError(undefined);
              setNotice(undefined);
              setConfirming(true);
            }}
          >
            Cancel Order
          </button>
        ))}
      {error && (
        <p role="alert" className="text-[13px] font-normal text-rose">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
          <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
          {notice}
        </p>
      )}
    </div>
  );
}
