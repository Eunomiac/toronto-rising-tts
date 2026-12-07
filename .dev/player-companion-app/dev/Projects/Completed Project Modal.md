# Completed Project Modal
This document describes the modal that should be displayed to both players and Storytellers when a project that is ongoing, completed, or abandoned is opened.

## HTML Template
In broad strokes, this modal will take the top of the player Ready to Launch modal, and combine it with the bottom of the Stake Modal, to resemble something like the following HTML:

```html
<div class="project-modal project-modal--roomy project-modal--review-{{player/storyteller}}"
  data-note-surface="project-modal-review" role="dialog" aria-modal="true" aria-labelledby="project-modal-title">
  <header class="project-modal__header">
    <h2 id="project-modal-title">{{TITLE}}</h2><button type="button" class="project-modal__close"
      aria-label="Close">×</button>
  </header>
  <div class="project-modal__body">
    <section class="project-modal__section project-modal__review">
      <p class="project-ready-goal">{{GOAL}}</p>
      <div class="project-ready-scope-increment">
        <div class="project-ready-scope"><span class="project-ready-tiny-label">Scope:</span>
          <div class="project-ready-hexes" aria-label="Scope {{SCOPE}}">
            {{ 'project-ready-hex' elements, repeated to equal {{SCOPE}} }}
          </div>
        </div>
        <div class="project-ready-increment"><span class="project-ready-tiny-label">Increment:</span><span
            class="project-ready-increment-value">{{INCREMENT NUM}} {{pluralize(INCREMENT UNIT)}}</span>
        </div>
      </div>
      <div class="project-ready-dates"><span class="project-ready-date-start">{{START DATE}}</span><span
          class="project-ready-date-dash" aria-hidden="true">—</span><span class="project-ready-date-end">{{END
          DATE}}</span></div>
      <div class="project-ready-rewards">
        <div class="project-ready-rewards-heading"><span class="project-ready-rewards-label">Rewards</span></div>
        <p class="project-ready-rewards-text">{{REWARDS}}</p>
      </div>
      <div class="project-launch-pool-summary">
        <span class="project-launch-pool__fit" style="transform: scaleX(1);">
          {{ standard launch pool elements, but styled against a black background - as a summary, not as a button}}
        </span>
      </div>
      <p class="project-launch-roll-result result-{{failure/totalFailure/win/criticalWin}}">{{LAUNCH ROLL RESULT AND
        MARGIN}}</p>
      <div class="project-stake-meter" aria-label="Stake totals">
        <div class="project-stake-meter__total"><span class="project-stake-meter__min-label">Required:</span><span
            class="project-stake-meter__min-value">{{REQUIRED STAKE}}</span></div>
        <div class="project-ready-rewards-heading"><span class="project-ready-rewards-label">Stake</span></div>
        <div class="project-stake-meter__total"><span
            class="project-stake-meter__committed-label">Committed:</span><span
            class="project-stake-meter__committed-value">{{COMMITTED STAKE}}</span></div>
      </div>
      <div class="project-stake-editor">
        <div class="project-stake-commit-row has-stake">
          <span class="project-stake-commit-row__label">{{STAKE NAME}}</span>
          {{ 'project-stake-dot' elements, repeated to equal {{STAKE COUNT}}}}
          <!-- Repeat for each of the project owner's stake values -->
        </div>
      </div>
      <div class="project-stake-contributors">
        <div class="project-ready-rewards-heading"><span class="project-ready-rewards-label">Contributors</span></div>
        <ul class="project-stake-contributors__list">
          <li class="project-stake-contributors__item"><span
              class="project-stake-contributors__name project-stake-contributors__name--pc">{{CONTRIBUTOR
              NAME}}:</span><span class="project-stake-contributors__stakes">
              {{ List each of this contributor's stake values just as in the standard stake modal}}</li>
          <!-- Repeat for each contributor -->
        </ul>
      </div>
  </div>
  <footer class="project-modal__actions">
    {{ add a "RUSH" button here, but when clicked, it simply pops up a click-off-to-close modal that says "Coming
    soon"}}
  </footer>
</div>
```