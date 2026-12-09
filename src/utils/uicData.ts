// src/utils/uicData.ts
import rawRosters from '../../data/data.json';
import rawTeams from '../../data/teams.json';
import rawPrimeStats from '../../data/prime_stats.json';

const rosters = (rawRosters || {}) as Record<string, any[]>;
const teams = (rawTeams || {}) as Record<string, any>;
const primeStats = (rawPrimeStats || {}) as Record<string, any>;

export const hasPrimeLeagueId = (key: string): boolean => {
  const id = teams[key]?.primeLeagueId;
  return Boolean(id !== undefined && id !== null && String(id).trim() !== '');
};

export const totalTeams = Object.keys(rosters).filter(hasPrimeLeagueId).length;

export const totalAthletes = Object.entries(rosters)
  .filter(([key]) => hasPrimeLeagueId(key))
  .reduce((acc: number, [_, r]: [string, any]) => {
    return acc + (Array.isArray(r) ? r.length : 0);
  }, 0);

export const primeTier = teams.prime?.tier || "Division 4";
export const primeTierShort = primeTier.toUpperCase().replace("DIVISION", "DIV").trim();

export const communityCount = "500+";
export const discordInviteUrl = "https://discord.gg/ultrainstinctcrew";

export interface NextMatchStarter {
  playerId: string;
  name: string;
  shortName: string;
  role: string;
  roleIconSrc: string;
  photoSrc: string;
  tierShort: string;
  isCaptain: boolean;
}

export interface NextMatchInfo {
  mode: 'upcoming' | 'recent' | 'fallback';
  isPlayoff: boolean;
  stageLabel: string;
  headingLabel: string;
  result: string | null;
  resultOutcome: 'win' | 'loss' | 'draw' | null;
  resultBadgeLabel: 'SIEG' | 'NIEDERLAGE' | 'UNENTSCHIEDEN' | null;
  teamKey: string;
  team: string;
  teamLogo: string;
  teamTier: string;
  teamTierShort: string;
  teamRecord: string;
  teamLink: string | null;
  matchDay: number | null;
  matchLink: string | null;
  enemy: string;
  enemyTag: string;
  enemyLogo: string | null;
  enemyLink: string | null;
  beginISO: string | null;
  dateFormatted: string;
  timeFormatted: string;
  dateFull: string;
  confirmed: boolean;
  confirmedLabel: "Bestätigt" | "Unbestätigt";
  starters: NextMatchStarter[];
  isScheduled: boolean;
}

const now = new Date();
const liveCutoffMs = now.getTime() - 3 * 3600 * 1000;
const recentDrawCutoffMs = now.getTime() - 21 * 86400 * 1000;
const CANONICAL_LANES = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] as const;
const teamAssetMap = (import.meta as any).glob('/public/assets/teams/*.{webp,png,jpg,svg}');
const profileAssetMap = (import.meta as any).glob('/public/assets/profile/*.{webp,png}');

const formatCompactTier = (rawTier?: string, lp?: number): string => {
  const t = String(rawTier || '').trim().toUpperCase();
  if (!t || t === 'UNRANKED' || t === 'RECRUITING') return 'UNRANKED';
  if (t.startsWith('CHALLENGER')) return lp ? `CHALL ${lp}` : 'CHALL';
  if (t.startsWith('GRANDMASTER')) return lp ? `GM ${lp}` : 'GM';
  if (t.startsWith('MASTER')) return 'MASTER';
  const match = /^(DIAMOND|EMERALD|PLATINUM|GOLD|SILVER|BRONZE|IRON)\s*(IV|III|II|I)?$/.exec(t);
  if (!match) return t;
  const shortMap: Record<string, string> = {
    DIAMOND: 'DIA',
    EMERALD: 'EME',
    PLATINUM: 'PLAT',
    GOLD: 'GOLD',
    SILVER: 'SIL',
    BRONZE: 'BRZ',
    IRON: 'IRON'
  };
  const base = shortMap[match[1]] || match[1];
  return match[2] ? `${base} ${match[2]}` : base;
};

const normalizeRole = (role?: string): string => {
  const r = String(role || '').trim().toUpperCase();
  if (r === 'ADC') return 'BOT';
  return r || 'SUB';
};

const getRoleIconSrc = (role: string): string => {
  const key = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'].includes(role) ? role.toLowerCase() : 'sub';
  return `/assets/roles/${key}.webp`;
};

