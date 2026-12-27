"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { api, messageOf, type Order } from "./api";

const finished = (order: Order) => order.status === "DELIVERED" || order.status === "CANCELLED";

const updates: Record<Order["status"], string> = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted by kitchen",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit",
});

export function Tracker({ initial, onTrack }: { initial: Order; onTrack?: (order: Order) => void }) {
  const [order, setOrder] = useState(initial);
  const [problem, setProblem] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const done = finished(order);
  useEffect(() => { onTrack?.(order); }, [order, onTrack]);

  useEffect(() => {
    if (done) return;
    const source = new EventSource(`/api/orders/${initial.order_id}/events`);
    source.onmessage = (event) => setOrder(JSON.parse(event.data));
    return () => source.close();
  }, [initial.order_id, done]);

  const cancel = async () => {
    setCancelling(true);
    await api<Order>(`/api/orders/${order.order_id}`, "DELETE").then(setOrder, (reason) => setProblem(messageOf(reason)));
    setCancelling(false);
  };

  return (
    <div className={onTrack ? "tracker latest" : "tracker"}>
      <h3><CheckCircleIcon size={24} />{done ? updates[order.status] : "Arriving in about " + order.eta_minutes + " min"}<span>₹{order.total}</span></h3>
      <small>Demo order · No charge or real delivery</small>
      <p className="order-lines">
        <strong>{order.restaurant_name}</strong><br />{order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}
        <br />{order.address}
      </p>
      <ol>
        {(Object.keys(updates) as Order["status"][]).map(status => {
          const stage = order.timeline.find(item => item.status === status);
          if (!stage && (done || status === "CANCELLED")) return null;
          return (
            <li key={status} aria-current={status === order.status ? "step" : undefined} className={stage ? "reached" : undefined}>
              <span>{updates[status]}</span>
              {stage && <time dateTime={stage.at}>{clock.format(new Date(stage.at))}</time>}
            </li>
          );
        })}
      </ol>
      {(order.status === "PLACED" || order.status === "ACCEPTED") && (
        <button disabled={cancelling} onClick={cancel}>
          Cancel order
        </button>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
