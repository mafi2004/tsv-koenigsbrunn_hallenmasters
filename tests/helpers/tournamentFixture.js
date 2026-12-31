function tournamentFixture() {
  return {
    name: 'Testturnier',
    courts: [{ displayId: '1' }, { displayId: '2' }],
    groups: [{ displayId: 'A' }, { displayId: 'B' }],
    participants: {
      101: { id: 101, name: 'Rot' },
      102: { id: 102, name: 'Blau' },
      103: { id: 103, name: 'Grün' },
      104: { id: 104, name: 'Gelb' }
    },
    groupParticipants: [[101, 102], [103, 104]],
    groupMatches: [
      { gameId: '1', displayId: '1', courtId: 0, groupId: 0, round: 1,
        dateAndTime: '2027-02-14 13:30:00', homeParticipant: 101, awayParticipant: 102,
        score1: '0', score2: '0', isActive: false },
      { gameId: '2', displayId: '2', courtId: 1, groupId: 1, round: 1,
        dateAndTime: '2027-02-14 13:30:00', homeParticipant: 103, awayParticipant: 104,
        isActive: true, score1: '1', score2: '0' }
    ],
    finalMatches: [
      { gameId: '3', displayId: '3', courtId: 0,
        dateAndTime: '2027-02-14 14:00:00',
        modeMapping: { type: 'knockout', round: 2, match: 1 },
        sourceTeam1: { type: 'group', group: 0, rank: 1 },
        sourceTeam2: { type: 'knockout', round: 3, match: 2, rank: 2 } }
    ],
    groupRankTables: [
      [{ participant: 101, rank: 1, gameCount: 1, ownGoalCount: 0, opponentGoalCount: 0, goalDifference: 0, points: 1 },
        { participant: 102 }],
      [{ participant: 103 }, { participant: 104 }]
    ]
  };
}

module.exports = { tournamentFixture };
