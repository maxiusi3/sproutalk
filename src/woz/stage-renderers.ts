// 四种小游戏类型与大委托的主舞台渲染器：严格全英文输出。

import { createLexiconIndex } from '../language/lexicon';
import type {
  LendAHandConfig,
  LostAndFoundConfig,
  QuestConfig,
  QuestViewState,
  RecipeRequirement,
} from '../quests/types';
import {
  formatConceptLabel,
  renderCauldronSvg,
  renderCreatureSvg,
  renderItemSvg,
  renderMysteryBoxSvg,
  renderPetSvg,
  renderResidentSvg,
} from './svg-art';

const LEXICON_INDEX = createLexiconIndex();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cauldronEffectText(effect?: string): string {
  switch (effect) {
    case 'sparkle_success':
      return 'Sparkle! Potion ready!';
    case 'too_many_splash':
      return 'Splash! Way too many!';
    case 'too_few_bubbles':
      return 'Bubble... need a few more!';
    case 'wrong_ingredient_poof':
      return 'Poof! Wrong ingredient!';
    case 'added_ingredient':
      return 'Plop! Added to the pot!';
    default:
      return 'Ready for ingredients!';
  }
}

function isRequirementMet(
  req: RecipeRequirement,
  basket: readonly { item: string; quantity?: number }[],
): boolean {
  const total = basket
    .filter((entry) => entry.item === req.item)
    .reduce((sum, entry) => sum + (entry.quantity ?? 1), 0);
  if (req.quantity !== undefined) return total === req.quantity;
  return total >= 1;
}

function renderBasketChips(
  basket: readonly { item: string; quantity?: number }[],
  emptyText = 'Pot is empty',
): string {
  if (basket.length === 0) {
    return `<span class="empty-chip">${escapeHtml(emptyText)}</span>`;
  }
  return basket
    .map(
      (entry) =>
        `<span class="basket-chip">${renderItemSvg(entry.item)}<span>${entry.quantity ?? 1}x ${escapeHtml(formatConceptLabel(entry.item))}</span></span>`,
    )
    .join('');
}

