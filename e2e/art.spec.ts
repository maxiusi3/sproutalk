import { expect, test, type Page, type Route } from '@playwright/test';

async function active(page: Page, key: string, timeout = 5000) {
  await expect.poll(() => page.evaluate(async (name) => (await import('/src/game/main.ts')).game.scene.isActive(name), key), { timeout }).toBe(true);
}

async function enterLevel(page: Page) {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title', 15_000);
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level', 20_000);
}

async function spawnedUnitParts(page: Page) {
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(true);
  await page.keyboard.press('1');
  // 仍由真实场景推进到首只僵尸出场，不向模拟写入单位。
  await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    const update = Object.getPrototypeOf(scene).update;
    scene.sys.sceneUpdate = (time: number, delta: number) => update.call(scene, time, delta * 6);
  });
  await expect.poll(() => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    return scene.towers.size > 0 && scene.zombies.size > 0;
  }), { timeout: 10_000 }).toBe(true);
  return page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    const tower = [...scene.towers.values()][0];
    const zombie = [...scene.zombies.values()][0];
    return {
      tower: tower.list.map((part) => ({ type: part.type, texture: part.texture?.key })),
      zombie: zombie.list.map((part) => ({ type: part.type, texture: part.texture?.key })),
      hpWidth: zombie.getData('hpFill').displayWidth,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
  });
});

test('runtime art loads for every unit and renders on the canvas', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enterLevel(page);
  const state = await page.evaluate(async () => {
    const { artState } = await import('/src/game/art.ts');
    const { ART_LIST } = await import('/src/art/manifest.ts');
    return { loaded: [...artState.loaded], failed: [...artState.failed], keys: ART_LIST.map((a) => a.key) };
  });
  expect(state.failed).toEqual([]);
  expect(state.loaded.sort()).toEqual([...state.keys].sort());
  // 战场背景、水晶和伙伴都应实际进入显示列表，而不只是缓存里有纹理。
  const shown = await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    const keys = new Set<string>();
    const walk = (items: { type: string; texture?: { key?: string }; list?: unknown[] }[]) => {
      for (const item of items) {
        if (item.texture?.key) keys.add(item.texture.key);
        if (item.list) walk(item.list as { type: string; texture?: { key?: string }; list?: unknown[] }[]);
      }
    };
    walk(scene.children.list as never);
    return [...keys].sort();
  });
  expect(shown).toEqual(expect.arrayContaining(['battlefield', 'crystal', 'companion']));
  expect(errors).toEqual([]);
});

test('a missing unit texture falls back to geometry without blocking the level', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // 只拦僵尸素材，确认失败被记录且关卡照常开始。
  await page.route('**/art/runtime/zombie-*.png', (route) => route.abort());
  await enterLevel(page);
  const state = await page.evaluate(async () => {
    const { artState } = await import('/src/game/art.ts');
    return { failed: [...artState.failed].sort(), loaded: [...artState.loaded].sort() };
  });
  expect(state.failed).toContain('zombie-walker');
  expect(state.loaded).toContain('crystal');
  expect(state.loaded).toContain('tower-star');
  const parts = await spawnedUnitParts(page);
  expect(parts.tower).toContainEqual({ type: 'Image', texture: 'tower-star' });
  expect(parts.zombie.some((part) => part.type === 'Image')).toBe(false);
  expect(parts.zombie.some((part) => part.type === 'Arc')).toBe(true);
  expect(parts.hpWidth).toBe(50);
  expect(errors).toEqual([]);
});

