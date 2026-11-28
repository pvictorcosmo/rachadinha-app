import { buildPushPayload, type PushSubscription, type VapidKeys } from '@block65/webcrypto-web-push';
import type { NotificationGateway } from '../../application/ports/dependencies';
import { DomainError } from '../../domain/domain-error';

export class CloudflareNotificationGateway implements NotificationGateway {
  constructor(private readonly config: VapidKeys & { resendApiKey: string; resendFromEmail: string }) {}

  async sendEmail(to: string, subject: string, text: string) {
    if (!this.config.resendApiKey || !this.config.resendFromEmail) {
      throw new DomainError('unavailable', 'O envio de e-mail ainda não está configurado.', 'emailUnavailable');
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.config.resendFromEmail, to: [to], subject, text }),
    });
    if (!response.ok) {
      console.error('Resend request failed with status', response.status);
      throw new DomainError('unavailable', 'Não foi possível enviar o e-mail de lembrete.', 'emailSendFailed');
    }
  }

  async sendPush(subscription: PushSubscription, data: Record<string, string>) {
    if (!this.config.publicKey || !this.config.privateKey || !this.config.subject) {
      throw new DomainError('unavailable', 'As notificações push ainda não estão configuradas.', 'pushUnavailable');
    }
    const payload = await buildPushPayload(
      { data, options: { ttl: 60 * 60, urgency: 'normal' } },
      subscription,
      this.config,
    );
    const response = await fetch(subscription.endpoint, payload);
    return response.status;
  }
}
