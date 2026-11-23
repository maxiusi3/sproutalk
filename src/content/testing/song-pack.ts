// Deliberately non-lyrical fixtures. Never import this module into the game.
export function testSongPack() {
  return {
    schemaVersion: 1,
    songs: ['twinkle', 'pumpkins', 'farm', 'boat', 'lamb', 'bridge'].map((id) => ({
      id, title: `Fixture ${id}`, version: 'test-only', source: 'unit test fixture', usageConfirmed: true,
      lines: ['test input one', 'test input two', 'test input three', 'test input four'],
    })),
  };
}