const buildTeamStarters = (teamKey: string): NextMatchStarter[] => {
  const rawList = Array.isArray(rosters[teamKey]) ? rosters[teamKey] : [];
  const metaRoster = Array.isArray(teams[teamKey]?.roster) ? teams[teamKey].roster : [];

  const candidates = rawList
    .filter((p) => p && p.tier !== 'RECRUITING')
    .map((p) => {
      const mp = metaRoster.find(
        (m: any) =>
          (m.playerId && m.playerId === p.playerId) ||
          (m.gameName && p.name && m.gameName.toLowerCase() === String(p.name).toLowerCase())
      );
      const role = normalizeRole(p.role || mp?.role);
      const isCoach = role === 'COH' || role === 'COACH';
      const isSubstitute = mp?.rosterStatus === 'substitute' || role === 'SUB';
      const pid = String(p.playerId || mp?.playerId || 'unknown');
      const hasWebp = `/public/assets/profile/${pid}.webp` in profileAssetMap;
      const hasPng = `/public/assets/profile/${pid}.png` in profileAssetMap;
      const photoSrc = hasWebp
        ? `/assets/profile/${pid}.webp`
        : hasPng
          ? `/assets/profile/${pid}.png`
          : '/assets/profile/profile_placeholder.webp';
      const fullName = String(p.name || mp?.gameName || 'Spieler');
      const shortName = fullName.replace(/^UIC\s+/i, '').trim() || fullName;

      return {
        playerId: pid,
        name: fullName,
        shortName,
        role,
        isCoach,
        isSubstitute,
        isCaptain: Boolean(mp?.isCaptain),
        photoSrc,
        tierShort: formatCompactTier(p.tier, p.lp)
      };
    })
    .filter((c) => !c.isCoach);

  const used = new Set<number>();
  const picked: NextMatchStarter[] = [];

  for (const lane of CANONICAL_LANES) {
    let idx = candidates.findIndex((c, i) => !used.has(i) && !c.isSubstitute && c.role === lane);
    if (idx === -1) {
      idx = candidates.findIndex((c, i) => !used.has(i) && c.role === lane);
    }
    if (idx !== -1) {
      used.add(idx);
      const c = candidates[idx];
      picked.push({
        playerId: c.playerId,
        name: c.name,
        shortName: c.shortName,
        role: lane,
        roleIconSrc: getRoleIconSrc(lane),
        photoSrc: c.photoSrc,
        tierShort: c.tierShort,
        isCaptain: c.isCaptain
      });
    }
  }

  for (let i = 0; i < candidates.length && picked.length < 5; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const c = candidates[i];
    const fallbackLane = CANONICAL_LANES[picked.length] || c.role;
    const resolvedRole = c.role === 'SUB' ? fallbackLane : c.role;
    picked.push({
      playerId: c.playerId,
      name: c.name,
      shortName: c.shortName,
      role: resolvedRole,
      roleIconSrc: getRoleIconSrc(resolvedRole),
      photoSrc: c.photoSrc,
      tierShort: c.tierShort,
      isCaptain: c.isCaptain
    });
  }

  return picked;
};

const isPlayoffType = (typeVal: unknown): boolean =>
  /playoff|tiebreaker|relegation|promotion|final/i.test(String(typeVal || ''));

// Map every match URL / ID to its confirmation status for cross-referencing in Events.astro
export const matchLookupByUrl: Record<string, { confirmed: boolean; begin?: string; team?: string }> = {};

const allUpcomingMatches: (NextMatchInfo & { timestamp: number })[] = [];
const allCompletedMatches: (NextMatchInfo & { timestamp: number })[] = [];

