import { useState } from 'react';
import { NAME_MAX } from '../sim/limits';
import { cleanName } from '../sim/sanitize';
import { randomOwnerName, randomStoreName } from './names';
import { saveProfile } from './profile';
import { simClient } from './simClient';
import { useGame } from './store';

/** A new game starts here: name yourself and the shop. Random suggestions sit in the boxes as placeholders; leave one empty to use it. */
export function NamePrompt() {
  const named = useGame((s) => s.snap?.named);
  if (named !== false) return null;
  return <NameCard />;
}

function NameCard() {
  // The player's own name is asked once for the whole campaign; later scenarios only ask for the shop's.
  const known = useGame((s) => s.profile.playerName);
  const scenario = useGame((s) => s.snap?.scenario);
  const [owner, setOwner] = useState('');
  const [store, setStore] = useState('');
  const [hint, setHint] = useState(() => ({ owner: randomOwnerName(), store: randomStoreName() }));
  const go = () => {
    const name = known ?? (cleanName(owner) || hint.owner);
    if (!known) { const profile = { v: 1 as const, playerName: name }; useGame.setState({ profile }); saveProfile(profile); }
    simClient.send({ t: 'setNames', owner: name, store: cleanName(store) || hint.store });
  };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter') go(); };
  return (
    <div className="modal" role="dialog" aria-label="New game">
      <div className="card namecard">
        <h2>{known ? `${scenario?.name ?? 'A new bookshop'}, ${scenario?.city ?? ''}` : 'A new bookshop'}</h2>
        {known ? <p className="muted">Playing as {known}. You can change your name in the Store window.</p> : (
          <label>Your name
            <input autoFocus value={owner} maxLength={NAME_MAX} placeholder={hint.owner} onChange={(e) => setOwner(e.target.value)} onKeyDown={onKey} />
          </label>
        )}
        <label>Name of your shop
          <input autoFocus={!!known} value={store} maxLength={NAME_MAX} placeholder={hint.store} onChange={(e) => setStore(e.target.value)} onKeyDown={onKey} />
        </label>
        <p className="muted">Leave a box empty to use the suggestion in it. You can change the names later in the Store window.</p>
        <div className="namebtns">
          <button onClick={() => setHint({ owner: randomOwnerName(), store: randomStoreName() })} title="Suggest other names">🎲 Other suggestions</button>
          <button className="primary" onClick={go}>Start</button>
        </div>
      </div>
    </div>
  );
}

/** Changing them later: two boxes that apply on Enter or when you click away. */
export function NamesSection() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const apply = (owner: string, store: string) => {
    simClient.send({ t: 'setNames', owner, store });
    // Your name follows you into every scenario.
    if (owner !== snap.playerName) { const profile = { v: 1 as const, playerName: owner }; useGame.setState({ profile }); saveProfile(profile); }
  };
  return (
    <div className="namesection">
      <label>Your name
        <CommitInput key={`o${snap.playerName}`} value={snap.playerName} onCommit={(v) => apply(v, snap.storeName)} />
      </label>
      <label>Shop name
        <CommitInput key={`s${snap.storeName}`} value={snap.storeName} onCommit={(v) => apply(snap.playerName, v)} />
      </label>
    </div>
  );
}

/** A text box that keeps what you type until Enter or blur, then applies it (an empty box snaps back). */
function CommitInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = () => { const v = cleanName(draft); if (v && v !== value) onCommit(v); else setDraft(value); };
  return (
    <input value={draft} maxLength={NAME_MAX} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { setDraft(value); e.currentTarget.blur(); } }} />
  );
}
