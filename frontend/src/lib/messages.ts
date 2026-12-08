import type { OutreachKind, Tone } from "@/types/domain"
import { channelFor } from "@/lib/outreach"

type ComposeInput = {
  kind: OutreachKind
  tone: Tone
  variant: number
  sender: string
  person: string
  company: string
  role: string
}

const ASKS: Record<OutreachKind, [string, string, string]> = {
  connection: [
    "If you are open to it, I would value a connection. I will only write further if you accept.",
    "I am not asking for a referral in this note. A connection is enough, and I will keep any follow-up short.",
    "If this is useful, feel free to connect. If not, no reply is needed.",
  ],
  recruiter: [
    "If the role is still open, I would like to share a short background and hear what you are actually hiring for.",
    "Would you be the right person for a brief note about fit, or should I write to someone else on the team?",
    "If hiring has moved on, I will close the loop on my side. If it is active, I can send a tighter summary.",
  ],
  hr: [
    "I am writing to ask how candidates are reviewed for this role, and whether my background is in range.",
    "If there is a preferred way to introduce myself to the hiring team, I will follow that.",
    "I can keep this to a short background note if that is easier to pass on.",
  ],
  referral: [
    "If you know the team and the introduction would be fair, I would be grateful for a referral. If not, I completely understand.",
    "I am asking only if it feels reasonable. I can send a two-paragraph background for you to edit or ignore.",
    "Please do not pass my name on unless you are comfortable. I would rather a no than a reluctant introduction.",
  ],
  application_email: [
    "I am applying for this role and have kept the note short on purpose. My resume is attached when I send this from my own mail.",
    "The work I want to be hired for is closest to the responsibilities listed for this role. I can expand on any project.",
    "I am happy to share a code sample or a walkthrough if that is more useful than a longer letter.",
  ],
  follow_up: [
    "I am following up once, in case my earlier note was buried. If the timing is off, I will leave it here.",
    "Checking back in a single time. If you need nothing further from me, I will mark this closed.",
    "A brief follow-up from my side. I will not write again unless I hear from you.",
  ],
  thank_you: [
    "Thank you for the time. I appreciated the specific parts of the work we discussed, and I am glad to answer anything still open.",
    "Thank you again for the conversation. I left with a clearer picture of the role and the team.",
    "Thank you for the conversation today. I will wait to hear the next step and will not add extra notes unless you ask.",
  ],
}

export function composeMessage(input: ComposeInput) {
  const first = input.person.split(" ")[0] || "there"
  const variant = ((input.variant % 3) + 3) % 3
  const greeting = input.tone === "concise" ? `${first} —` : input.tone === "warm" ? `Hello ${first},` : `Hello ${first},`
  const intro =
    input.tone === "concise"
      ? `I am ${input.sender}. I am looking at ${input.role} at ${input.company}.`
      : `I am ${input.sender}, a software engineer looking at ${input.role} roles. ${input.company} is one of the teams on my list.`
  const ask = ASKS[input.kind][variant]
  const close = input.tone === "warm" ? `Thank you for considering it.\n${input.sender}` : input.sender
  const body = `${greeting}\n\n${intro}\n\n${ask}\n\n${close}`
  const subject =
    input.kind === "application_email"
      ? `Application: ${input.role} — ${input.sender}`
      : input.kind === "follow_up"
        ? `Follow-up: ${input.role} at ${input.company}`
        : input.kind === "thank_you"
          ? `Thank you — ${input.role} conversation`
          : ""
  return { subject, body, channel: channelFor(input.kind), variant }
}
