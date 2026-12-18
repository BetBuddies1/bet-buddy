import { activityOptions, topicOptions } from '../game/categories';
import { partyActivityCount } from '../game/questionOrdering';
import type { SetupStep } from '../game/setupTypes';
import type { CategoryId } from '../game/types';

const roundCountOptions = [6, 8, 10] as const;
const standardPlayerCountOptions = [4, 6, 8] as const;
const exceptionPlayerCountOptions = [5, 7] as const;

type SetupScreenProps = {
  jokerEnabled: boolean;
  onToggleJoker: () => void;
  duplicatePlayerNameWarning: string | null;
  onBackToPlayers: () => void;
  onChoosePlayerCount: (count: number) => void;
  onChooseQuestionLevel: (includeSpecialQuestions: boolean) => void;
  onChooseRoundCount: (count: number) => void;
  onContinueToRules: () => void;
  onPrepareTeams: () => void;
  onSelectGroup: (group: 'topics' | 'games', enabled: boolean) => void;
  onToggleCategory: (categoryId: CategoryId) => void;
  onUpdatePlayerName: (index: number, value: string) => void;
  playerCount: number | null;
  playerNames: string[];
  includeSpecialQuestions: boolean;
  roundCount: number;
  selectedCategories: CategoryId[];
  setupStep: SetupStep;
};

