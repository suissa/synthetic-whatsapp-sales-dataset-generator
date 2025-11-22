// src/timestamps.ts

/**
 * Simple helper to create monotonically increasing timestamps
 * for messages in a conversation.
 */

export function buildTimestampsForConversation(
  baseDate: Date,
  messageCount: number,
): string[] {
  const timestamps: string[] = [];
  let current = new Date(baseDate);

  for (let i = 0; i < messageCount; i++) {
    const deltaSeconds = 5 + Math.floor(Math.random() * 600); // 5s–10min
    current = new Date(current.getTime() + deltaSeconds * 1000);
    timestamps.push(current.toISOString());
  }

  return timestamps;
}
