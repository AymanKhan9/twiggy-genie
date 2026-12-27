"use client";

import { MinusIcon, PlusIcon, BasketIcon, LockKeyIcon, WarningCircleIcon, CaretUpIcon, ReceiptIcon, MapPinIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { allergenName, api, ApiError, messageOf, type Cart, type Order, type Preview } from "./api";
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
  receiptItems?: Cart["items"];
  cart: Cart;
  onChange: (change: { dish_id: string; quantity: number; action: "set" | "remove" }) => void;
  onPlaced: (order: Order, items: Cart["items"]) => void;
};

function BillItem({ item, dish, avoid, children }: {
  item: Order["items"][number];
  dish?: Cart["items"][number];
  avoid: string[];
  children?: React.ReactNode;
}) {
  return (
    <li>
      <FoodPhoto name={item.name} />
      <span className="name">
        {dish && <DishMark type={dish.veg_type} />}
        <span>{!children && item.quantity + " × "}{item.name}</span>
        {dish && <AllergyNote avoid={avoid} listed={dish.allergens} />}
      </span>
      {children}
      <span className="price">₹{item.line_total}</span>
    </li>
  );
}

export function Bill({ onEditRules, refreshCart, profile, tracked, receiptItems, changing, cart, onChange, onPlaced }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState<{ id: string; address: string; again?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const contents = JSON.stringify(cart.items);
  const drawer = useDrawer(expanded, 56, () => setExpanded(false));
  const again = confirming?.again;
  const excess = cart.total - cart.budget;
  const title = again ? (excess > 0 ? `₹${excess} over budget` : "Confirm once more")
    : confirming ? "Confirm your order" : "Your cart";
  const Icon = again ? WarningCircleIcon : confirming ? LockKeyIcon : BasketIcon;
  const warning = useRef<HTMLParagraphElement>(null);
  const approvalStarted = useRef(0);
  const action = cart.needs_second_confirmation ? "Continue with" : "Place order for";
  const warningReasons = cart.second_confirmation_reasons.map(reason => {
    if (!reason.startsWith("Total is above the ₹") || excess <= 0) return reason;
    return again ? `Your budget is ₹${cart.budget}.` : `₹${excess} over your ₹${cart.budget} budget.`;
  });
  const nextStep = again ? "Confirm again to place this order."
    : confirming ? "You’ll confirm once more." : "You’ll need to confirm twice.";

  // A held Enter should never carry across to the second approval.
  useEffect(() => {
    if (again) warning.current?.focus();
  }, [again]);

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
        approvalStarted.current = performance.now();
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
      const order = await api<Order>("/api/orders", "POST", { confirmation_id: confirming!.id });
      onPlaced(order, cart.items);
      setExpanded(false);
    });

  if (!count) return (
    <aside className={tracked ? "bill empty receipt" : "bill empty"} aria-label={tracked ? "Order summary" : "Your food rules"}>
      <div className="slip">
        {tracked ? <>
          <h2><ReceiptIcon size={24} />Order receipt</h2>
          <div className="receipt-heading">
            <h3>{tracked.restaurant_name}</h3>
            <small>#{tracked.order_id.slice(-6).toUpperCase()}</small>
          </div>
          <ul>
            {tracked.items.map(item => (
              <BillItem key={item.dish_id} item={item} avoid={profile.allergens}
                dish={receiptItems?.find(d => d.dish_id === item.dish_id)} />
            ))}
          </ul>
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
            <div><dt>Allergies</dt><dd>{profile.allergens.map(allergenName).join(", ") || "None listed"}</dd></div>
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
      <aside ref={drawer} className={expanded ? "bill open" : "bill"} aria-label="Your cart" data-again={again || undefined}>
        <button className={confirming ? "tab review" : "tab"} onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          <span><Icon size={24} /> {expanded ? title : `${count} ${count === 1 ? "item" : "items"}, ₹${cart.total}`}</span>
          <span>{expanded ? "Hide" : "See cart"} <CaretUpIcon className="caret" size={16} /></span>
        </button>
        <div className={confirming ? "slip confirming" : "slip"}>
          <h2 aria-live="polite"><Icon size={24} />{title}</h2>
          <h3>{cart.restaurant_name}</h3>
          <ul>
            {cart.items.map((item) => (
              <BillItem key={item.dish_id} item={item} dish={item} avoid={profile.allergens}>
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
              </BillItem>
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
          {warningReasons.length > 0 && (
            <p className="warning" role="alert" ref={warning} tabIndex={-1}>
              <WarningCircleIcon size={20} />
              <span>{warningReasons.join(" ")} {nextStep}</span>
            </p>
          )}
          {confirming && <>
            <p className="destination"><strong>Deliver to</strong>{confirming.address}</p>
            <p>Demo order. No charge or delivery.</p>
          </>}
          {!again && (
            <button key={confirming ? "place" : "review"} className="primary" disabled={busy || changing} onClick={confirming ? place : review}>
              {confirming ? `${action} ₹${cart.total}` : "Check out"}
            </button>
          )}
          {confirming && (
            <button className="edit" disabled={busy} onClick={event => {
              // A second tap on the previous control should leave the review intact.
              if (again && event.detail && performance.now() - approvalStarted.current < 480) return;
              setConfirming(undefined);
            }}>Edit cart</button>
          )}
          {again && (
            <button className="primary" disabled={busy || changing} onClick={place}>
              Yes, really order for ₹{cart.total}
            </button>
          )}
          {!confirming && <small><LockKeyIcon size={16} />You’ll always confirm before ordering.</small>}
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
