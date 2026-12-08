import { STOREFRONT_ORDER_STATUS_LABELS, STOREFRONT_PAYMENT_STATUS_LABELS, type StorefrontOrderStatus } from "@/modules/storefront/order-management-validation";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";

type TimelineEvent = {
  id: string;
  fromStatus: StorefrontOrderStatus | null;
  status: StorefrontOrderStatus;
  publicNote: string | null;
  actorName: string;
  createdAt: string;
};

export function OrderStatusLabel({ status }: { status: StorefrontOrderStatus }) {
  const style = status === "DELIVERED"
    ? "bg-[#eaf1eb] text-[#2f6b4f]"
    : status === "CANCELLED" || status === "DELIVERY_FAILED"
      ? "bg-[#fbf2f0] text-[#9a4b46]"
      : status === "SHIPPED"
        ? "bg-[#edf1f7] text-[#405d7a]"
        : "bg-[#f6f3ee] text-[#75695d]";
  return <span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${style}`}>{STOREFRONT_ORDER_STATUS_LABELS[status]}</span>;
}

export function StorefrontOrderTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="space-y-0" aria-label="التسلسل الزمني لحالة الطلب">
      {events.map((event, index) => (
        <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
          <span className="relative flex w-5 shrink-0 justify-center">
            <span className={`mt-1 size-3 rounded-full border-2 ${index === events.length - 1 ? "border-[#75695d] bg-[#b6a38f]" : "border-[#cfc2b5] bg-white"}`} />
            {index < events.length - 1 ? <span className="absolute top-4 h-full w-px bg-[#e8e1d8]" /> : null}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#292724]">{STOREFRONT_ORDER_STATUS_LABELS[event.status]}</p>
              <time className="text-[11px] text-[#8a7969]" dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</time>
            </div>
            {event.publicNote ? <p className="mt-1 text-sm leading-6 text-[#75695d]">{event.publicNote}</p> : null}
            <p className="mt-1 text-[11px] text-[#9a8c7e]">{event.actorName}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function OrderPaymentLabel({ status }: { status: keyof typeof STOREFRONT_PAYMENT_STATUS_LABELS }) {
  return <span className="text-sm font-semibold text-[#75695d]">{STOREFRONT_PAYMENT_STATUS_LABELS[status]}</span>;
}

export function StorefrontOrderItems({ items, currencyCode }: {
  items: Array<{ id: string; productName: string; sku: string; attributes: unknown; quantity: number; unitPrice: string; discountAmount: string; total: string }>;
  currencyCode: string;
}) {
  return (
    <div className="divide-y divide-[#eee8e0]">
      {items.map((item) => {
        const attributes = Array.isArray(item.attributes)
          ? item.attributes.map((attribute) => typeof attribute === "object" && attribute && "value" in attribute ? String(attribute.value) : "").filter(Boolean).join(" / ")
          : "";
        return (
          <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-[#292724]">{item.productName}</p>
              <p className="mt-1 text-xs leading-5 text-[#75695d]">{attributes || item.sku} · الكمية {item.quantity}</p>
              <p className="mt-1 text-xs text-[#8a7969]">سعر الوحدة: {formatStorefrontCurrency(item.unitPrice, currencyCode)}</p>
            </div>
            <strong className="shrink-0 text-[#292724]">{formatStorefrontCurrency(item.total, currencyCode)}</strong>
          </div>
        );
      })}
    </div>
  );
}
