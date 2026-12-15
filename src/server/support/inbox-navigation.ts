import { decodeSupportInboxCursor, encodeSupportInboxCursor, supportPriorities, supportStatuses } from "./tickets";

type Value = string | string[] | undefined;
export type AdminSupportOriginParams = {
  inboxStatus?: Value;
  inboxPriority?: Value;
  inboxAssigned?: Value;
  inboxCursor?: Value;
};

export function supportInboxOriginForTicket(query: URLSearchParams, cursor?: string) {
  return canonicalSupportOrigin({
    inboxStatus: query.get("status") ?? undefined,
    inboxPriority: query.get("priority") ?? undefined,
    inboxAssigned: query.get("assigned") ?? undefined,
    inboxCursor: cursor,
  });
}

/** Navigation context only. Ticket access is checked separately and this
 * helper cannot accept/emit a URL or change the fixed admin-inbox path. */
export function canonicalSupportOrigin(params: AdminSupportOriginParams) {
  const ticket = new URLSearchParams();
  const inbox = new URLSearchParams();
  const status = supportStatuses.find((value) => value === params.inboxStatus);
  const priority = supportPriorities.find((value) => value === params.inboxPriority);
  const assigned = params.inboxAssigned === "me" ? "me" : undefined;
  const decoded = typeof params.inboxCursor === "string" ? decodeSupportInboxCursor(params.inboxCursor) : null;
  const cursor = decoded ? encodeSupportInboxCursor(decoded) : undefined;
  for (const [key, ticketKey, value] of [
    ["status", "inboxStatus", status], ["priority", "inboxPriority", priority],
    ["assigned", "inboxAssigned", assigned], ["cursor", "inboxCursor", cursor],
  ] as const) {
    if (!value) continue;
    ticket.set(ticketKey, value);
    inbox.set(key, value);
  }
  return {
    ticketSuffix: ticket.size ? `?${ticket}` : "",
    inboxHref: "/admin/support" + (inbox.size ? `?${inbox}` : ""),
  };
}