export function SetupScreen({
  jokerEnabled,
  onToggleJoker,
  duplicatePlayerNameWarning,
  onBackToPlayers,
  onChoosePlayerCount,
  onChooseQuestionLevel,
  onChooseRoundCount,
  onContinueToRules,
  onPrepareTeams,
  onSelectGroup,
  onToggleCategory,
  onUpdatePlayerName,
  playerCount,
  playerNames,
  includeSpecialQuestions,
  roundCount,
  selectedCategories,
  setupStep,
}: SetupScreenProps) {
  const topics = topicOptions.filter(option => selectedCategories.includes(option.id)).length;
  const games = selectedCategories.length - topics;
  const physicalOnly = selectedCategories.every(category => category === 'koerperlich');
  const activityRounds = partyActivityCount(roundCount, games, topics > 0);
  function choices(options: typeof topicOptions) {
    return options.map(({ id, label }) => {
      const selected = selectedCategories.includes(id);
      return <button key={id} type="button" aria-pressed={selected}
        className={selected ? 'is-selected' : ''} onClick={() => onToggleCategory(id)}>
        {label}
      </button>;
    });
  }
  return (
    <section
      className={`workspace setup-screen setup-step-${setupStep}`}
      aria-label="Spieleinstellungen"
    >
      <p className="eyebrow setup-progress">Schritt {setupStep === 'players' ? '1' : '2'} von 3</p>

      {setupStep === 'players' ? (
        <>
          <section aria-labelledby="player-count-title">
            <h3 id="player-count-title">Spieleranzahl</h3>
            <div className="segmented-control number-control" aria-label="Spieleranzahl wählen">
              {standardPlayerCountOptions.map((count) => (
                <button
                  aria-pressed={playerCount === count}
                  className={playerCount === count ? 'is-selected' : ''}
                  key={count}
                  onClick={() => onChoosePlayerCount(count)}
                  type="button"
                >
                  {count} Spieler
                </button>
              ))}
            </div>
            <div className="exception-counts" aria-label="Ungerade Spieleranzahl">
              <p>Ausnahme: ungerade Spielerzahl</p>
              <div className="exception-count-grid">
                {exceptionPlayerCountOptions.map((count) => (
                  <button
                    aria-pressed={playerCount === count}
                    className={playerCount === count ? 'is-selected' : ''}
                    key={count}
                    onClick={() => onChoosePlayerCount(count)}
                    type="button"
                  >
                    {count} Spieler
                  </button>
                ))}
              </div>
            </div>
          </section>

          {playerCount !== null ? (
            <>
              <div className="player-grid">
                {playerNames.map((name, index) => (
                  <label className="field" key={`player-${index + 1}`}>
                    <span>Spieler {index + 1}</span>
                    <input
                      aria-label={`Spieler ${index + 1}`}
                      onChange={(event) => onUpdatePlayerName(index, event.target.value)}
                      value={name}
                    />
                  </label>
                ))}
              </div>
              {duplicatePlayerNameWarning !== null ? (
                <p className="setup-warning" role="status">
                  {duplicatePlayerNameWarning}
                </p>
              ) : null}
            </>
          ) : null}

          <button className="primary-action" onClick={onContinueToRules} type="button">
            Weiter zu Einstellungen
          </button>
        </>
      ) : (
        <>
          <section aria-labelledby="round-count-title">
            <h3 id="round-count-title">Spieldauer</h3>
            <div className="segmented-control number-control" aria-label="Spieldauer wählen">
              {roundCountOptions.map((count) => (
                <button
                  aria-pressed={roundCount === count}
                  className={roundCount === count ? 'is-selected' : ''}
                  key={count}
                  onClick={() => onChooseRoundCount(count)}
                  type="button"
                >
                  {count} Runden
                </button>
              ))}
            </div>
            <p className="setup-hint" aria-live="polite">
              {games === 0 ? 'Nur Fragerunden' : topics === 0 ? 'Nur Mitmachspiele'
                : `${roundCount - activityRounds} Fragerunden · ${activityRounds} Mitmachrunden`}
              {games > activityRounds && ` · ${activityRounds} von ${games} Spielen`}
            </p>
          </section>

          <section aria-labelledby="activity-title">
            <div className="activity-heading">
              <h3 id="activity-title">Mitmachspiele</h3>
              <button type="button" disabled={!topics && games === activityOptions.length}
                onClick={() => onSelectGroup('games', games !== activityOptions.length)}>
                {games === activityOptions.length ? 'Alle abwählen' : 'Alle auswählen'}
              </button>
            </div>
            <div className="category-grid activity-grid" aria-label="Mitmachspiele wählen">
              {choices(activityOptions)}
            </div>
          </section>

          <details className="topic-picker">
            <summary>Fragen <small>{topics} von {topicOptions.length} Kategorien</small></summary>
            <div className="topic-options">
              <button type="button" className="secondary-action" onClick={() => onSelectGroup('topics', true)}
                disabled={topics === topicOptions.length}>Alle Themen</button>
              <button type="button" className="secondary-action" onClick={() => onSelectGroup('topics', false)}
                disabled={!games || !topics}>Ohne Fragen</button>
            </div>
            <div className="category-grid" aria-label="Kategorien wählen">{choices(topicOptions)}</div>

            <section aria-labelledby="question-level-title">
              <h3 id="question-level-title">Fragen-Niveau</h3>
              <div className="segmented-control level-control" aria-label="Fragen-Niveau wählen">
                <button
                  aria-pressed={!includeSpecialQuestions}
                  className={!includeSpecialQuestions ? 'is-selected' : ''}
                  onClick={() => onChooseQuestionLevel(false)}
                  type="button"
                >
                  Normale Fragen
                </button>
                <button
                  aria-pressed={includeSpecialQuestions}
                  className={includeSpecialQuestions ? 'is-selected' : ''}
                  onClick={() => onChooseQuestionLevel(true)}
                  type="button"
                >
                  Auch Spezialfragen
                </button>
              </div>
              <p className="setup-hint">
                Spezialfragen sind spezielleres Wissen, z.B. Harry-Potter-Zaubersprüche.
              </p>
            </section>
          </details>

          <div className="joker-setting">
            <details>
              <summary aria-label="Risikojoker erklärt">Risikojoker <span aria-hidden="true">i</span></summary>
              <p>1× pro Team und Partie. Nach dem Erhöhen den Joker setzen und weitergeben.
                Werdet ihr überboten, behaltet ihr ihn.</p>
              <p>Geschafft? <b>+2 für euch.</b> Sonst <b>je +2 für alle anderen.</b> Ohne Joker geht es um 1 Punkt.
                Kein Joker bei körperlichen Aufgaben.</p>
            </details>
            <button type="button" role="switch" aria-label="Risikojoker" disabled={physicalOnly}
              aria-checked={jokerEnabled && !physicalOnly} onClick={onToggleJoker}>
              {jokerEnabled && !physicalOnly ? 'An' : 'Aus'}<span aria-hidden="true" />
            </button>
            {physicalOnly && <p role="status">Bei rein körperlichen Aufgaben ist der Joker aus.</p>}
          </div>

          <div className="action-row">
            <button className="secondary-action" onClick={onBackToPlayers} type="button">
              Zurück
            </button>
            <button className="primary-action" onClick={onPrepareTeams} type="button">
              Teams erstellen
            </button>
          </div>
        </>
      )}
    </section>
  );
}
