// domains/dataset/conversation/conversation-id.ts
import { Brand, STAMP } from "../../../src/semantic/shim";

export type DatasetConversationId = Brand<
  string,
  "dataset.conversation.id"
>;

const stamp = STAMP<"dataset.conversation.id">();
const CONVERSATION_ID_RX = /^conv_\d{6}$/;

export const DatasetConversationId = {
  of(value: unknown): DatasetConversationId {
    const normalized = String(value).trim();
    if (!CONVERSATION_ID_RX.test(normalized)) {
      throw new TypeError(
        `dataset.conversation.id deve seguir "conv_000001" (valor: ${normalized})`,
      );
    }
    return stamp.of(normalized);
  },
  un(value: DatasetConversationId): string {
    return stamp.un(value);
  },
  make(value: string): DatasetConversationId {
    return DatasetConversationId.of(value);
  },
};

