import { formatBRL } from '@rachadinha/shared';
import { invalid, notFound } from '../../domain/domain-error';
import type { User } from '../../domain/entities';
import type { Dependencies } from '../ports/dependencies';
import { loadLedger } from './ledger.service';

function validPushEndpoint(value: string) {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  return url.protocol === 'https:' && !url.username && !url.password && (
    host === 'fcm.googleapis.com' ||
    host === 'fcmregistrations.googleapis.com' ||
    host === 'web.push.apple.com' ||
    host.endsWith('.push.apple.com') ||
    host === 'push.services.mozilla.com' ||
    host === 'updates.push.services.mozilla.com' ||
    host.endsWith('.notify.windows.com')
  );
}

export async function notificationConfig(deps: Dependencies) {
  return {
    vapidPublicKey: deps.secrets.vapidPublicKey,
    pushEnabled: !!(deps.secrets.vapidPublicKey && deps.secrets.vapidPrivateKey),
    emailEnabled: !!(deps.secrets.resendApiKey && deps.secrets.resendFromEmail),
  };
}

export async function savePushSubscription(deps: Dependencies, user: User, subscription: {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
}) {
  if (!validPushEndpoint(subscription.endpoint)) throw invalid('Assinatura push inválida.', 'pushSubscription');
  await deps.pushSubscriptions.save(user.id, subscription.endpoint, JSON.stringify(subscription), deps.clock.now().toISOString());
}

export async function removePushSubscription(deps: Dependencies, user: User, endpoint: string) {
  await deps.pushSubscriptions.remove(user.id, endpoint);
}

export async function sendReminder(deps: Dependencies, user: User, groupId: number, targetMemberId: number) {
  const ledger = await loadLedger(deps, user, groupId);
  const transfer = ledger.transfers.find((item) => item.fromMemberId === targetMemberId && item.toMemberId === ledger.me.id);
  if (!transfer) throw notFound('Essa pessoa não tem um acerto pendente com você neste grupo.', 'reminder');
  const member = ledger.members.find((item) => item.id === targetMemberId);
  if (!member?.userId) throw invalid('Essa pessoa ainda não ativou o acesso ao grupo.', 'reminderNoAccount');
  const recipient = await deps.users.findById(member.userId);
  if (!recipient) throw notFound('A conta dessa pessoa não está disponível.', 'reminder');

  const url = `${deps.secrets.siteUrl}/grupos/${groupId}/acertos`;
  const text = `Oi, ${recipient.name}! No grupo ${ledger.group.name}, ficou ${formatBRL(transfer.cents)} para você me pagar. Dá para acertar no Rachadinha: ${url}`;
  const warnings: string[] = [];
  let emailSent = false;
  let pushSent = 0;
  const sendEmail = recipient.guestGroupId === null;

  if (sendEmail && deps.secrets.resendApiKey && deps.secrets.resendFromEmail) {
    try {
      await deps.notifications.sendEmail(recipient.email, `Lembrete de acerto · ${ledger.group.name}`, text);
      emailSent = true;
    } catch (error) {
      console.error('Reminder email failed', error);
      warnings.push('O e-mail não foi enviado.');
    }
  }

  const subscriptions = await deps.pushSubscriptions.listForUser(recipient.id);
  for (const saved of subscriptions) {
    try {
      const subscription = JSON.parse(saved.subscription) as { endpoint: string; expirationTime: number | null; keys: { p256dh: string; auth: string } };
      if (!validPushEndpoint(subscription.endpoint)) {
        await deps.pushSubscriptions.removeEndpoint(saved.endpoint);
        warnings.push('Uma inscrição push inválida foi removida.');
        continue;
      }
      const status = await deps.notifications.sendPush(subscription, {
        title: `Acerto pendente · ${ledger.group.name}`,
        body: `${formatBRL(transfer.cents)} para pagar a ${user.name}.`,
        url,
      });
      if (status === 404 || status === 410) {
        await deps.pushSubscriptions.removeEndpoint(saved.endpoint);
      } else if (status >= 200 && status < 300) {
        pushSent++;
      } else {
        warnings.push('Uma notificação push não foi entregue.');
      }
    } catch (error) {
      console.error('Reminder push failed', error);
      warnings.push('Uma notificação push não foi entregue.');
    }
  }

  if (!emailSent && pushSent === 0) {
    if (warnings.length) throw invalid(`${warnings[0]} Confira a configuração ou peça à pessoa para ativar as notificações.`, 'reminderFailed');
    throw invalid('Essa pessoa ainda não tem e-mail notificável nem ativou notificações push.', 'reminderNoChannel');
  }
  if (sendEmail && !deps.secrets.resendApiKey) warnings.push('E-mail não configurado; foi enviado apenas push.');
  if (subscriptions.length === 0) warnings.push('Push não ativado neste aparelho.');
  return { emailSent, pushSent, warnings };
}