for (const [teamKey, teamObj] of Object.entries(primeStats)) {
  if (!teamObj || !hasPrimeLeagueId(teamKey)) continue;
  const rawMatches = Array.isArray(teamObj.matches) ? teamObj.matches : [];
  const hasMainStage = rawMatches.some(
    (m: any) => String(m.match_type || '').toLowerCase() !== 'group'
  );
  const matches = hasMainStage
    ? rawMatches.filter((m: any) => String(m.match_type || '').toLowerCase() !== 'group')
    : rawMatches;

  const teamDisplay = teamObj.teamDisplay || `UIC ${teamKey.toUpperCase()}`;
  const teamTier = teamObj.tier || teamObj.api_meta?.division || "Prime League";
  const teamTierShort = String(teamTier).toUpperCase().replace("DIVISION", "DIV").trim();
  const teamLink = teamObj.api_meta?.prime_league_link || null;
  const hasLocalTeamWebp = `/public/assets/teams/${teamKey}.webp` in teamAssetMap;
  const hasLocalTeamPng = `/public/assets/teams/${teamKey}.png` in teamAssetMap;
  const teamLogo: string =
    teamObj.logoUrl ||
    (hasLocalTeamWebp
      ? `/assets/teams/${teamKey}.webp`
      : hasLocalTeamPng
        ? `/assets/teams/${teamKey}.png`
        : teamObj.api_meta?.logo_url || '/assets/logo/logo.svg');

  const starters: NextMatchStarter[] = buildTeamStarters(teamKey);

  let sWins = 0;
  let sLosses = 0;
  let sDraws = 0;
  for (const pm of matches) {
    if (typeof pm.result === 'string' && /^\d+:\d+$/.test(pm.result.trim())) {
      const [u, th] = pm.result.trim().split(':').map(Number);
      if (u > th) sWins++;
      else if (u < th) sLosses++;
      else sDraws++;
    }
  }
  const teamRecord =
    sWins + sLosses + sDraws > 0
      ? sDraws > 0
        ? `${sWins}S / ${sDraws}U / ${sLosses}N`
        : `${sWins}S / ${sLosses}N`
      : teamTierShort;

  for (const m of matches) {
    if (m.prime_league_link) {
      matchLookupByUrl[m.prime_league_link] = {
        confirmed: m.confirmed === true,
        begin: m.begin,
        team: teamDisplay
      };
    }

    const isPlayoff = isPlayoffType(m.match_type);
    const stageLabel = isPlayoff
      ? (m.match_day ? `PLAYOFFS RUNDE ${m.match_day}` : 'PLAYOFFS')
      : (m.match_day ? `SPIELTAG ${m.match_day}` : 'SPIELTAG');
    const mDate = m.begin ? new Date(m.begin) : null;
    const ts = mDate ? mDate.getTime() : NaN;
    const hasValidDate = !isNaN(ts);

    if (!m.result) {
      if (hasValidDate && ts >= liveCutoffMs) {
        const isConfirmed = m.confirmed === true;
        allUpcomingMatches.push({
          timestamp: ts,
          mode: 'upcoming',
          isPlayoff,
          stageLabel,
          headingLabel: isPlayoff ? 'NÄCHSTES PLAYOFF-SPIEL' : 'NÄCHSTES SPIEL',
          result: null,
          resultOutcome: null,
          resultBadgeLabel: null,
          teamKey,
          team: teamDisplay,
          teamLogo,
          teamTier,
          teamTierShort,
          teamRecord,
          teamLink,
          matchDay: m.match_day ?? null,
          matchLink: m.prime_league_link || null,
          enemy: m.enemy_team?.name || m.enemy_team?.team_tag || "Gegner",
          enemyTag: m.enemy_team?.team_tag || "OPP",
          enemyLogo: m.enemy_team?.logo_url || null,
          enemyLink: m.enemy_team?.prime_league_link || null,
          beginISO: mDate!.toISOString(),
          dateFormatted: mDate!.toLocaleDateString('de-DE', {
            timeZone: 'Europe/Berlin',
            weekday: 'short',
            day: '2-digit',
            month: 'short'
          }),
          timeFormatted: mDate!.toLocaleTimeString('de-DE', {
            timeZone: 'Europe/Berlin',
            hour: '2-digit',
            minute: '2-digit'
          }),
          dateFull: mDate!.toLocaleString('de-DE', {
            timeZone: 'Europe/Berlin',
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          }),
          confirmed: isConfirmed,
          confirmedLabel: isConfirmed ? "Bestätigt" : "Unbestätigt",
          starters,
          isScheduled: true
        });
      } else if (!m.begin) {
        const updatedMs = m.updated_at ? new Date(m.updated_at).getTime() : 0;
        if (isPlayoff || updatedMs >= recentDrawCutoffMs) {
          allUpcomingMatches.push({
            timestamp: Number.MAX_SAFE_INTEGER - (100 - (Number(m.match_day) || 0)),
            mode: 'upcoming',
            isPlayoff,
            stageLabel,
            headingLabel: isPlayoff ? 'NÄCHSTES PLAYOFF-SPIEL' : 'NÄCHSTES SPIEL',
            result: null,
            resultOutcome: null,
            resultBadgeLabel: null,
            teamKey,
            team: teamDisplay,
            teamLogo,
            teamTier,
            teamTierShort,
            teamRecord,
            teamLink,
            matchDay: m.match_day ?? null,
            matchLink: m.prime_league_link || null,
            enemy: m.enemy_team?.name || m.enemy_team?.team_tag || "Gegner",
            enemyTag: m.enemy_team?.team_tag || "OPP",
            enemyLogo: m.enemy_team?.logo_url || null,
            enemyLink: m.enemy_team?.prime_league_link || null,
            beginISO: null,
            dateFormatted: "TERMIN OFFEN",
            timeFormatted: "--:--",
            dateFull: "Termin in Abstimmung",
            confirmed: false,
            confirmedLabel: "Unbestätigt",
            starters,
            isScheduled: false
          });
        }
      }
      continue;
    }

    if (typeof m.result === 'string' && /^\d+:\d+$/.test(m.result.trim())) {
      const [us, them] = m.result.trim().split(':').map(Number);
      const resultOutcome: 'win' | 'loss' | 'draw' =
        us > them ? 'win' : us < them ? 'loss' : 'draw';
      const resultBadgeLabel: 'SIEG' | 'NIEDERLAGE' | 'UNENTSCHIEDEN' =
        us > them ? 'SIEG' : us < them ? 'NIEDERLAGE' : 'UNENTSCHIEDEN';
      const completedTs = hasValidDate
        ? ts
        : (m.updated_at ? new Date(m.updated_at).getTime() : 0);

      allCompletedMatches.push({
        timestamp: completedTs,
        mode: 'recent',
        isPlayoff,
        stageLabel,
        headingLabel: isPlayoff ? 'LETZTES PLAYOFF-SPIEL' : 'LETZTES SPIEL',
        result: `${us} : ${them}`,
        resultOutcome,
        resultBadgeLabel,
        teamKey,
        team: teamDisplay,
        teamLogo,
        teamTier,
        teamTierShort,
        teamRecord,
        teamLink,
        matchDay: m.match_day ?? null,
        matchLink: m.prime_league_link || null,
        enemy: m.enemy_team?.name || m.enemy_team?.team_tag || "Gegner",
        enemyTag: m.enemy_team?.team_tag || "OPP",
        enemyLogo: m.enemy_team?.logo_url || null,
        enemyLink: m.enemy_team?.prime_league_link || null,
        beginISO: hasValidDate ? mDate!.toISOString() : null,
        dateFormatted: hasValidDate
          ? mDate!.toLocaleDateString('de-DE', {
              timeZone: 'Europe/Berlin',
              weekday: 'short',
              day: '2-digit',
              month: 'short'
            })
          : "GESPIELT",
        timeFormatted: hasValidDate
          ? mDate!.toLocaleTimeString('de-DE', {
              timeZone: 'Europe/Berlin',
              hour: '2-digit',
              minute: '2-digit'
            })
          : "ENDSTAND",
        dateFull: hasValidDate
          ? mDate!.toLocaleString('de-DE', {
              timeZone: 'Europe/Berlin',
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            })
          : "Abgeschlossen",
        confirmed: true,
        confirmedLabel: "Bestätigt",
        starters,
        isScheduled: false
      });
    }
  }
}

