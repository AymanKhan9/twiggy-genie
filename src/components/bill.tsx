"use client";

import { MinusIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { api, ApiError, messageOf, type Cart, type Order, type Preview } from "./api";
import { DishMark } from "./dish-mark";

type Props = {
  cart: Cart;
  onChange: (change: { dish_id: string; quantity: number; action: "set" | "remove" }) => void;
  onPlaced: (order: Order) => void;
};

export function Bill({ cart, onChange, onPlaced }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState<{ id: string; address: string; again?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const contents = JSON.stringify(cart.items);

  useEffect(() => {
    setConfirming(undefined);
    setProblem("");
  }, [contents]);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "SECOND_CONFIRMATION_REQUIRED") {
        setConfirming((current) => ({ address: current!.address, id: reason.details.confirmation_id, again: true }));
      } else {
        setConfirming(undefined);
        setProblem(messageOf(reason));
      }
    }
    setBusy(false);
  };

  const review = () =>
    attempt(async () => {
      const preview = await api<Preview>("/api/orders/preview", "POST");
      setConfirming({ id: preview.confirmation_id, address: preview.address });
    });

  const place = () =>
    attempt(async () => {
      onPlaced(await api<Order>("/api/orders", "POST", { confirmation_id: confirming!.id }));
      setExpanded(false);
    });

  return (
    <aside className={expanded ? "bill open" : "bill"} aria-label="Your cart">
      <button className="tab" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span>{count === 0 ? "Cart is empty" : `${count} ${count === 1 ? "item" : "items"}, ₹${cart.total}`}</span>
        <span>{expanded ? "Hide" : "See cart"}</span>
      </button>
      <div className="slip">
        <h2>{cart.restaurant_name ?? "Your cart"}</h2>
        {cart.items.length === 0 ? (
          <p>Nothing here yet. Ask Genie, and dishes land on this bill as they are added.</p>
        ) : (
          <>
            <ul>
              {cart.items.map((item) => (
                <li key={item.dish_id}>
                  <DishMark type={item.veg_type} />
                  <span className="name">{item.name}</span>
                  <span className="quantity">
                    <button
                      aria-label={`One less ${item.name}`}
                      onClick={() =>
                        onChange({
                          dish_id: item.dish_id,
                          quantity: item.quantity - 1,
                          action: item.quantity === 1 ? "remove" : "set",
                        })
                      }
                    >
                      <MinusIcon size={14} weight="bold" />
                    </button>
                    {item.quantity}
                    <button
                      aria-label={`One more ${item.name}`}
                      onClick={() => onChange({ dish_id: item.dish_id, quantity: item.quantity + 1, action: "set" })}
                    >
                      <PlusIcon size={14} weight="bold" />
                    </button>
                  </span>
                  <span className="price">₹{item.line_total}</span>
                </li>
              ))}
            </ul>
            <dl>
              <div>
                <dt>Delivery</dt>
                <dd>Free</dd>
              </div>
              <div>
                <dt>Arrives in about</dt>
                <dd>{cart.eta_minutes} min</dd>
              </div>
              <div className="total">
                <dt>Total</dt>
                <dd>₹{cart.total}</dd>
              </div>
            </dl>
            {cart.second_confirmation_reasons.length > 0 && (
              <p className="warning">{cart.second_confirmation_reasons.join(" ")} Twiggy will ask you twice.</p>
            )}
            {confirming && <p>Delivering to {confirming.address}.</p>}
            {confirming ? (
              <button className="primary" disabled={busy} onClick={place}>
                {confirming.again ? `Yes, really order for ₹${cart.total}` : `Place order for ₹${cart.total}`}
              </button>
            ) : (
              <button className="primary" disabled={busy} onClick={review}>
                Check out
              </button>
            )}
          </>
        )}
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </div>
    </aside>
  );
}
