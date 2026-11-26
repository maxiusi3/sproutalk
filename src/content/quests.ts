// 第一区示范委托配置：四种小游戏类型 + 坏脾气龙堵桥大委托。

import type {
  GrandQuestConfig,
  LendAHandConfig,
  LostAndFoundConfig,
  MagicShopConfig,
  QuestConfig,
  WhoAmIConfig,
} from '../quests/types';

export const QUEST_LOST_PET: LostAndFoundConfig = {
  questId: 'lost_and_found_01',
  gameType: 'lost_and_found',
  title: 'Find the Missing Pet',
  openingLine: 'Oh no! My little pet ran away! Can you tell me what it looks like?',
  targetId: 'pet_small_red_cat',
  candidates: [
    {
      id: 'pet_small_red_cat',
      entity: 'animal:cat',
      color: 'color:red',
      size: 'size:small',
      accessories: ['clothing:hat'],
      funnyWrongLine: 'Meow! Wait—that is actually my sweet kitty!',
    },
    {
      id: 'pet_big_blue_cat',
      entity: 'animal:cat',
      color: 'color:blue',
      size: 'size:big',
      accessories: ['clothing:glasses'],
      funnyWrongLine: 'Whoa! That big blue cat stole my glasses and ran up a tree! Not mine!',
    },
    {
      id: 'pet_small_yellow_dog',
      entity: 'animal:dog',
      color: 'color:yellow',
      size: 'size:small',
      accessories: ['clothing:glasses'],
      funnyWrongLine: 'Woof! This little yellow puppy licked my nose, haha! Still not my cat!',
    },
    {
      id: 'pet_big_green_frog',
      entity: 'animal:frog',
      color: 'color:green',
      size: 'size:big',
      accessories: ['clothing:crown'],
      funnyWrongLine: 'Ribbit! That big frog thinks he is a king! My pet is much smaller!',
    },
  ],
  vocabulary: [
    'animal:cat', 'animal:dog', 'animal:frog',
    'color:red', 'color:blue', 'color:yellow', 'color:green',
    'size:small', 'size:big',
    'clothing:hat', 'clothing:glasses', 'clothing:crown',
  ],
  hints: {
    visualCueId: 'cue_small_red_cat_hat',
    keywords: ['small', 'red', 'cat'],
    modelSentence: 'It is a small red cat with a hat.',
  },
};

export const QUEST_APPLE_POTION: MagicShopConfig = {
  questId: 'magic_shop_01',
  gameType: 'magic_shop',
  title: 'Three-Apple Potion',
  openingLine: 'Welcome! Check the recipe and tell me what ingredients you want!',
  recipe: [{ item: 'food:apple', quantity: 3 }],
  vocabulary: [
    'food:apple', 'food:banana', 'food:pear', 'food:carrot', 'food:milk', 'food:water',
    'color:red', 'number:1', 'number:2', 'number:3', 'number:4', 'number:5',
  ],
  hints: {
    visualCueId: 'cue_three_apples',
    keywords: ['three', 'apples', 'please'],
    modelSentence: 'Can I have three apples, please?',
  },
};

export const QUEST_FEAST_POTION: MagicShopConfig = {
  questId: 'magic_shop_02',
  gameType: 'magic_shop',
  title: 'Happy Soup Recipe',
  openingLine: 'We need two apples and a fish for this potion! Ready to order?',
  recipe: [
    { item: 'food:apple', quantity: 2 },
    { item: 'animal:fish', quantity: 1 },
  ],
  vocabulary: [
    'food:apple', 'animal:fish', 'food:banana', 'food:carrot',
    'number:1', 'number:2', 'number:3', 'number:4',
  ],
  hints: {
    visualCueId: 'cue_two_apples_fish',
    keywords: ['two', 'apples', 'fish'],
    modelSentence: 'Two apples and a fish, please.',
  },
};

