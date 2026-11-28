import { useState } from "react";
import { CHARACTERS, type CharacterKey } from "./identity";

export function LoginView({ onChoose }: { onChoose: (user: CharacterKey) => void }) {
  const [choice, setChoice] = useState<CharacterKey>("aishe");
  return (
    <main className="companion-login">
      <h1>Toronto Rising</h1>
      <p>Choose your character.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onChoose(choice);
        }}
      >
        <label>
          Character
          <select value={choice} onChange={(event) => setChoice(event.target.value as CharacterKey)}>
            {CHARACTERS.map((character) => (
              <option key={character.key} value={character.key}>{character.label}</option>
            ))}
          </select>
        </label>
        <button type="submit">Enter</button>
      </form>
    </main>
  );
}
