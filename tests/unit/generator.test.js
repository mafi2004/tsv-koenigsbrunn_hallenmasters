const { generateScheduleForGroups } = require('../../routes/minis5/generator');

test('erstellt je Gruppe alle 15 Paarungen ohne direkte Folgespiele', () => {
  const groups = {
    A: [1, 2, 3, 4, 5, 6],
    B: [7, 8, 9, 10, 11, 12]
  };
  const matches = generateScheduleForGroups(groups.A, groups.B, {
    timeHHMM: '09:00', dur: 10, brk: 2
  });

  expect(matches).toHaveLength(30);
  for (const [group, teams] of Object.entries(groups)) {
    const games = matches.filter(match => match.groupName === group);
    expect(games).toHaveLength(15);
    expect(new Set(games.map(game => [game.teamA, game.teamB].sort((a, b) => a - b).join('-'))).size).toBe(15);
    for (const team of teams) {
      const starts = games.filter(game => game.teamA === team || game.teamB === team)
        .map(game => {
          const [hour, minute] = game.plannedStart.split(':').map(Number);
          return hour * 60 + minute;
        });
      expect(starts).toHaveLength(5);
      for (let i = 1; i < starts.length; i++) {
        expect(starts[i] - starts[i - 1]).toBeGreaterThan(12);
      }
    }
  }
});
