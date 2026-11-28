import { normalizeEmoji, PHOTO_MAX_BYTES, PHOTO_TOKEN_PATTERN, sniffPhoto } from '@rachadinha/shared';
import { invalid, notFound } from '../../domain/domain-error';
import type { Group, User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function fromBase64(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Saves a new photo and returns its token. The browser already cut it square and small. */
async function storePhoto(deps: Dependencies, bytes: Uint8Array): Promise<string> {
  if (bytes.length === 0) throw invalid('Escolha uma foto.', 'photoFile');
  if (bytes.length > PHOTO_MAX_BYTES) throw invalid('A foto ficou grande demais. Tente outra.', 'photoSize');
  const mimeType = sniffPhoto(bytes);
  if (!mimeType) throw invalid('Esse arquivo não parece uma foto. Use JPG, PNG ou WebP.', 'photoType');
  const token = deps.random.token(32);
  await deps.photos.save(token, { mimeType, data: toBase64(bytes) }, deps.clock.now().toISOString());
  return token;
}

export function cleanEmoji(raw: string | null | undefined): string | null {
  const emoji = normalizeEmoji(raw);
  if (emoji === 'invalid') throw invalid('Escolha um emoji só.', 'emoji');
  return emoji;
}

export async function setMyPhoto(deps: Dependencies, user: User, bytes: Uint8Array) {
  const token = await storePhoto(deps, bytes);
  const updated = await deps.users.update(user.id, { avatarPhoto: token });
  if (user.avatarPhoto) await deps.photos.delete(user.avatarPhoto);
  return updated;
}

export async function removeMyPhoto(deps: Dependencies, user: User) {
  if (!user.avatarPhoto) return user;
  const updated = await deps.users.update(user.id, { avatarPhoto: null });
  await deps.photos.delete(user.avatarPhoto);
  return updated;
}

/** Any member can change the group photo or emoji (like the cover of a WhatsApp group). */
async function groupForMember(deps: Dependencies, user: User, groupId: number): Promise<Group> {
  if (user.guestGroupId !== null && user.guestGroupId !== groupId) throw notFound(MESSAGES.groupNotFound, 'group');
  const group = await deps.groups.findById(groupId);
  if (!group) throw notFound(MESSAGES.groupNotFound, 'group');
  const members = await deps.groups.members(groupId);
  if (!members.some((m) => m.userId === user.id)) throw notFound(MESSAGES.groupNotFound, 'group');
  return group;
}

export async function setGroupPhoto(deps: Dependencies, user: User, groupId: number, bytes: Uint8Array) {
  const group = await groupForMember(deps, user, groupId);
  const token = await storePhoto(deps, bytes);
  await deps.groups.update(groupId, { photo: token });
  if (group.photo) await deps.photos.delete(group.photo);
  return token;
}

export async function removeGroupPhoto(deps: Dependencies, user: User, groupId: number) {
  const group = await groupForMember(deps, user, groupId);
  if (!group.photo) return;
  await deps.groups.update(groupId, { photo: null });
  await deps.photos.delete(group.photo);
}

export async function setGroupEmoji(deps: Dependencies, user: User, groupId: number, raw: string | null) {
  await groupForMember(deps, user, groupId);
  await deps.groups.update(groupId, { emoji: cleanEmoji(raw) });
}

export async function readPhoto(deps: Dependencies, token: string) {
  if (!PHOTO_TOKEN_PATTERN.test(token)) throw notFound('Foto não encontrada.', 'photo');
  const photo = await deps.photos.find(token);
  if (!photo) throw notFound('Foto não encontrada.', 'photo');
  return { mimeType: photo.mimeType, bytes: fromBase64(photo.data) };
}
