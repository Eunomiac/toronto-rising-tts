import { useState } from "react";
import { CHARACTERS, STORYTELLER_KEY, type CompanionUser } from "./identity";

export function LoginView({ onChoose }: { onChoose: (user: CompanionUser) => void }) {
  const [choice, setChoice] = useState<CompanionUser>("aishe");
  return (
    <main className="companion-login">
      <h1>Toronto Rising</h1>
      <p>Choose your character, or enter as Storyteller to open any game.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onChoose(choice);
        }}
      >
        <label>
          Character
          <select value={choice} onChange={(event) => setChoice(event.target.value as CompanionUser)}>
            {CHARACTERS.map((character) => (
              <option key={character.key} value={character.key}>{character.label}</option>
            ))}
            <option value={STORYTELLER_KEY}>Storyteller</option>
          </select>
        </label>
        <button type="submit">Enter</button>
      </form>
    </main>
  );
}
