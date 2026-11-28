import { forbidden, invalid, notFound } from '../../domain/domain-error';
import type { User } from '../../domain/entities';
import type { ReceiptItem } from '@rachadinha/shared';
import type { Dependencies } from '../ports/dependencies';
import { loadLedger } from './ledger.service';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function extractReceipt(
  deps: Dependencies,
  user: User,
  groupId: number,
  bytes: Uint8Array,
  mimeType: string,
  details: { bytes: Uint8Array; mimeType: string }[] = [],
): Promise<{ receiptId: string; items: ReceiptItem[] }> {
  const { me } = await loadLedger(deps, user, groupId);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) throw invalid('Envie uma imagem JPG, PNG ou WebP.', 'receiptType');
  if (bytes.byteLength === 0 || bytes.byteLength > 8 * 1024 * 1024) throw invalid('A imagem precisa ter até 8 MB.', 'receiptSize');

  const receiptId = deps.random.token(32);
  const objectKey = `receipts/${receiptId}`;
  await deps.receiptGateway.store(objectKey, bytes, mimeType);
  try {
    const items = await deps.receiptGateway.extract(bytes, mimeType, details);
    await deps.receipts.create({ id: receiptId, groupId, memberId: me.id, objectKey, mimeType, createdAt: deps.clock.now().toISOString() });
    return { receiptId, items };
  } catch (error) {
    try {
      await deps.receiptGateway.delete(objectKey);
    } catch (cleanupError) {
      console.error('Could not remove receipt after failed extraction', cleanupError);
    }
    throw error;
  }
}

export async function receiptImage(deps: Dependencies, user: User, groupId: number, receiptId: string) {
  await loadLedger(deps, user, groupId);
  const receipt = await deps.receipts.find(receiptId);
  if (!receipt || receipt.groupId !== groupId) throw notFound('Recibo não encontrado.', 'receipt');
  const image = await deps.receiptGateway.read(receipt.objectKey);
  if (!image) throw notFound('A imagem do recibo não está mais disponível.', 'receiptImage');
  return image;
}

export async function deleteReceipt(deps: Dependencies, user: User, groupId: number, receiptId: string) {
  const { group, me } = await loadLedger(deps, user, groupId);
  const receipt = await deps.receipts.find(receiptId);
  if (!receipt || receipt.groupId !== groupId) throw notFound('Recibo não encontrado.', 'receipt');
  if (receipt.memberId !== me.id && group.createdBy !== user.id) throw forbidden('Só quem anexou o recibo ou quem criou o grupo pode apagá-lo.', 'receiptOwner');
  await deps.receiptGateway.delete(receipt.objectKey);
  await deps.receipts.delete(receiptId);
}