export const QUEST_MYSTERY_BOX: WhoAmIConfig = {
  questId: 'who_am_i_01',
  gameType: 'who_am_i',
  title: 'Guess the Mystery Pet',
  openingLine: 'Something cute is hiding in the box! Ask me yes-or-no questions!',
  secretId: 'creature_frog',
  creatures: [
    {
      id: 'creature_frog',
      species: 'animal:frog',
      colors: ['color:green'],
      size: 'size:small',
      sizeRank: 1,
      abilities: ['ability:jump', 'ability:swim'],
      features: ['feat:spots'],
      diets: ['animal:fish'],
      habitats: ['nature:water_place', 'nature:grass'],
    },
    {
      id: 'creature_parrot',
      species: 'animal:parrot',
      colors: ['color:red', 'color:yellow'],
      size: 'size:small',
      sizeRank: 1,
      abilities: ['ability:fly', 'ability:sing', 'ability:talk'],
      features: ['feat:wings', 'feat:feathers', 'feat:beak'],
      diets: ['food:apple', 'food:corn'],
      habitats: ['nature:tree'],
    },
    {
      id: 'creature_rabbit',
      species: 'animal:rabbit',
      colors: ['color:white'],
      size: 'size:small',
      sizeRank: 2,
      abilities: ['ability:jump', 'ability:run'],
      features: ['feat:big_ears', 'feat:fur', 'feat:tail'],
      diets: ['food:carrot'],
      habitats: ['nature:grass', 'nature:farm'],
    },
    {
      id: 'creature_panda',
      species: 'animal:panda',
      colors: ['color:black', 'color:white'],
      size: 'size:big',
      sizeRank: 4,
      abilities: ['ability:climb', 'ability:walk'],
      features: ['feat:fur', 'feat:four_legs'],
      diets: ['food:apple'],
      habitats: ['nature:tree'],
    },
  ],
  vocabulary: [
    'animal:frog', 'animal:parrot', 'animal:rabbit', 'animal:panda', 'animal:cat',
    'color:green', 'color:red', 'color:yellow', 'color:white', 'color:black',
    'size:small', 'size:big',
    'ability:fly', 'ability:jump', 'ability:swim', 'ability:climb', 'ability:sing',
    'feat:wings', 'feat:spots', 'feat:big_ears', 'feat:fur', 'feat:four_legs',
    'food:carrot', 'food:apple', 'animal:fish', 'nature:water_place', 'nature:tree', 'nature:grass',
  ],
  hints: {
    visualCueId: 'cue_mystery_box',
    keywords: ['green', 'jump', 'swim'],
    modelSentence: 'Can it swim?',
  },
};

export const QUEST_SHIVERING_BAKER: LendAHandConfig = {
  questId: 'lend_a_hand_01',
  gameType: 'lend_a_hand',
  title: 'Help the Shivering Baker',
  residentName: 'Baker Pip',
  openingLine: "Brrr! I'm so cold! Can you help me?",
  need: 'feel:cold',
  requiredTrait: 'warmth',
  neededHint: 'something warm',
  backpackItems: [
    'clothing:scarf',
    'clothing:coat',
    'food:soup',
    'food:ice_cream',
    'item:fan',
    'item:soap',
  ],
  funnyReactions: {
    'food:ice_cream': 'Brrr! Achoo! My hat blew off!',
    'item:fan': 'Whoosh! Freezing wind! My teeth are chattering!',
    'item:soap': 'Pop! Soap bubbles everywhere, and still freezing!',
  },
  vocabulary: [
    'feel:cold', 'feel:hot', 'feel:hungry',
    'clothing:scarf', 'clothing:coat', 'food:soup', 'food:ice_cream', 'item:fan', 'item:soap',
  ],
  hints: {
    visualCueId: 'cue_baker_cold',
    keywords: ['heres', 'scarf'],
    modelSentence: "Here's a scarf.",
  },
};

export const QUEST_BRIDGE_DRAGON: GrandQuestConfig = {
  questId: 'grand_quest_01',
  gameType: 'grand_quest',
  title: 'The Grumpy Bridge Dragon',
  openingLine: 'Grrr! Nobody crosses my bridge! Stay back!',
};

export const FIRST_DISTRICT_QUESTS: readonly QuestConfig[] = [
  QUEST_LOST_PET,
  QUEST_APPLE_POTION,
  QUEST_FEAST_POTION,
  QUEST_MYSTERY_BOX,
  QUEST_SHIVERING_BAKER,
  QUEST_BRIDGE_DRAGON,
];
