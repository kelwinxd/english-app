import { useEffect, useState } from 'react';
import { warmUpStage } from '@/features/avatar';
import { useChat, BackLink, CharacterPicker, ChatWindow } from '@/features/chat';
import { OccasionPicker, ScenarioRunner, type Scenario } from '@/features/scenarios';

export function Conversar() {
  const {
    meta,
    metaError,
    character,
    selectCharacter,
    correctGrammar,
    toggleGrammar,
    entries,
    stage,
    busy,
    error,
    turns,
    limitReached,
    isRecording,
    recordSeconds,
    recorderError,
    startRecording,
    stopAndSend,
    cancelRecording,
    sendText,
  } = useChat();

  const [scenario, setScenario] = useState<Scenario | null>(null);

  useEffect(warmUpStage, []);

  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col px-4 py-4">
      <BackLink />

      {scenario ? (
        <ScenarioRunner scenario={scenario} onExit={() => setScenario(null)} />
      ) : !character ? (
        <div className="flex-1 overflow-y-auto">
          <h1 className="mb-4 text-2xl font-bold">Conversar</h1>
          <OccasionPicker onPick={setScenario} />
          <CharacterPicker meta={meta} error={metaError} onSelect={selectCharacter} />
        </div>
      ) : (
        <ChatWindow
          character={character}
          turns={turns}
          correctGrammar={correctGrammar}
          onToggleGrammar={toggleGrammar}
          entries={entries}
          stage={stage}
          error={error}
          limitReached={limitReached}
          isRecording={isRecording}
          recordSeconds={recordSeconds}
          recorderError={recorderError}
          busy={busy}
          onStart={startRecording}
          onStop={stopAndSend}
          onCancel={cancelRecording}
          onSend={sendText}
        />
      )}
    </main>
  );
}
