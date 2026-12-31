const { normalizeTournament } = require('../../utils/minis5Tournament');
const { tournamentFixture } = require('../helpers/tournamentFixture');

test('übernimmt Unentschieden, aktive Spiele, Tabellen und Finalplatzhalter', () => {
  const result = normalizeTournament(tournamentFixture());
  expect(result.matches[0]).toMatchObject({
    teamA_name: 'Rot', teamB_name: 'Blau', scoreA: 0, scoreB: 0, complete: true, winner: null, field: 1
  });
  expect(result.matches[1]).toMatchObject({ active: true, complete: false, winner: null, field: 2 });
  expect(result.matches[2]).toMatchObject({
    phase: '1. Halbfinale', teamA_name: '1. Gruppe A', teamB_name: 'Verlierer 2. Viertelfinale'
  });
  expect(result.standings[0].rows[0]).toMatchObject({ name: 'Rot', goals: '0:0', points: 1 });
});

test('verweigert unvollständige Spielstände und unbekannte Spielfelder', () => {
  const data = tournamentFixture();
  delete data.groupMatches[0].score2;
  expect(() => normalizeTournament(data)).toThrow('Spielergebnis ist unvollständig');
  data.groupMatches[0].score2 = '0';
  data.courts[1].displayId = '3';
  expect(() => normalizeTournament(data)).toThrow('Spielfelder 1 und 2');
});
