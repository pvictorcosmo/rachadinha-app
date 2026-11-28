/**
 * Sending messages through WhatsApp (Meta Cloud API in production, a recorder in tests and locally).
 *
 * Free-form messages (text, buttons, lists) only reach someone who wrote to the bot in the last 24 h.
 * Anything the bot starts on its own (login code, "Ana lançou uma despesa") must be an approved template.
 */
export interface ReplyButton {
  id: string;
  /** Up to 20 characters. */
  title: string;
}

export interface ListRow {
  id: string;
  /** Up to 24 characters. */
  title: string;
  /** Up to 72 characters. */
  description?: string;
}

export interface WhatsAppGateway {
  sendText(to: string, body: string): Promise<void>;
  sendButtons(to: string, body: string, buttons: ReplyButton[]): Promise<void>;
  sendList(to: string, body: string, buttonLabel: string, rows: ListRow[]): Promise<void>;
  /**
   * Sends an approved template. `bodyParams` fill {{1}}, {{2}}… in order.
   * `copyCode` is for authentication templates (the "Copiar código" button).
   */
  sendTemplate(to: string, template: string, bodyParams: string[], options?: { copyCode?: string }): Promise<void>;
}
