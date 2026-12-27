"use client";

import { useEffect, useState } from "react";
import { api, messageOf, readable, type Order } from "./api";

const finished = (order: Order) => order.status === "DELIVERED" || order.status === "CANCELLED";

const updates: Record<Order["status"], string> = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted it",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: "2-digit",
});

export function Tracker({ initial }: { initial: Order }) {
  const [order, setOrder] = useState(initial);
  const [problem, setProblem] = useState("");
  const done = finished(order);

  useEffect(() => {
    if (done) return;
    const source = new EventSource(`/api/orders/${initial.order_id}/events`);
    source.onmessage = (event) => setOrder(JSON.parse(event.data));
    return () => source.close();
  }, [initial.order_id, done]);

  const cancel = () =>
    api<Order>(`/api/orders/${order.order_id}`, "DELETE").then(setOrder, (reason) => setProblem(messageOf(reason)));

  return (
    <div className="tracker">
      <p>
        <strong>{order.restaurant_name}</strong> ₹{order.total}, {order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}
      </p>
      <ol>
        {order.timeline.map((stage) => (
          <li key={stage.status}>
            <span>{updates[stage.status] ?? readable(stage.status)}</span>
            <time dateTime={stage.at}>{clock.format(new Date(stage.at))}</time>
          </li>
        ))}
      </ol>
      {(order.status === "PLACED" || order.status === "ACCEPTED") && (
        <button className="link" onClick={cancel}>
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
