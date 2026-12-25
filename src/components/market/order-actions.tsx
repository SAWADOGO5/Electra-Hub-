"use client";

import { useState } from "react";
import { forwardOrder, updateOrder } from "@/actions/shop";
import { useAction } from "@/components/market/actions";
import { Button } from "@/components/ui/button";
import { Field, Notice } from "@/components/ui/field";
import type { OrderStatus } from "@/lib/market";
import type { Order } from "@/lib/types";

/** Les boutons possibles à cette étape. La base refuse toute autre étape. */
export function OrderActions({ order, selling }: { order: Pick<Order, "id" | "status" | "forwarded"> & { resold: boolean }; selling: boolean }) {
  const { pending, error, run } = useAction();
  const [answer, setAnswer] = useState("");
  const go = (status: OrderStatus, question?: string) => {
    if (question && !window.confirm(question)) return;
    run(() => updateOrder({ id: order.id, status, answer }), () => setAnswer(""));
  };
  const { status } = order;
  const done = status === "delivered" || status === "refused" || status === "cancelled";
  if (done || (selling && status === "shipped")) return null;
  return (
    <div className="space-y-3 border-t border-line pt-4">
      {selling && (
        <Field label="Message au client (facultatif)" name={`reponse-${order.id}`} maxLength={300} placeholder="Livraison demain, 1 000 FCFA" value={answer} onChange={(e) => setAnswer(e.target.value)} />
      )}
      <div className="flex flex-wrap gap-2">
        {selling && status === "pending" && (
          <>
            <Button disabled={pending} onClick={() => go("accepted")}>
              Accepter
            </Button>
            <Button variant="danger" disabled={pending} onClick={() => go("refused", "Refuser cette commande ?")}>
              Refuser
            </Button>
          </>
        )}
        {selling && status === "accepted" && (
          <>
            {order.resold && !order.forwarded && (
              <Button
                disabled={pending}
                onClick={() => window.confirm("Commander au fournisseur ? Il recevra le nom, le numéro et l'adresse de votre client pour expédier.") && run(() => forwardOrder(order.id))}
              >
                Commander au fournisseur
              </Button>
            )}
            <Button variant={order.resold && !order.forwarded ? "line" : "gold"} disabled={pending} onClick={() => go("shipped")}>
              Marquer comme expédiée
            </Button>
            <Button variant="danger" disabled={pending} onClick={() => go("cancelled", "Annuler cette commande acceptée ?")}>
              Annuler
            </Button>
          </>
        )}
        {!selling && status === "pending" && (
          <Button variant="danger" disabled={pending} onClick={() => go("cancelled", "Annuler cette commande ?")}>
            Annuler la commande
          </Button>
        )}
        {!selling && status !== "pending" && (
          <Button disabled={pending} onClick={() => go("delivered", "Avez-vous bien reçu cette commande ?")}>
            J&apos;ai reçu ma commande
          </Button>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
