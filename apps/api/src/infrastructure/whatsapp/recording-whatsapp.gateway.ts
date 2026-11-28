import type { ListRow, ReplyButton, WhatsAppGateway } from '../../application/ports/whatsapp.port';

export type SentMessage =
  | { kind: 'text'; to: string; body: string }
  | { kind: 'buttons'; to: string; body: string; buttons: ReplyButton[] }
  | { kind: 'list'; to: string; body: string; rows: ListRow[] }
  | { kind: 'template'; to: string; template: string; params: string[]; copyCode?: string };

/**
 * Stand-in for WhatsApp when there are no Meta credentials (local development and tests).
 * Keeps every message in `sent` and, with `log`, prints it to the terminal — that is where
 * the login code shows up when running `npm run dev`.
 */
export class RecordingWhatsAppGateway implements WhatsAppGateway {
  readonly sent: SentMessage[] = [];

  constructor(private readonly log = false) {}

  private record(message: SentMessage) {
    this.sent.push(message);
    if (!this.log) return;
    const detail =
      message.kind === 'template'
        ? `[modelo ${message.template}] ${message.params.join(' | ')}`
        : message.kind === 'buttons'
          ? `${message.body}\n   botões: ${message.buttons.map((b) => `[${b.title} → ${b.id}]`).join(' ')}`
          : message.kind === 'list'
            ? `${message.body}\n   lista: ${message.rows.map((r) => `[${r.title} → ${r.id}]`).join(' ')}`
            : message.body;
    console.log(`\n📱 WhatsApp para ${message.to}:\n   ${detail.replace(/\n/g, '\n   ')}\n`);
  }

  async sendText(to: string, body: string) {
    this.record({ kind: 'text', to, body });
  }

  async sendButtons(to: string, body: string, buttons: ReplyButton[]) {
    this.record({ kind: 'buttons', to, body, buttons });
  }

  async sendList(to: string, body: string, _buttonLabel: string, rows: ListRow[]) {
    this.record({ kind: 'list', to, body, rows });
  }

  async sendTemplate(to: string, template: string, params: string[], options: { copyCode?: string } = {}) {
    this.record({ kind: 'template', to, template, params, copyCode: options.copyCode });
  }

  clear() {
    this.sent.length = 0;
  }
}
