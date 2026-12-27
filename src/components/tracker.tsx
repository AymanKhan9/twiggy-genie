"use client";

import { AllergyNote } from "./allergy-note";
import { DishMark } from "./dish-mark";
import { FoodPhoto } from "./food-photo";
import { useEffect, useState } from "react";
import { api, messageOf, type Cart, type Order } from "./api";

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

export function Tracker({ initial, allergies, receiptItems, onTrack }: {
  allergies: string[];
  initial: Order;
  receiptItems?: Cart["items"];
  onTrack?: (order: Order) => void;
}) {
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
      <div className="arrival">
        {order.items[0] && <FoodPhoto name={order.items[0].name} />}
        <div>
          <h3>{done ? updates[order.status] : <><small>Arriving in about</small>{order.eta_minutes} min</>}</h3>
          <strong>{order.restaurant_name}</strong>
          <small className="order-ref">#{order.order_id.slice(-6).toUpperCase()}</small>
        </div>
      </div>
      <div className="order-lines">
        {order.items.map(item => {
          const dish = receiptItems?.find(d => d.dish_id === item.dish_id);
          return <p key={item.dish_id}>
            <span>
              {dish && <DishMark type={dish.veg_type} />}{item.quantity} × {item.name}
              {dish && <AllergyNote avoid={allergies} listed={dish.allergens} />}
            </span>
            <strong>₹{item.line_total}</strong>
          </p>;
        })}
        <small>{order.address} · Free delivery</small>
        <p className="receipt-total">Total<strong>₹{order.total}</strong></p>
      </div>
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
      <div className="tracking-actions">
        <small>Demo order. <span>No charge or delivery.</span></small>
        {(order.status === "PLACED" || order.status === "ACCEPTED") && (
          <button disabled={cancelling} onClick={cancel}>
            Cancel order
          </button>
        )}
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
