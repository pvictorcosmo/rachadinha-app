import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CATEGORIES, formatBRL, parseAmountToCents, type GroupDetail, type ReceiptItem } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Loading, TopBar, useData, useToast } from '../ui/kit';

type Allocation = 'personal' | 'everyone' | 'selected';
interface DraftItem extends ReceiptItem {
  key: number;
  include: boolean;
  amountText: string;
  allocation: Allocation;
  memberIds: number[];
  payerMemberId: number;
}

function amountInput(cents: number) {
  return (cents / 100).toFixed(2).replace('.', ',');
}

async function createReceiptDetailCrops(file: File): Promise<Blob[]> {
  const image = await createImageBitmap(file);
  try {
    const horizontal = image.width >= image.height;
    const length = horizontal ? image.width : image.height;
    const cropLength = Math.ceil(length * 0.4);
    const starts = [0, Math.round(length * 0.3), length - cropLength];
    const crops: Blob[] = [];

    for (const start of starts) {
      const sx = horizontal ? start : 0;
      const sy = horizontal ? 0 : start;
      const sw = horizontal ? cropLength : image.width;
      const sh = horizontal ? image.height : cropLength;
      const scale = Math.min(1, 1800 / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível preparar os detalhes da foto. Tente outra imagem.');
      context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const crop = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!crop) throw new Error('Não foi possível preparar os detalhes da foto. Tente outra imagem.');
      crops.push(crop);
    }

    return crops;
  } finally {
    image.close();
  }
}

export function ReceiptImport() {
  const groupId = Number(useParams().groupId);
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);
  if (loading && !group) return <main className="screen"><TopBar title="Ler recibo" back={`/grupos/${groupId}`} /><Loading /></main>;
  if (error || !group) return <main className="screen"><TopBar title="Ler recibo" back={`/grupos/${groupId}`} /><ErrorState message={error ?? ''} retry={reload} /></main>;
  return <ReceiptReview group={group} />;
}

