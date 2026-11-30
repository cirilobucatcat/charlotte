import { expect } from "@playwright/test";

/*
 * The local Supabase stack catches every email in a test mailbox (Mailpit) with an HTTP API, so
 * the journeys can read the real sign-in link (ADR-0003). Only ever point this at the local stack.
 */
const MAILBOX_URL = process.env.MAILBOX_URL ?? "http://127.0.0.1:54324";

type Summary = { ID: string; To: { Address: string }[] };

async function messagesTo(address: string): Promise<Summary[]> {
  const response = await fetch(`${MAILBOX_URL}/api/v1/messages?limit=200`);
  if (!response.ok) throw new Error(`The test mailbox answered ${response.status}. Is \`npx supabase start\` running?`);
  const { messages } = (await response.json()) as { messages: Summary[] };
  return messages.filter((m) => m.To.some((to) => to.Address.toLowerCase() === address.toLowerCase()));
}

/** The ids of the messages already waiting for `address`, to tell them from the ones a test causes. */
export async function mailboxSnapshot(address: string): Promise<Set<string>> {
  return new Set((await messagesTo(address)).map((m) => m.ID));
}

/** The messages that arrived for `address` after `snapshot` was taken. */
export async function newMessages(address: string, snapshot: Set<string>) {
  return (await messagesTo(address)).filter((m) => !snapshot.has(m.ID));
}

/** Wait for the sign-in email to `address` that arrived after `snapshot`, and return its link. */
export async function waitForSignInLink(address: string, snapshot: Set<string>): Promise<string> {
  let id: string | undefined;
  await expect
    .poll(async () => (id = (await newMessages(address, snapshot))[0]?.ID), {
      message: `No sign-in email arrived for ${address}`,
      timeout: 15_000,
    })
    .toBeTruthy();

  const response = await fetch(`${MAILBOX_URL}/api/v1/message/${id}`);
  const { Text, HTML } = (await response.json()) as { Text: string; HTML: string };
  const link = `${Text}\n${HTML}`.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify[^\s"'<>]*/)?.[0];
  if (!link) throw new Error(`The email to ${address} has no sign-in link:\n${Text}`);
  return link.replaceAll("&amp;", "&");
}
