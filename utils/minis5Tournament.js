function normalizeTournament(data) {
  if (!data || typeof data.name !== 'string' || !Array.isArray(data.groups) ||
      !Array.isArray(data.courts) || !data.participants ||
      typeof data.participants !== 'object' || Array.isArray(data.participants) ||
      !Array.isArray(data.groupParticipants) || !Array.isArray(data.groupMatches) ||
      !Array.isArray(data.finalMatches) || data.courts.length !== 2 ||
      !Array.isArray(data.groupRankTables) || data.groupRankTables.length !== data.groups.length) {
    throw new Error('Das Turnierformat wird nicht unterstützt oder ist unvollständig.');
  }

  const groups = data.groups.map(group => {
    if (!group || typeof group.displayId !== 'string' || !group.displayId.trim()) {
      throw new Error('Die Gruppendaten sind unvollständig.');
    }
    return group.displayId;
  });
  const fields = data.courts.map(court => Number(court && court.displayId));
  if (new Set(fields).size !== 2 || !fields.includes(1) || !fields.includes(2)) {
    throw new Error('Das Hallenlayout benötigt die Spielfelder 1 und 2.');
  }
  const participant = id => {
    if (id == null) return null;
    const item = data.participants[String(id)];
    if (!item || typeof item.name !== 'string') throw new Error('Ein Team fehlt in den Turnierdaten.');
    return item.name || 'Noch offen';
  };
  const knockoutName = mapping => {
    if (!mapping || mapping.type !== 'knockout' || !Number.isInteger(mapping.match) ||
        mapping.match < 1) return 'Finalrunde';
    if (mapping.round === 1) return mapping.match === 1 ? 'Finale' : `Spiel um Platz ${mapping.match * 2 - 1}`;
    if (mapping.round === 3) return `${mapping.match}. Viertelfinale`;
    if (mapping.round === 2) {
      const start = Math.floor((mapping.match - 1) / 2) * 4 + 1;
      const places = start > 1 ? ` (Plätze ${start} bis ${start + 3})` : '';
      return `${mapping.match}. Halbfinale${places}`;
    }
    return 'Finalrunde';
  };
  const sourceName = source => {
    if (!source || typeof source !== 'object') return 'Noch offen';
    if (source.type === 'group' && groups[source.group] && Number.isInteger(source.rank)) {
      return `${source.rank}. Gruppe ${groups[source.group]}`;
    }
    if (source.type === 'knockout' && Number.isInteger(source.round) &&
        Number.isInteger(source.match) && [1, 2].includes(source.rank)) {
      const round = knockoutName(source);
      if (round !== 'Finalrunde') return `${source.rank === 1 ? 'Sieger' : 'Verlierer'} ${round}`;
    }
    return 'Noch offen';
  };
  const score = value => {
    if (value == null || value === '') return null;
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
      throw new Error('Ein Spielergebnis ist ungültig.');
    }
    return Number(value);
  };
  const convertMatch = (match, final) => {
    if (!match || !data.courts[match.courtId] ||
        typeof match.dateAndTime !== 'string' ||
        !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(match.dateAndTime) ||
        match.gameId == null || match.displayId == null ||
        (!final && !groups[match.groupId])) {
      throw new Error('Die Spieldaten sind unvollständig.');
    }
    const scoreA = score(match.score1);
    const scoreB = score(match.score2);
    if ((scoreA === null) !== (scoreB === null)) throw new Error('Ein Spielergebnis ist unvollständig.');
    return {
      id: String(match.gameId),
      number: String(match.displayId),
      groupName: final ? '' : groups[match.groupId],
      phase: final ? (match.customName || knockoutName(match.modeMapping)) : `Gruppe ${groups[match.groupId]}`,
      round: final ? null : match.round,
      field: fields[match.courtId],
      dateAndTime: match.dateAndTime,
      plannedStart: match.dateAndTime.slice(11, 16),
      teamA_name: participant(match.homeParticipant) || sourceName(match.sourceTeam1),
      teamB_name: participant(match.awayParticipant) || sourceName(match.sourceTeam2),
      scoreA,
      scoreB,
      complete: scoreA !== null && match.isActive !== true,
      active: match.isActive === true,
      winner: scoreA === null || scoreA === scoreB || match.isActive === true
        ? null : (scoreA > scoreB ? 'A' : 'B')
    };
  };
  const matches = [
    ...data.groupMatches.map(match => convertMatch(match, false)),
    ...data.finalMatches.map(match => convertMatch(match, true))
  ].sort((a, b) => a.dateAndTime.localeCompare(b.dateAndTime) || Number(a.number) - Number(b.number));
  if (new Set(matches.map(match => match.id)).size !== matches.length) {
    throw new Error('Die Spielnummern sind nicht eindeutig.');
  }
  const teams = groups.flatMap((groupName, index) => {
    if (!Array.isArray(data.groupParticipants[index])) throw new Error('Die Teamgruppen sind unvollständig.');
    return data.groupParticipants[index].map(id => ({ id, name: participant(id), groupName }));
  });
  const standings = groups.map((groupName, index) => {
    if (!Array.isArray(data.groupRankTables[index])) throw new Error('Die Tabellen sind unvollständig.');
    return {
      groupName,
      rows: data.groupRankTables[index].map(row => ({
        name: participant(row.participant),
        rank: row.rank ?? null,
        played: row.gameCount ?? null,
        goals: row.ownGoalCount != null && row.opponentGoalCount != null
          ? `${row.ownGoalCount}:${row.opponentGoalCount}` : null,
        difference: row.goalDifference ?? null,
        points: row.points ?? null
      }))
    };
  });
  return { name: data.name, matches, teams, standings };
}

module.exports = { normalizeTournament };