function ReceiptReview({ group }: { group: GroupDetail }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [receiptId, setReceiptId] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(0);
  const [createdKeys, setCreatedKeys] = useState<number[]>([]);

  useEffect(() => {
    if (receiptId) {
      setPreviewUrl(api.receiptImageUrl(group.id, receiptId));
      return;
    }
    if (!file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, group.id, receiptId]);

  async function extract() {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('A imagem precisa ter até 8 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const detailCrops = await createReceiptDetailCrops(file);
      const result = await api.extractReceipt(group.id, file, detailCrops);
      setReceiptId(result.receiptId);
      setItems(result.items.map((item, index) => ({
        ...item,
        key: index,
        include: true,
        amountText: amountInput(item.amountCents),
        allocation: 'everyone',
        memberIds: group.members.map((member) => member.id),
        payerMemberId: group.meMemberId,
      })));
      setFile(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    if (!receiptId || !confirm('Descartar esta leitura e apagar a foto armazenada?')) return;
    setBusy(true);
    try {
      await api.deleteReceipt(group.id, receiptId);
      setReceiptId('');
      setItems([]);
      setFile(null);
      setCreated(0);
      setCreatedKeys([]);
      toast('Recibo apagado');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function updateItem(key: number, patch: Partial<DraftItem>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const selected = items.filter((item) => item.include && !createdKeys.includes(item.key));
    if (!selected.length) {
      setError('Marque pelo menos um item para lançar.');
      return;
    }
    const invalidItem = selected.find((item) =>
      !item.description.trim() ||
      !parseAmountToCents(item.amountText) ||
      (item.allocation === 'selected' && item.memberIds.length === 0),
    );
    if (invalidItem) {
      setError(`Confira a descrição, o valor e as pessoas de "${invalidItem.description || 'um item'}".`);
      return;
    }

    setBusy(true);
    setError('');
    let completed = 0;
    try {
      for (const item of selected) {
        const amountCents = parseAmountToCents(item.amountText)!;
        const participantIds = item.allocation === 'personal'
          ? [group.meMemberId]
          : item.allocation === 'everyone'
            ? []
            : item.memberIds;
        await api.createExpense(group.id, {
          description: item.description.trim(),
          amountCents,
          spentOn: new Date().toLocaleDateString('sv-SE'),
          category: item.category,
          payers: [{ memberId: item.payerMemberId, cents: amountCents }],
          splitMode: 'equal',
          everyone: item.allocation === 'everyone',
          participants: participantIds.map((memberId) => ({ memberId, value: 1 })),
          receiptId,
        });
        completed++;
        setCreated((count) => count + 1);
        setCreatedKeys((keys) => [...keys, item.key]);
      }
      toast(`${completed} ${completed === 1 ? 'despesa lançada' : 'despesas lançadas'}`);
      navigate(`/grupos/${group.id}`, { replace: true });
    } catch (e) {
      setError(completed
        ? `${completed} itens foram lançados antes do erro. ${(e as Error).message}`
        : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectedCount = items.filter((item) => item.include && !createdKeys.includes(item.key)).length;
  const totalCents = items.filter((item) => item.include && !createdKeys.includes(item.key)).reduce((total, item) => total + (parseAmountToCents(item.amountText) ?? 0), 0);

  return (
    <main className="screen">
      <TopBar title="Ler recibo" back={`/grupos/${group.id}`} />
      <div className="content">
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, margin: '0 4px' }}>
          Envie uma foto nítida, reta e bem iluminada, preenchendo o enquadramento com o recibo. A IA analisa a foto e detalhes ampliados; confira os itens e valores antes de lançar.
        </p>
        {!receiptId && (
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="field">
              Foto do recibo (JPG, PNG ou WebP; até 8 MB)
              <input className="input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </label>
            <button type="button" className="btn" disabled={!file || busy} onClick={() => void extract()}>
              {busy ? 'Lendo recibo…' : 'Ler itens com IA'}
            </button>
          </section>
        )}

        {previewUrl && (
          <img src={previewUrl} alt="Recibo enviado" style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 16, background: '#fff' }} />
        )}

        {items.length > 0 && (
          <form id="receipt-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span><b>{selectedCount}</b> itens selecionados</span>
              <b>{formatBRL(totalCents)}</b>
            </div>
            {items.map((item) => (
              <section key={item.key} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label className="row" style={{ padding: 0 }}>
                  <input type="checkbox" checked={item.include} disabled={createdKeys.includes(item.key)} onChange={(event) => updateItem(item.key, { include: event.target.checked })} aria-label={`Incluir ${item.description}`} />
                  <span className="grow">
                    <span className="sub">Descrição</span>
                    <input className="input" value={item.description} maxLength={80} disabled={createdKeys.includes(item.key)} onChange={(event) => updateItem(item.key, { description: event.target.value })} />
                  </span>
                </label>
                {createdKeys.includes(item.key) && <span className="pos" style={{ fontSize: 13 }}>Despesa lançada</span>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <label className="field" style={{ flex: 1 }}>
                    Valor
                    <input className="input" inputMode="decimal" value={item.amountText} disabled={createdKeys.includes(item.key)} onChange={(event) => updateItem(item.key, { amountText: event.target.value.replace(/[^\d.,]/g, '') })} />
                  </label>
                  <label className="field" style={{ flex: 1 }}>
                    Categoria
                    <select className="input" value={item.category} disabled={createdKeys.includes(item.key)} onChange={(event) => updateItem(item.key, { category: event.target.value })}>
                      {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field">
                  Quem pagou?
                  <select className="input" value={item.payerMemberId} disabled={createdKeys.includes(item.key)} onChange={(event) => updateItem(item.key, { payerMemberId: Number(event.target.value) })}>
                    {group.members.map((member) => <option key={member.id} value={member.id}>{member.isMe ? 'Você' : member.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  Como dividir?
                  <select
                    className="input"
                    value={item.allocation}
                    disabled={createdKeys.includes(item.key)}
                    onChange={(event) => updateItem(item.key, {
                      allocation: event.target.value as Allocation,
                      memberIds: event.target.value === 'personal' ? [group.meMemberId] : item.memberIds,
                    })}
                  >
                    <option value="personal">Só meu</option>
                    <option value="everyone">Igual para todo o grupo</option>
                    <option value="selected">Igual para pessoas específicas</option>
                  </select>
                </label>
                {item.allocation === 'selected' && group.members.map((member) => (
                  <label key={member.id} className="row" style={{ padding: '4px 0' }}>
                    <input
                      type="checkbox"
                      checked={item.memberIds.includes(member.id)}
                      disabled={createdKeys.includes(item.key)}
                      onChange={(event) => updateItem(item.key, {
                        memberIds: event.target.checked
                          ? [...item.memberIds, member.id]
                          : item.memberIds.filter((id) => id !== member.id),
                      })}
                    />
                    <Avatar name={member.name} size="sm" me={member.isMe} of={member} />
                    <span>{member.isMe ? 'Você' : member.name}</span>
                  </label>
                ))}
                {item.confidence < 0.65 && <span className="muted" style={{ fontSize: 12 }}>Confira com atenção: a leitura deste item pode estar imprecisa.</span>}
              </section>
            ))}
            <button type="button" className="btn outline" disabled={busy} onClick={() => void discard()}>Descartar recibo e apagar foto</button>
          </form>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}
      </div>
      {items.length > 0 && (
        <div className="bottom-bar">
          <span className="muted" style={{ fontSize: 13 }}>{group.name} · a IA não lança nada sem sua confirmação</span>
          <button className="btn" form="receipt-form" disabled={busy || selectedCount === 0}>
            {busy ? (created ? `Lançando ${created}…` : 'Aguarde…') : `Lançar ${selectedCount} ${selectedCount === 1 ? 'despesa' : 'despesas'}`}
          </button>
        </div>
      )}
    </main>
  );
}
