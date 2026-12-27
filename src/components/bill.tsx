"use client";

import { MinusIcon, PlusIcon, BasketIcon, LockKeyIcon, CaretUpIcon, ReceiptIcon, MapPinIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { api, ApiError, messageOf, type Cart, type Order, type Preview } from "./api";
import { useDrawer } from "./use-drawer";
import { AllergyNote } from "./allergy-note";
import { FoodPhoto } from "./food-photo";
import type { Profile } from "@/lib/profile";
import { DishMark } from "./dish-mark";

export const readableDiet = (profile: Profile) =>
  ({ veg: "Vegetarian", nonveg: "Non-vegetarian", eggetarian: "Eggetarian", jain: "Jain" })[profile.diet];

type Props = {
  onEditRules: () => void;
  refreshCart: () => Promise<void>;
  changing: boolean;
  profile: Profile;
  tracked?: Order;
  cart: Cart;
  onChange: (change: { dish_id: string; quantity: number; action: "set" | "remove" }) => void;
  onPlaced: (order: Order) => void;
};

export function Bill({ onEditRules, refreshCart, profile, tracked, changing, cart, onChange, onPlaced }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState<{ id: string; address: string; again?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const contents = JSON.stringify(cart.items);
  const drawer = useDrawer(expanded, 56, () => setExpanded(false));
  const title = confirming ? (confirming.again ? "Confirm once more" : "Confirm your order") : "Your cart";
  const icon = confirming ? <LockKeyIcon size={24} /> : <BasketIcon size={24} />;

  useEffect(() => {
    setConfirming(undefined);
    setProblem("");
    if (!count) setExpanded(false);
  }, [contents, count]);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "SECOND_CONFIRMATION_REQUIRED") {
        setConfirming(current => current && { ...current, id: reason.details.confirmation_id, again: true });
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
      // A different tab or agent may have edited the cart since this page rendered.
      if (preview.total !== cart.total || JSON.stringify(preview.items) !== contents) {
        await refreshCart();
        throw new Error("Your cart changed. Review the updated bill before checking out.");
      }
      setConfirming({ id: preview.confirmation_id, address: preview.address });
    });

  const place = () =>
    attempt(async () => {
      onPlaced(await api<Order>("/api/orders", "POST", { confirmation_id: confirming!.id }));
      setExpanded(false);
    });

  if (!count) return (
    <aside className={tracked ? "bill empty receipt" : "bill empty"} aria-label={tracked ? "Order summary" : "Your food rules"}>
      <div className="slip">
        {tracked ? <>
          <h2><ReceiptIcon size={24} />Order receipt</h2>
          <h3>{tracked.restaurant_name}</h3>
          {tracked.items.map(item => <div key={item.dish_id} className="ordered">
            <FoodPhoto name={item.name} /><span>{item.quantity} × {item.name}</span>₹{item.line_total}
          </div>)}
          <dl>
            <div><dt>Delivery</dt><dd>Free</dd></div>
            <div className="total"><dt>Total</dt><dd>₹{tracked.total}</dd></div>
          </dl>
          <p className="place"><MapPinIcon size={18} /> {tracked.address}</p>
        </> : <>
          <h2><ReceiptIcon size={24} />Your food rules
            <button className="link" onClick={onEditRules} aria-label="Edit diet, allergies and budget">Edit</button>
          </h2>
          <dl className="rules">
            <div><dt>Diet</dt><dd>{readableDiet(profile)}</dd></div>
            <div><dt>Allergies</dt><dd>{profile.allergens.join(", ").replaceAll("_", " ") || "None listed"}</dd></div>
            <div><dt>Budget</dt><dd>₹{profile.budget}</dd></div>
          </dl>
          <small><LockKeyIcon size={16} />You’ll see your bill here and confirm before ordering.</small>
        </>}
      </div>
    </aside>
  );

  return (
    <>
      {expanded && <button className="bill-backdrop" tabIndex={-1} aria-label="Close cart" onClick={() => setExpanded(false)} />}
      <aside ref={drawer} className={expanded ? "bill open" : "bill"} aria-label="Your cart">
        <button className={confirming ? "tab review" : "tab"} onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          <span>{icon} {expanded ? title : `${count} ${count === 1 ? "item" : "items"}, ₹${cart.total}`}</span>
          <span>{expanded ? "Hide" : "See cart"} <CaretUpIcon className="caret" size={16} /></span>
        </button>
        <div className={confirming ? "slip confirming" : "slip"}>
          <h2 aria-live="polite">{icon}{title}</h2>
          <h3>{cart.restaurant_name}</h3>
          <ul>
            {cart.items.map((item) => (
              <li key={item.dish_id}>
                <DishMark type={item.veg_type} />
                <span className="name">{confirming && item.quantity + " × "}{item.name}
                  <AllergyNote avoid={profile.allergens} listed={item.allergens} />
                </span>
                {!confirming && <span className="quantity">
                  <button
                    disabled={changing || busy}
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
                    disabled={changing || busy}
                    aria-label={`One more ${item.name}`}
                    onClick={() => onChange({ dish_id: item.dish_id, quantity: item.quantity + 1, action: "set" })}
                  >
                    <PlusIcon size={14} weight="bold" />
                  </button>
                </span>}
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
            <p className="warning" role="alert">
              {cart.second_confirmation_reasons.map(reason => reason.startsWith("Total is above the ₹") && cart.total > cart.budget
                ? `₹${cart.total - cart.budget} over your ₹${cart.budget} budget.`
                : reason).join(" ")}{!confirming?.again && " Twiggy will ask you twice."}
            </p>
          )}
          {confirming && <>
            <p className="destination"><strong>Deliver to</strong>{confirming.address}</p>
            <p>Demo order. No payment or delivery.</p>
          </>}
          {confirming ? (
            <button className="primary" disabled={busy || changing} onClick={place}>
              {confirming.again ? `Yes, really order for ₹${cart.total}` : `Place order for ₹${cart.total}`}
            </button>
          ) : (
            <button className="primary" disabled={busy || changing} onClick={review}>
              Check out
            </button>
          )}
          {confirming && <button className="edit" disabled={busy} onClick={() => setConfirming(undefined)}>Edit cart</button>}
          <small><LockKeyIcon size={16} />{confirming ? "Cart changes reset approval." : "You’ll always confirm before ordering."}</small>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
