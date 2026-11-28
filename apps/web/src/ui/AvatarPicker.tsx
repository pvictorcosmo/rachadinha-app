import { useId, useRef, useState } from 'react';
import { preparePhoto } from '../lib/photo';
import { Avatar, Icon, useToast } from './kit';

/**
 * "Foto ou emoji" card, for a person (Conta) or a group (configurações do grupo).
 * Picking a photo opens the gallery or the camera on the phone; the photo is cut square before upload.
 */
export function AvatarPicker({
  title,
  hint,
  name,
  square = false,
  me = false,
  photoUrl,
  emoji,
  emojis,
  onPhoto,
  onRemovePhoto,
  onEmoji,
}: {
  title: string;
  hint: string;
  name: string;
  square?: boolean;
  me?: boolean;
  photoUrl: string | null;
  emoji: string | null;
  emojis: string[];
  onPhoto: (photo: Blob) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
  onEmoji: (emoji: string | null) => Promise<void>;
}) {
  const toast = useToast();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'photo' | 'emoji' | null>(null);
  const choices = emoji && !emojis.includes(emoji) ? [emoji, ...emojis] : emojis;

  async function run(kind: 'photo' | 'emoji', action: () => Promise<void>, done: string) {
    setBusy(kind);
    try {
      await action();
      toast(done);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function pick(file: File | undefined) {
    if (input.current) input.current.value = '';
    if (!file) return;
    await run('photo', async () => onPhoto(await preparePhoto(file)), 'Foto salva');
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="picker-head">
        <Avatar name={name} size="lg" square={square} me={me} photo={photoUrl} emoji={emoji} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <b style={{ fontSize: 17 }}>{title}</b>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 14 }}>
            {hint}
          </p>
        </div>
      </div>
      <div className="picker-actions">
        <input id={inputId} ref={input} className="sr-only" type="file" accept="image/*" onChange={(e) => void pick(e.target.files?.[0])} />
        <label htmlFor={inputId} className={`btn ${photoUrl ? 'outline' : ''}`} style={{ cursor: 'pointer', ...(busy ? { opacity: 0.6, pointerEvents: 'none' } : {}) }} aria-disabled={busy !== null}>
          <Icon name="camera" size={18} />
          {busy === 'photo' ? 'Enviando…' : photoUrl ? 'Trocar foto' : 'Escolher foto'}
        </label>
        {photoUrl && (
          <button type="button" className="btn outline" disabled={busy !== null} onClick={() => void run('photo', onRemovePhoto, 'Foto removida')}>
            Remover foto
          </button>
        )}
      </div>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend className="muted" style={{ fontSize: 14, padding: 0, marginBottom: 8 }}>
          {photoUrl ? 'Sem foto, aparece o emoji:' : 'Ou escolha um emoji:'}
        </legend>
        <div className="emoji-grid">
          <button type="button" className="initials" aria-pressed={!emoji} aria-label="Sem emoji, usar as iniciais" disabled={busy !== null} onClick={() => void run('emoji', () => onEmoji(null), 'Iniciais de volta')}>
            Aa
          </button>
          {choices.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={emoji === choice}
              aria-label={`Usar o emoji ${choice}`}
              disabled={busy !== null}
              onClick={() => void run('emoji', () => onEmoji(choice), 'Emoji salvo')}
            >
              {choice}
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