// Sort strictly chronologically across all UIC teams (earliest upcoming match first)
allUpcomingMatches.sort((a, b) => a.timestamp - b.timestamp);
allCompletedMatches.sort((a, b) => b.timestamp - a.timestamp);

const fallbackStarters: NextMatchStarter[] = buildTeamStarters('prime');

export const nextMatch: NextMatchInfo =
  allUpcomingMatches[0] ||
  allCompletedMatches[0] || {
    mode: 'fallback',
    isPlayoff: false,
    stageLabel: 'SPIELTAG',
    headingLabel: 'NÄCHSTES SPIEL',
    result: null,
    resultOutcome: null,
    resultBadgeLabel: null,
    teamKey: "prime",
    team: "UIC Prime",
    teamLogo: "/assets/teams/prime.webp",
    teamTier: primeTier,
    teamTierShort: primeTierShort,
    teamRecord: primeTierShort,
    teamLink: primeStats.prime?.api_meta?.prime_league_link || null,
    matchDay: null,
    matchLink: null,
    enemy: "Gegner offen",
    enemyTag: "OPP",
    enemyLogo: null,
    enemyLink: null,
    beginISO: null,
    dateFormatted: "DEMNÄCHST",
    timeFormatted: "--:--",
    dateFull: "Prime League Spieltag",
    confirmed: false,
    confirmedLabel: "Unbestätigt",
    starters: fallbackStarters,
    isScheduled: false
  };