export function renderQuestVisualStage(
  viewState: QuestViewState,
  config: QuestConfig,
  highlightCue: boolean,
): string {
  switch (viewState.gameType) {
    case 'lost_and_found': {
      const lafConfig = config as LostAndFoundConfig;
      const target =
        lafConfig.candidates.find((pet) => pet.id === viewState.targetId) ??
        lafConfig.candidates[0];
      const targetTraits = [
        formatConceptLabel(target.size),
        formatConceptLabel(target.color),
        formatConceptLabel(target.entity),
        ...target.accessories.map((acc) => `with ${formatConceptLabel(acc)}`),
      ].join(' · ');

      const candidateCards = viewState.candidates
        .map((pet) => {
          const excluded = !viewState.remainingIds.includes(pet.id);
          const shaking = viewState.pickedWrongId === pet.id;
          const classes = ['pet-card'];
          if (excluded) classes.push('is-excluded');
          if (shaking) classes.push('funny-shake');
          const desc = `${formatConceptLabel(pet.size)} ${formatConceptLabel(pet.color)} ${formatConceptLabel(pet.entity)}`;
          const accText = pet.accessories.map(formatConceptLabel).join(', ');
          return `<div class="${classes.join(' ')}" data-testid="pet-card-${escapeHtml(pet.id)}">
            ${renderPetSvg(pet)}
            <div class="card-title">${escapeHtml(desc)}</div>
            <div class="card-meta">${accText ? `with ${escapeHtml(accText)}` : ''}</div>
          </div>`;
        })
        .join('');

      return `<div class="stage-grid lost-found-layout">
        <section class="secret-panel ${highlightCue ? 'hint-highlight' : ''}" data-testid="secret-clue">
          <div class="info-gap-badge">ONLY YOU CAN SEE!</div>
          <div class="panel-heading">Your Lost Pet Photo</div>
          ${renderPetSvg(target)}
          <div class="secret-caption">${escapeHtml(targetTraits)}</div>
        </section>
        <section class="candidates-panel">
          <div class="panel-heading">Pets at the Lost &amp; Found</div>
          <div class="card-grid four-cols">${candidateCards}</div>
        </section>
      </div>`;
    }

    case 'magic_shop': {
      const recipeHtml = viewState.recipe
        .map((req) => {
          const done = isRequirementMet(req, viewState.basket);
          const qtyLabel = req.quantity !== undefined ? `${req.quantity}x ` : '';
          return `<div class="recipe-row ${done ? 'is-done' : ''}">
            ${renderItemSvg(req.item)}
            <span>${escapeHtml(qtyLabel + formatConceptLabel(req.item))}</span>
            ${done ? '<span class="check-badge">OK</span>' : ''}
          </div>`;
        })
        .join('');

      return `<div class="stage-grid magic-shop-layout">
        <section class="secret-panel ${highlightCue ? 'hint-highlight' : ''}" data-testid="secret-recipe">
          <div class="info-gap-badge">ONLY YOU CAN SEE!</div>
          <div class="panel-heading">Secret Potion Recipe</div>
          <div class="recipe-list">${recipeHtml}</div>
        </section>
        <section class="cauldron-panel">
          <div class="panel-heading">Magic Cauldron</div>
          <div class="cauldron-box" data-testid="cauldron">
            ${renderCauldronSvg(viewState.lastCauldronEffect)}
            <div class="cauldron-effect" data-testid="cauldron-effect">${escapeHtml(cauldronEffectText(viewState.lastCauldronEffect))}</div>
          </div>
          <div class="basket-tray" data-testid="basket-list">
            ${renderBasketChips(
              viewState.basket,
              viewState.lastCauldronEffect === 'too_many_splash'
                ? 'Oops! Splash — try again!'
                : 'Pot is empty',
            )}
          </div>
        </section>
      </div>`;
    }

    case 'who_am_i': {
      const revealedCreature = viewState.revealedSecretId
        ? viewState.creatures.find((c) => c.id === viewState.revealedSecretId)
        : undefined;

      const creatureCards = viewState.creatures
        .map((creature) => {
          const excluded = !viewState.remainingIds.includes(creature.id);
          const traits = [
            ...creature.colors.map(formatConceptLabel),
            ...creature.abilities.slice(0, 2).map(formatConceptLabel),
          ].join(' · ');
          return `<div class="creature-card ${excluded ? 'is-excluded' : ''}" data-testid="creature-card-${escapeHtml(creature.id)}">
            ${renderCreatureSvg(creature)}
            <div class="card-title">${escapeHtml(formatConceptLabel(creature.species))}</div>
            <div class="card-meta">${escapeHtml(traits)}</div>
          </div>`;
        })
        .join('');

      const historyHtml =
        viewState.askedHistory.length === 0
          ? '<span class="empty-chip">No questions asked yet — ask Is it... or Can it...</span>'
          : viewState.askedHistory
              .map(
                (item) => `<span class="qa-pill ${item.answer ? 'qa-yes' : 'qa-no'}">
                  <span>${escapeHtml(item.question)}</span>
                  <strong>${item.answer ? 'Yes' : 'No'}</strong>
                </span>`,
              )
              .join('');

      return `<div class="who-am-i-layout">
        <div class="mystery-top">
          <div class="mystery-box-card ${highlightCue ? 'hint-highlight' : ''}" data-testid="mystery-box">
            ${renderMysteryBoxSvg(revealedCreature)}
            <div class="mystery-label">${revealedCreature ? `It is a ${escapeHtml(formatConceptLabel(revealedCreature.species))}!` : 'Secret Mystery Box'}</div>
          </div>
          <div class="qa-board" data-testid="qa-history">
            <div class="panel-heading">Clues So Far</div>
            <div class="qa-list">${historyHtml}</div>
          </div>
        </div>
        <div class="card-grid four-cols">${creatureCards}</div>
      </div>`;
    }

    case 'lend_a_hand': {
      const lahConfig = config.gameType === 'lend_a_hand' ? (config as LendAHandConfig) : undefined;
      const requiredTrait = lahConfig?.requiredTrait;
      const residentName = lahConfig?.residentName ?? 'Resident';
      const helpfulSet = new Set(
        viewState.backpackItems.filter((itemId) =>
          requiredTrait ? LEXICON_INDEX.get(itemId)?.traits?.[requiredTrait] === true : false,
        ),
      );
      const stillNeedsHelp = !viewState.lastGivenItem || !helpfulSet.has(viewState.lastGivenItem);
      const itemsHtml = viewState.backpackItems
        .map((itemId) => {
          const highlight = highlightCue && helpfulSet.has(itemId);
          return `<div class="backpack-item ${highlight ? 'hint-highlight' : ''}" data-testid="backpack-item-${escapeHtml(itemId)}">
            ${renderItemSvg(itemId)}
            <div class="card-title">${escapeHtml(formatConceptLabel(itemId))}</div>
          </div>`;
        })
        .join('');

      const givenHtml = viewState.lastGivenItem
        ? `<div class="last-given" data-testid="last-given-item">
            <span>Offered:</span>
            ${renderItemSvg(viewState.lastGivenItem)}
            <strong>${escapeHtml(formatConceptLabel(viewState.lastGivenItem))}</strong>
          </div>`
        : '<div class="last-given" data-testid="last-given-item">Choose something in your backpack and offer it in English!</div>';

      const needLabel = formatConceptLabel(viewState.need);
      const statusText = stillNeedsHelp
        ? viewState.need === 'nature:rain'
          ? `Raindrops! ${residentName} is getting soaked!`
          : viewState.need === 'feel:cold'
            ? `Snowflakes! ${residentName} is shivering!`
            : `${residentName} feels ${needLabel} and needs help!`
        : `${residentName} feels great and smiles!`;

      return `<div class="lend-hand-layout">
        <div class="resident-status-banner ${stillNeedsHelp ? 'status-cold' : 'status-warm'}">
          <span>${escapeHtml(statusText)}</span>
          ${givenHtml}
        </div>
        <div class="panel-heading">Your Backpack</div>
        <div class="card-grid three-cols" data-testid="backpack-tray">${itemsHtml}</div>
      </div>`;
    }

    case 'grand_quest': {
      const steps = [
        { idx: 0, label: '1. Ask the Dragon' },
        { idx: 1, label: '2. Magic Shop (3 Apples)' },
        { idx: 2, label: '3. Feed the Dragon' },
      ];
      const stepperHtml = steps
        .map((step) => {
          const cls =
            viewState.stage > step.idx || viewState.dragonMood === 'happy'
              ? 'step-done'
              : viewState.stage === step.idx
                ? 'step-active'
                : 'step-todo';
          return `<div class="grand-step ${cls}">${step.label}</div>`;
        })
        .join('');

      const dragonBadge =
        viewState.dragonMood === 'happy'
          ? 'Dragon is happy and lets everyone cross!'
          : viewState.dragonMood === 'hungry'
            ? 'Secret uncovered: The dragon is just hungry for 3 apples!'
            : 'Grumpy dragon blocking the bridge!';

      return `<div class="grand-quest-layout">
        <div class="grand-stepper" data-testid="grand-stage-stepper">${stepperHtml}</div>
        <div class="grand-stage-grid">
          <section class="dragon-panel ${highlightCue && viewState.stage !== 1 ? 'hint-highlight' : ''}" data-testid="dragon-stage">
            ${renderResidentSvg('grand_quest', 'neutral', viewState.dragonMood)}
            <div class="dragon-mood-text">${escapeHtml(dragonBadge)}</div>
          </section>
          <section class="grand-shop-panel ${highlightCue && viewState.stage === 1 ? 'hint-highlight' : ''}">
            <div class="panel-heading">Bridge Basket</div>
            <div class="basket-tray" data-testid="basket-list">
              ${renderBasketChips(viewState.basket, 'Basket is empty')}
            </div>
          </section>
        </div>
      </div>`;
    }
  }
}
