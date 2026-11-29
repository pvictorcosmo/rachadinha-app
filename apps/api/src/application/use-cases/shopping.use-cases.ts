import { formatItemName, type ShoppingListResponse } from '@rachadinha/shared';
import { invalid, notFound } from '../../domain/domain-error';
import type { Member, User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';

const MAX_PENDING_ITEMS = 200;

/** The shared list belongs to the group: any member adds, checks, unchecks or removes items. */
async function membership(deps: Dependencies, user: User, groupId: number): Promise<{ me: Member; members: Member[] }> {
  if (user.guestGroupId !== null && user.guestGroupId !== groupId) throw notFound(MESSAGES.groupNotFound, 'group');
  const group = await deps.groups.findById(groupId);
  if (!group) throw notFound(MESSAGES.groupNotFound, 'group');
  const members = await deps.groups.members(groupId);
  const me = members.find((m) => m.userId === user.id);
  if (!me) throw notFound(MESSAGES.groupNotFound, 'group');
  return { me, members };
}

async function itemOf(deps: Dependencies, groupId: number, itemId: number) {
  const item = await deps.shopping.find(itemId);
  if (!item || item.groupId !== groupId) throw notFound('Esse item não está mais na lista.', 'shoppingItem');
  return item;
}

export async function shoppingList(deps: Dependencies, user: User, groupId: number): Promise<ShoppingListResponse> {
  const { me, members } = await membership(deps, user, groupId);
  const nameOf = (id: number) => (id === me.id ? 'Você' : (members.find((m) => m.id === id)?.name ?? 'Alguém'));
  const items = await deps.shopping.list(groupId);
  return {
    pendingCount: items.filter((i) => !i.boughtAt).length,
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      addedByName: nameOf(i.addedByMember),
      addedByMe: i.addedByMember === me.id,
      createdAt: i.createdAt,
      bought: i.boughtAt && i.boughtByMember !== null ? { byName: nameOf(i.boughtByMember), byMe: i.boughtByMember === me.id, at: i.boughtAt } : null,
    })),
  };
}

export async function addShoppingItem(deps: Dependencies, user: User, groupId: number, rawName: string) {
  const { me } = await membership(deps, user, groupId);
  const name = formatItemName(rawName.trim().replace(/\s+/g, ' ')).slice(0, 60);
  if (!name) throw invalid('Diga o que precisa comprar.', 'shoppingName');
  if ((await deps.shopping.countPending(groupId)) >= MAX_PENDING_ITEMS) throw invalid('A lista já tem 200 itens. Marque ou apague alguns antes.', 'shoppingFull');
  await deps.shopping.add({ groupId, name, addedByMember: me.id, createdAt: deps.clock.now().toISOString() });
  return shoppingList(deps, user, groupId);
}

export async function markShoppingItem(deps: Dependencies, user: User, groupId: number, itemId: number, bought: boolean) {
  const { me } = await membership(deps, user, groupId);
  const item = await itemOf(deps, groupId, itemId);
  if (bought && !item.boughtAt) await deps.shopping.setBought(item.id, me.id, deps.clock.now().toISOString());
  if (!bought && item.boughtAt) await deps.shopping.setBought(item.id, null, null);
  return shoppingList(deps, user, groupId);
}

export async function removeShoppingItem(deps: Dependencies, user: User, groupId: number, itemId: number) {
  await membership(deps, user, groupId);
  const item = await itemOf(deps, groupId, itemId);
  await deps.shopping.remove(item.id);
  return shoppingList(deps, user, groupId);
}

export async function clearBoughtItems(deps: Dependencies, user: User, groupId: number) {
  await membership(deps, user, groupId);
  await deps.shopping.removeBought(groupId);
  return shoppingList(deps, user, groupId);
}
