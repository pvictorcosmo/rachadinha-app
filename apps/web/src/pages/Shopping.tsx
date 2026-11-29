import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ShoppingItemView, ShoppingListResponse } from '@rachadinha/shared';
import { api } from '../lib/api';
import { ErrorState, Icon, Loading, relativeTime, TopBar, useData, useToast } from '../ui/kit';

/**
 * Lista de compras do grupo: anyone writes what is missing when they remember;
 * whoever buys taps the circle, and everyone sees who bought it.
 */
export function ShoppingPage() {
  const groupId = Number(useParams().groupId);
  const toast = useToast();
  const group = useData(() => api.group(groupId), [groupId]);
  const initial = useData(() => api.shopping(groupId), [groupId]);
  const [list, setList] = useState<ShoppingListResponse | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<number | 'add' | 'clear' | null>(null);

  useEffect(() => {
    if (initial.data) setList(initial.data);
  }, [initial.data]);

  const back = `/grupos/${groupId}`;
  const title = group.data?.name ?? 'Lista de compras';
  if (!list && (initial.loading || group.loading)) return <main className="screen"><TopBar title={title} back={back} /><Loading /></main>;
  if (!list) return <main className="screen"><TopBar title={title} back={back} /><ErrorState message={initial.error ?? ''} retry={initial.reload} /></main>;

  async function act(key: number | 'add' | 'clear', call: () => Promise<ShoppingListResponse>, done?: string) {
    setBusy(key);
    try {
      setList(await call());
      if (done) toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    if (await act('add', () => api.addShoppingItem(groupId, name))) setName('');
  }

  const pending = list.items.filter((i) => !i.bought);
  const bought = list.items.filter((i) => i.bought);
  const mineBought = bought.filter((i) => i.bought?.byMe);
  const expenseLink = `/grupos/${groupId}/nova-despesa?categoria=mercado&descricao=${encodeURIComponent(mineBought.length === 1 ? mineBought[0].name : 'Mercado')}`;

  return (
    <main className="screen">
      <TopBar title={title} back={back} />
      <div className="content">
        <div>
          <h1 className="page-title" style={{ fontSize: 26 }}>
            Lista de compras
          </h1>
          <p className="page-sub" style={{ margin: '4px 0 0' }}>
            Lembrou de algo? Coloque aqui. Quem comprar, marca.
          </p>
        </div>

        <h2 className="section-label">Para comprar{pending.length ? ` · ${pending.length}` : ''}</h2>
        {pending.length === 0 ? (
          <div className="card empty">Nada faltando por enquanto.<br />Escreva embaixo o que precisa comprar.</div>
        ) : (
          <ul className="card flush shop-list" aria-label="Para comprar">
            {pending.map((item) => (
              <ShopRow key={item.id} item={item} busy={busy === item.id} onToggle={() => void act(item.id, () => api.markShoppingItem(groupId, item.id, true))} onRemove={() => void act(item.id, () => api.removeShoppingItem(groupId, item.id), 'Item apagado')} />
            ))}
          </ul>
        )}

        {bought.length > 0 && (
          <>
            <h2 className="section-label">Comprados · {bought.length}</h2>
            <ul className="card flush shop-list" aria-label="Comprados">
              {bought.map((item) => (
                <ShopRow key={item.id} item={item} busy={busy === item.id} onToggle={() => void act(item.id, () => api.markShoppingItem(groupId, item.id, false))} onRemove={() => void act(item.id, () => api.removeShoppingItem(groupId, item.id), 'Item apagado')} />
              ))}
            </ul>
            {mineBought.length > 0 && (
              <Link to={expenseLink} className="btn lime">
                Lançar o que você comprou
              </Link>
            )}
            <button type="button" className="btn outline" disabled={busy !== null} onClick={() => void act('clear', () => api.clearBoughtItems(groupId), 'Comprados removidos da lista')}>
              Limpar comprados
            </button>
          </>
        )}
      </div>

      <form className="bottom-bar shop-add" onSubmit={(e) => void add(e)}>
        <label htmlFor="shop-name" className="sr-only">
          O que precisa comprar?
        </label>
        <input
          id="shop-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="O que está faltando?"
          autoCapitalize="sentences"
          enterKeyHint="done"
          maxLength={60}
        />
        <button className="shop-add-btn" aria-label="Colocar na lista" disabled={!name.trim() || busy === 'add'}>
          <Icon name="plus" size={22} strokeWidth={2.2} />
        </button>
      </form>
    </main>
  );
}

function ShopRow({ item, busy, onToggle, onRemove }: { item: ShoppingItemView; busy: boolean; onToggle: () => void; onRemove: () => void }) {
  const done = !!item.bought;
  return (
    <li className={`row shop-row ${done ? 'done' : ''}`}>
      <button type="button" className="shop-check" aria-pressed={done} disabled={busy} onClick={onToggle} aria-label={done ? `Desmarcar ${item.name}` : `Marcar ${item.name} como comprado`}>
        <span aria-hidden="true">{done && <Icon name="check" size={16} strokeWidth={2.4} />}</span>
      </button>
      <span className="grow">
        <span className="title">{item.name}</span>
        <span className="sub">
          {item.bought ? `${item.bought.byMe ? 'Você comprou' : `${item.bought.byName} comprou`} · ${relativeTime(item.bought.at)}` : `${item.addedByMe ? 'Você colocou' : `${item.addedByName} colocou`} · ${relativeTime(item.createdAt)}`}
        </span>
      </span>
      <button type="button" className="icon-btn shop-remove" aria-label={`Apagar ${item.name}`} disabled={busy} onClick={onRemove}>
        <Icon name="trash" size={18} />
      </button>
    </li>
  );
}
