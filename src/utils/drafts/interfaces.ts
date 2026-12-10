import { ValueOf } from "@/types/interfaces";
import { DRAFT_STATE } from "./constants";
import { Draft, DraftHistory, Game, GameInvitation, DraftResetRequest, DraftReadyCheck } from "@/types/database.types";

export type DraftState = ValueOf<typeof DRAFT_STATE>;

export type DraftWithRelations = Draft & {
  game?: Game
  invitation?: GameInvitation
  /** Latest invitation per invitee; multiplayer games have one per invited player */
  invitations?: GameInvitation[]
  resetRequest?: DraftResetRequest
  readyCheck?: DraftReadyCheck
}

export interface OptimisticDraftUpdateInput {
  draft: Draft
  cardId: string
  companionCardId?: string
  bringsWithCardId?: string
  bringsWithCost?: number
  playerId: string
  timestamp?: string
  /** When set with cardCostById, next turn matches server pickCard logic */
  playerAllowedPoints?: number
  cardCostById?: Map<string, number>
  /** 1v1 rulebook opening: hold second player's turn after their divinity */
  rulebookDraftSequence?: boolean
}

export interface OptimisticDraftUpdateResult {
  draft_history: DraftHistory
  current_turn_user_id: string
  turn_index?: number
}