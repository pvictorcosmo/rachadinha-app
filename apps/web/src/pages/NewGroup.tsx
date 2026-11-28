import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Icon, TopBar } from '../ui/kit';

/** Creates a group. People without an account are added by name and claim it later via the invite link. */
export function NewGroup() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [people, setPeople] = useState<string[]>(['']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { id } = await api.createGroup(name, people.map((p) => p.trim()).filter(Boolean));
      navigate(`/grupos/${id}`, { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="screen">
      <TopBar title="Novo grupo" back="/" />
      <form className="content" onSubmit={submit}>
        <label className="field">
          Nome do grupo
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="República Casa Amarela" autoFocus />
        </label>
        <div className="field">
          Quem mais está no grupo?
          <span style={{ fontWeight: 400, color: 'var(--mudo)', fontSize: 13 }}>Você já está. Depois é só mandar o link de convite.</span>
        </div>
        {people.map((person, i) => (
          <label key={i} className="field">
            <span className="sr-only">Pessoa {i + 1}</span>
            <input
              className="input"
              value={person}
              placeholder={['Ana', 'Bruno', 'Diego'][i % 3]}
              onChange={(e) => setPeople((list) => list.map((p, j) => (j === i ? e.target.value : p)))}
            />
          </label>
        ))}
        <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={() => setPeople((list) => [...list, ''])}>
          <Icon name="plus" size={16} /> Mais uma pessoa
        </button>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div style={{ flex: 1 }} />
        <button className="btn" disabled={busy || !name.trim()}>
          {busy ? 'Criando…' : 'Criar grupo'}
        </button>
      </form>
    </main>
  );
}
