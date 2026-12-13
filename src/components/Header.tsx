import { useState, type FormEvent } from 'react';
import { Check, Clapperboard } from 'lucide-react';

interface HeaderProps {
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  onGoHome: () => void;
}

export function Header({ apiKey, onSaveApiKey, onGoHome }: HeaderProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <header className="bg-[#141418] border-b border-[#272732] px-6 py-4">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-2.5 text-left font-display text-lg font-semibold tracking-tight text-[#01b4e4] hover:text-[#40ccf2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Clapperboard className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>TMDB Episode Browser</span>
        </button>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <label
            htmlFor="api-key-input"
            className="text-xs font-medium text-[#8e90a6] whitespace-nowrap shrink-0 hidden xs:inline sm:inline"
          >
            Clé API TMDB
          </label>
          <input
            id="api-key-input"
            type="password"
            value={draftKey}
            onChange={e => setDraftKey(e.target.value)}
            aria-label="Clé API TMDB"
            placeholder="Clé API TMDB..."
            autoComplete="off"
            className="flex-1 min-w-0 sm:w-64 bg-[#0d0d10] border border-[#2c2c38] rounded-lg px-3 py-2 text-sm text-[#e6e7ef] placeholder:text-[#66687c] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 bg-[#20202a] hover:bg-[#2a2a36] border border-[#323240] text-[#e6e7ef] text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                <span>Sauvegardé</span>
              </>
            ) : (
              <span>Sauvegarder</span>
            )}
          </button>
        </form>
      </div>
    </header>
  );
}