test('all unit textures failing still leaves a playable level', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/art/runtime/*', (route) => route.abort());
  await enterLevel(page);
  const state = await page.evaluate(async () => {
    const { artState } = await import('/src/game/art.ts');
    const { ART_LIST } = await import('/src/art/manifest.ts');
    return { loaded: [...artState.loaded], failed: [...artState.failed].sort(), expected: ART_LIST.map((asset) => asset.key).sort() };
  });
  expect(state.loaded).toEqual([]);
  expect(state.failed).toEqual(state.expected);
  await expect.poll(() => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    // 几何回退时水晶是容器里的 Polygon，伙伴是容器里的圆形；两者都应该存在。
    const kinds = new Set<string>();
    const walk = (items: { type: string; list?: { type: string; list?: unknown[] }[] }[]) => {
      for (const item of items) {
        kinds.add(item.type);
        if (item.list) walk(item.list as { type: string; list?: { type: string; list?: unknown[] }[] }[]);
      }
    };
    walk(scene.children.list as never);
    return { polygon: kinds.has('Polygon'), circle: kinds.has('Arc'), sim: Boolean(scene.sim) };
  })).toEqual({ polygon: true, circle: true, sim: true });
  const parts = await spawnedUnitParts(page);
  expect(parts.tower.some((part) => part.type === 'Image')).toBe(false);
  expect(parts.tower.some((part) => part.type === 'Star')).toBe(true);
  expect(parts.zombie.some((part) => part.type === 'Image')).toBe(false);
  expect(parts.zombie.some((part) => part.type === 'Arc')).toBe(true);
  expect(parts.hpWidth).toBe(50);
  expect(errors).toEqual([]);
});

for (const fallback of [false, true]) {
  test(`every unit renders with readable bounds and proportional HP (${fallback ? 'geometry' : 'images'})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (fallback) await page.route('**/art/runtime/*', (route) => route.abort());
    await enterLevel(page);
    // 这是渲染器展板，不是关卡胜负验收；暂停模拟后使用真实绘制函数逐种检查。
    const shown = await page.evaluate(async () => {
      const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
      const { CATALOG } = await import('/src/content/catalog.ts');
      const { artKeyForTower, artKeyForZombie } = await import('/src/art/manifest.ts');
      const { drawTower, drawZombie, setZombieHp } = await import('/src/game/looks.ts');
      scene.scene.pause();
      const towers = Object.values(CATALOG.towers).map((kind, index) => {
        const view = drawTower(scene, kind).setPosition(220 + Math.floor(index / 3) * 120, 200 + index % 3 * 112);
        const bounds = view.getBounds();
        return {
          id: kind.id,
          expectedTexture: artKeyForTower(kind.id) ?? null,
          texture: view.list.find((part) => part.type === 'Image')?.texture.key ?? null,
          width: bounds.width,
          height: bounds.height,
        };
      });
      const zombies = Object.values(CATALOG.zombies).map((kind, index) => {
        const view = drawZombie(scene, kind).setPosition(520 + Math.floor(index / 3) * 180, 200 + index % 3 * 112);
        const fill = view.getData('hpFill');
        const bodyParts = view.list.slice(0, view.list.indexOf(fill) - 1);
        const imagePart = view.list.find((part) => part.type === 'Image');
        const samples = [1, 0.75, 0, 0.5].map((ratio) => {
          setZombieHp(view, ratio);
          return { width: fill.displayWidth, left: fill.getBounds().left };
        });
        setZombieHp(view, 0.75);
        const bounds = view.getBounds();
        return {
          id: kind.id,
          expectedTexture: artKeyForZombie(kind.id) ?? null,
          texture: imagePart?.texture.key ?? null,
          width: bounds.width, height: bounds.height,
          bodyTop: Math.min(...bodyParts.map((part) => part.getBounds().top)),
          hpBottom: fill.getBounds().bottom,
          label: view.list.find((part) => part.type === 'Text')?.text ?? null,
          expectedLabel: kind.weakTo ? kind.name : null, samples,
        };
      });
      return { towers, zombies };
    });
    expect(shown.towers).toHaveLength(6);
    expect(shown.zombies).toHaveLength(9);
    for (const tower of shown.towers) {
      expect(tower.texture).toBe(fallback ? null : tower.expectedTexture);
      expect(tower.width).toBeGreaterThan(0);
      expect(tower.width).toBeLessThanOrEqual(72);
      expect(tower.height).toBeGreaterThan(0);
      expect(tower.height).toBeLessThanOrEqual(76);
    }
    for (const zombie of shown.zombies) {
      expect(zombie.texture).toBe(fallback ? null : zombie.expectedTexture);
      expect(zombie.width).toBeGreaterThan(0);
      expect(zombie.height).toBeLessThanOrEqual(112);
      expect(zombie.hpBottom).toBeLessThan(zombie.bodyTop);
      expect(zombie.samples.map((sample) => sample.width)).toEqual([50, 37.5, 0, 25]);
      expect(new Set(zombie.samples.map((sample) => sample.left)).size).toBe(1);
      expect(zombie.label).toBe(zombie.expectedLabel);
    }
    await page.screenshot({ path: `test-results/art-units-${fallback ? 'geometry' : 'images'}.png` });
    expect(errors).toEqual([]);
  });
}

for (const fallback of [false, true]) {
  test(`planned unit geometry is distinct and keeps HP above decorations (${fallback ? 'offline art' : 'loaded art'})`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (fallback) await page.route('**/art/runtime/*', (route) => route.abort());
    await enterLevel(page);
    const shown = await page.evaluate(async () => {
      const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
      const { drawTower, drawZombie, setZombieHp, towerColor } = await import('/src/game/looks.ts');
      const { CATALOG } = await import('/src/content/catalog.ts');
      const { label } = await import('/src/game/ui.ts');
      scene.scene.pause();
      const board = scene.add.container(0, 0, [
        scene.add.rectangle(512, 384, 1024, 768, 0x20182e),
        label(scene, 512, 80, '扩充单位 · 几何占位', 32, '#ffd84a', true).setOrigin(0.5),
        label(scene, 512, 128, '仅验证绘制，未接入儿歌或关卡', 20).setOrigin(0.5),
      ]).setDepth(100);
      // 数值仅满足绘制函数的类型契约，不是拟上线的单位数据。
      const fixtures = [
        { towerId: 'boat', towerName: '小船防御塔', zombieId: 'sailor', zombieName: '水手僵尸' },
        { towerId: 'lamb', towerName: '绵羊防御塔', zombieId: 'moth', zombieName: '飞蛾僵尸' },
        { towerId: 'bridge', towerName: '石桥防御塔', zombieId: 'gargoyle', zombieName: '石像僵尸' },
      ];
      const pairs = fixtures.map((fixture, index) => {
        const x = 250 + index * 262;
        const kind = { id: fixture.towerId, name: fixture.towerName, damage: 1, interval: 1 };
        const tower = drawTower(scene, kind).setPosition(x, 278);
        const zombie = drawZombie(scene, {
          id: fixture.zombieId, name: fixture.zombieName, hp: 1, speed: 1, weakTo: kind.id,
        }).setPosition(x, 448);
        board.add([tower, zombie, label(scene, x, 340, kind.name, 20).setOrigin(0.5)]);
        const fill = zombie.getData('hpFill');
        const body = zombie.list.slice(0, zombie.list.indexOf(fill) - 1);
        const samples = [1, 0.75, 0, 0.5].map((ratio) => {
          setZombieHp(zombie, ratio);
          return { width: fill.displayWidth, left: fill.getBounds().left };
        });
        setZombieHp(zombie, 0.75);
        const towerBounds = tower.getBounds();
        const zombieBounds = zombie.getBounds();
        const bodyTop = Math.min(...body.map((part) => part.getBounds().top));
        const hpBottom = fill.getBounds().bottom;
        const towerParts = tower.list.map((part) => part.type);
        const zombieParts = body.map((part) => part.type);
        const name = zombie.list.find((part) => part.type === 'Text');
        // 缩放副本只用于检验锚点，不用缩放后的宽度替代原尺寸验收。
        zombie.setScale(0.7);
        const scaledGap = Math.min(...body.map((part) => part.getBounds().top)) - fill.getBounds().bottom;
        zombie.setScale(1);
        return {
          towerId: kind.id, zombieId: fixture.zombieId, color: towerColor(kind), towerParts, zombieParts,
          towerWidth: towerBounds.width, towerHeight: towerBounds.height,
          zombieWidth: zombieBounds.width, zombieHeight: zombieBounds.height,
          bodyTop, hpBottom, scaledGap, samples, label: name?.text,
          registered: Boolean(CATALOG.towers[kind.id] && CATALOG.zombies[fixture.zombieId]),
        };
      });
      return pairs;
    });
    expect(shown).toHaveLength(3);
    const towerFeatures = [['Polygon', 'Triangle'], ['Ellipse', 'Arc'], ['Polygon', 'Rectangle']];
    const zombieFeatures = [['Ellipse'], ['Ellipse'], ['Triangle', 'Polygon']];
    for (const [index, pair] of shown.entries()) {
      if (fallback) {
        expect(pair.towerParts, pair.towerId).toEqual(expect.arrayContaining(towerFeatures[index]));
        expect(pair.zombieParts, pair.zombieId).toEqual(expect.arrayContaining(zombieFeatures[index]));
        expect(pair.towerParts).not.toContain('Image');
        expect(pair.zombieParts).not.toContain('Image');
      } else {
        expect(pair.towerParts, pair.towerId).toContain('Image');
        expect(pair.zombieParts, pair.zombieId).toContain('Image');
      }
      expect(pair.color).not.toBe(0xffffff);
      expect(pair.towerWidth).toBeGreaterThan(0);
      expect(pair.towerWidth).toBeLessThanOrEqual(72);
      expect(pair.towerHeight).toBeLessThanOrEqual(76);
      expect(pair.zombieWidth).toBeLessThanOrEqual(84);
      expect(pair.zombieHeight).toBeLessThanOrEqual(112);
      expect(pair.hpBottom).toBeLessThan(pair.bodyTop);
      expect(pair.scaledGap).toBeGreaterThan(0);
      expect(pair.samples.map((sample) => sample.width)).toEqual([50, 37.5, 0, 25]);
      expect(new Set(pair.samples.map((sample) => sample.left)).size).toBe(1);
      expect(pair.label).toBe(['水手僵尸', '飞蛾僵尸', '石像僵尸'][index]);
      expect(pair.registered).toBe(true);
    }
    expect(new Set(shown.map((pair) => pair.color)).size).toBe(3);
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('planned-unit-geometry.png') });
  });
}

test('unresponsive art requests time out before a playable fallback starts', async ({ page }) => {
  const pending: Route[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // 不主动 abort：让浏览器 XHR 与 Phaser 自己触发加载超时及有界重试。
  await page.route('**/art/runtime/*', (route) => { pending.push(route); });
  try {
    await enterLevel(page);
    const state = await page.evaluate(async () => {
      const { ART_LIST } = await import('/src/art/manifest.ts');
      const { artState } = await import('/src/game/art.ts');
      return { expected: ART_LIST.map((asset) => asset.key).sort(), loaded: [...artState.loaded], failed: [...artState.failed].sort() };
    });
    expect(state.loaded).toEqual([]);
    expect(state.failed).toEqual(state.expected);
    const attempts = new Map<string, number>();
    for (const route of pending) {
      const path = new URL(route.request().url()).pathname;
      attempts.set(path, (attempts.get(path) ?? 0) + 1);
    }
    expect(attempts.size).toBe(state.expected.length);
    expect([...attempts.values()]).toEqual(Array(state.expected.length).fill(2));
    const parts = await spawnedUnitParts(page);
    expect(parts.tower.some((part) => part.type === 'Star')).toBe(true);
    expect(parts.zombie.some((part) => part.type === 'Arc')).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pending.map((route) => route.abort().catch(() => {})));
  }
});

test('re-entering a level reuses loaded textures without new failures', async ({ page }) => {
  await enterLevel(page);
  await page.mouse.click(95, 42);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
  const state = await page.evaluate(async () => {
    const { artState } = await import('/src/game/art.ts');
    const { ART_LIST } = await import('/src/art/manifest.ts');
    return { loaded: [...artState.loaded].sort(), failed: [...artState.failed], total: ART_LIST.length };
  });
  expect(state.failed).toEqual([]);
  expect(state.loaded).toHaveLength(state.total);
});
