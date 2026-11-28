import type { ListRow, ReplyButton, WhatsAppGateway } from '../../application/ports/whatsapp.port';

/**
 * Meta WhatsApp Cloud API (graph.facebook.com/<version>/<phone-number-id>/messages).
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 */
export class CloudWhatsAppGateway implements WhatsAppGateway {
  constructor(
    private readonly config: { phoneNumberId: string; accessToken: string; apiVersion: string; templateLanguage: string },
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  private async send(to: string, message: Record<string, unknown>) {
    const response = await this.fetcher(`https://graph.facebook.com/${this.config.apiVersion}/${this.config.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...message }),
    });
    if (!response.ok) throw new Error(`WhatsApp API ${response.status}: ${await response.text()}`);
  }

  sendText(to: string, body: string) {
    return this.send(to, { type: 'text', text: { body, preview_url: false } });
  }

  sendButtons(to: string, body: string, buttons: ReplyButton[]) {
    return this.send(to, {
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: body },
        action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title.slice(0, 20) } })) },
      },
    });
  }

  sendList(to: string, body: string, buttonLabel: string, rows: ListRow[]) {
    return this.send(to, {
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: body },
        action: {
          button: buttonLabel.slice(0, 20),
          sections: [
            {
              title: 'Grupos',
              rows: rows.slice(0, 10).map((r) => ({ id: r.id, title: r.title.slice(0, 24), ...(r.description ? { description: r.description.slice(0, 72) } : {}) })),
            },
          ],
        },
      },
    });
  }

  sendTemplate(to: string, template: string, bodyParams: string[], options: { copyCode?: string } = {}) {
    const components: Record<string, unknown>[] = [{ type: 'body', parameters: bodyParams.map((text) => ({ type: 'text', text })) }];
    if (options.copyCode) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: options.copyCode }] });
    return this.send(to, { type: 'template', template: { name: template, language: { code: this.config.templateLanguage }, components } });
  }
}
