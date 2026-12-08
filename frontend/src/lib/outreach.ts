import type { Channel, OutreachKind } from "@/types/domain"

export function channelFor(kind: OutreachKind): Channel {
  if (kind === "application_email" || kind === "follow_up" || kind === "thank_you") return "email"
  return "linkedin"
}

export function destinationLabel(channel: Channel) {
  return channel === "email" ? "Mail draft" : "LinkedIn"
}
