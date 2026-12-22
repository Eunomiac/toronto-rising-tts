import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NpcProjectModal } from "./NpcProjectModal";
import { groupNpcProjects, parseNpcProjectEvents, type NpcProjectEvent } from "./npcProjectEvents";

const row = (overrides: Record<string, string> = {}): Record<string, string> => ({
  "Project Key": "sampleProject",
  "Owner Key": "lucasMerrow",
  "Event Num": "1",
  "Event Date": "Dec. 19, 2026",
  "Event Status": "UPCOMING",
  "Event Summary": "The seventh shop",
  "Event Description": "The proprietors vote.",
  "The Lead": "Ask Max.",
  "Areas of Focus": "anarchs,elysium",
  "Project Goal": "Buy out Corktown.",
  "Ambition Served": "Keep the shops.",
  "Rewards for Looting": "The shop ledgers.",
  "Means of Hijacking": "A forged delivery.",
  "Potential Encounter": "A night clerk.",
  "After Completion": "The shops stay open.",
  "Project Notes": "Watch Max.",
  "Start Date": "Oct. 1, 2026",
  "End Date": "Jan. 9, 2027",
  "Increment Num": "1",
  "Increment Unit": "Week",
  ...overrides
});

const events = (): readonly NpcProjectEvent[] => parseNpcProjectEvents([
  row({ "Event Num": "1", "Event Date": "Dec. 13, 2026", "Event Summary": "First meeting", "Event Description": "They meet at dusk." }),
  row({ "Event Num": "2", "Event Date": "Dec. 19, 2026", "Event Summary": "The seventh shop", "Event Description": "The proprietors vote." }),
  row({ "Event Num": "3", "Event Date": "Jan. 10, 2027", "Event Summary": "The vote", "Event Description": "Ballots are counted." }),
  row({ "Event Num": "4", "Event Date": "Jan. 20, 2027", "Event Summary": "The close", "Event Description": "The shops change hands." })
]);

describe("NpcProjectModal", () => {
  it("opens the event the Storyteller clicked, not only the next upcoming event", () => {
    const project = groupNpcProjects(events()).get("sampleProject");
    expect(project).toBeDefined();
    render(
      <NpcProjectModal
        project={project!}
        presentDay={{ year: 2026, month: 12, day: 22 }}
        ownerNames={new Map([["lucasMerrow", "Lucas Merrow"]])}
        openEventNum={1}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText("They meet at dusk.")).toBeInTheDocument();
    expect(screen.queryByText("Ballots are counted.")).not.toBeInTheDocument();
  });
});
