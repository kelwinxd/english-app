import { apiGet, apiPost } from '@/lib/api';
import type { Mission, MissionCheck, MissionEvaluation } from './types';

export function fetchMissions(scenarioId: string): Promise<{ missions: Mission[] }> {
  return apiGet(`/scenarios/${encodeURIComponent(scenarioId)}/missions`);
}

export function startMission(
  missionId: string,
  conversationId: string,
): Promise<{ runId: string; conversationId: string; mission: Mission; checks: MissionCheck[] }> {
  return apiPost(`/missions/${encodeURIComponent(missionId)}/start`, { conversationId });
}

export function endMission(
  runId: string,
): Promise<{ outcome: 'completed' | 'failed'; evaluation: MissionEvaluation }> {
  return apiPost(`/missions/${encodeURIComponent(runId)}/end`, {});
}

export function abandonMission(runId: string): Promise<{ outcome: string }> {
  return apiPost(`/missions/${encodeURIComponent(runId)}/abandon`, {});
}
