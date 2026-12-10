import { CARD_CLASS, CARD_ORIGIN, CARD_TYPES, GAME_STATUS, SESSION_STATUS, DRAFT_STATUS, GAME_INVITATION_STATUS, DRAFT_RESET_REQUEST_STATUS, DRAFT_READY_CHECK_STATUS, FRIENDSHIP_STATUS, WIN_CONDITION, MAP_TYPE, MAP_SIDE, GAME_MODE, TEAM, BAN_MODE } from "./constants"
import { ValueOf } from "./interfaces"

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Statistics = {
  wins: number
  losses: number
  total_games: number
  longest_win_streak: number
  longest_loss_streak: number
}

export type UserProfile = {
  id: string
  email: string
  display_name: string
  avatar_url: string
  created_at: string
  updated_at: string
  statistics: Statistics
  /** Owned expansions; null means the user owns every expansion. */
  owned_origins: CardOrigin[] | null
  /** Card IDs banned from drafts this user creates. */
  excluded_card_ids: string[]
}

export type GameMode = ValueOf<typeof GAME_MODE>
export type BanMode = ValueOf<typeof BAN_MODE>
export type Team = ValueOf<typeof TEAM>
/** user id -> team, only set for team modes */
export type PlayerTeams = Record<string, Team>
/** user id -> session score, only set for multiplayer modes */
export type PlayerScores = Record<string, number>

export type FriendshipStatus = ValueOf<typeof FRIENDSHIP_STATUS>

export type Friendship = {
  id: string
  user_id: string
  friend_id: string
  status: FriendshipStatus
  created_at: string
  updated_at: string
}

export type GameInvitationStatus = ValueOf<typeof GAME_INVITATION_STATUS>

export type GameInvitation = {
  id: string
  game_id: string
  session_id: string
  inviter_id: string
  invitee_id: string
  status: GameInvitationStatus
  message: string | null
  created_at: string
  updated_at: string
  responded_at: string | null
}

export type DraftResetRequestStatus = ValueOf<typeof DRAFT_RESET_REQUEST_STATUS>

export type DraftResetRequest = {
  id: string
  draft_id: string
  game_id: string
  requester_id: string
  /** Only set for 1v1; multiplayer uses required_approver_ids */
  opponent_id: string | null
  required_approver_ids?: string[]
  approved_ids?: string[]
  status: DraftResetRequestStatus
  created_at: string
  updated_at: string
  responded_at: string | null
}

export type DraftReadyCheckStatus = ValueOf<typeof DRAFT_READY_CHECK_STATUS>

export type DraftReadyCheck = {
  id: string
  draft_id: string
  game_id: string
  first_player_id: string
  second_player_id: string | null
  ready_player_ids?: string[]
  status: DraftReadyCheckStatus
  created_at: string
  updated_at: string
}



export type CardType = ValueOf<typeof CARD_TYPES>;
export type CardClass = ValueOf<typeof CARD_CLASS>;
export type CardOrigin = ValueOf<typeof CARD_ORIGIN>;
export type MapType = ValueOf<typeof MAP_TYPE>;
export type GameMap = {
  id: string
  name: string
  image_url: string
  origin: CardOrigin
  map_type: MapType[] | null
  created_at: string
}

export type CardExtra = {
  brings?: string    // UUID of companion unit this card brings (free, auto-added)
  dependOn?: string  // UUID of parent unit this card depends on
  bringsWith?: { id: string; cost: number }  // optional unit brought at a modified cost
}

export type Card = {
  id: string
  unit_name: string
  unit_type: CardType;
  cost: number
  amount_of_card_activations: number
  strategic_value: number
  talents: string[]
  class: CardClass[]
  origin: CardOrigin | null
  image_url: string
  extra: CardExtra | null
  created_at: string
  updated_at: string
}

export type SessionStatus = ValueOf<typeof SESSION_STATUS>;

export type Session = {
  id: string
  player1_id: string
  player2_id: string
  player1_session_score: number
  player2_session_score: number
  status: SessionStatus
  error_message: string | null
  game_list: string[] | null
  mode?: GameMode
  player_ids?: string[]
  player_teams?: PlayerTeams | null
  player_scores?: PlayerScores | null
  created_at: string
  updated_at: string
  finished_at: string | null
}


export type GameStatus = ValueOf<typeof GAME_STATUS>;

export type DraftSettings = {
  user_allowed_points: number
  draft_size: number
  gods_amount: number
  titans_amount: number
  troop_attachment_amount: number
  origins: (CardOrigin | "all")[]
  maps: (string | "all")[]
  /** Missing in games created before ban lists, which means no bans. */
  excluded_card_ids?: string[]
  ban_mode?: BanMode
  /** 1v1 only. Missing/false = normal alternating picks. */
  rulebook_draft_sequence?: boolean
}

export type WinCondition = ValueOf<typeof WIN_CONDITION>;

export type Game = {
  id: string
  session_id: string
  game_number: number
  status: GameStatus
  winner_id: string | null
  /** Set for multiplayer results; winner_id still holds the first winner */
  winner_ids?: string[] | null
  draft_id: string | null
  created_by: string
  draft_settings: DraftSettings
  map_id: string | null
  created_at: string
  updated_at: string
  finished_at: string | null
  win_condition: WinCondition | null
}

export type DraftStatus = ValueOf<typeof DRAFT_STATUS>;

export type DraftPick = {
  card_id: string
  player_id: string
  pick_number: number
  timestamp: string
  auto?: boolean           // true for companion units auto-added when parent is picked
  cost_override?: number   // overridden cost for special-case units brought at modified cost
}

export type DraftHistory = {
  picks: DraftPick[]
  initial_roll?: {
    player1_roll: number
    player2_roll: number
  }
}

export type SharedDraftArmyEntry = {
  team?: Team | null
  card_ids: string[]
}

export type InitialRoll = {
  userID: string
  roll: number
}

export type MapSide = ValueOf<typeof MAP_SIDE>

export type SharedDraftArmy = {
  player1_card_ids: string[]
  player2_card_ids: string[]
}

export type SharedDraft = {
  id: string
  slug: string
  title: string
  player1_card_ids: string[]
  player2_card_ids: string[]
  map_id: string | null
  map_side: MapSide | null
  mode?: GameMode
  /** All armies in seat order; legacy columns hold the first two */
  armies?: SharedDraftArmyEntry[] | null
  /** Draft the snapshot was published from. Never returned to share page visitors */
  source_draft_id?: string | null
  /** Picks with player_id replaced by seat labels (A..D) */
  draft_history?: Json | null
  draft_pool?: string[] | null
  created_at: string
  updated_at: string
}

export type SharedDraftRow = SharedDraft

export type Draft = {
  id: string
  game_id: string
  player1_id: string
  player2_id: string
  initial_roll: InitialRoll[] | null
  draft_status: DraftStatus
  draft_history: Json | null
  current_turn_user_id: string
  created_at: string
  updated_at: string
  draft_pool: string[]
  map_id: string | null
  map_side: MapSide | null
  mode?: GameMode
  /** All participants; player1_id/player2_id stay populated for 1v1 compatibility */
  player_ids?: string[]
  player_teams?: PlayerTeams | null
  /** Seats A..D. Only used by multiplayer modes */
  turn_order?: string[] | null
  /** Position in the pick sequence. Only used by multiplayer modes */
  turn_index?: number
}

export type Database = {
  public: {
    Tables: {
      users: {
        Row: UserProfile
        Insert: Omit<UserProfile, 'id' | 'created_at' | 'updated_at' | 'statistics'> & {
          statistics?: Json
        }
        Update: Partial<Omit<UserProfile, 'id' | 'created_at' | 'updated_at' | 'statistics'>> & {
          statistics?: Json
        }
      }
      friendships: {
        Row: Friendship
        Insert: Omit<Friendship, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Friendship, 'id' | 'created_at' | 'updated_at'>>
      }
      cards: {
        Row: Card
        Insert: Omit<Card, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Card, 'id' | 'created_at' | 'updated_at'>>
      }
      sessions: {
        Row: Session
        Insert: Omit<Session, 'id' | 'created_at' | 'updated_at'> & {
          game_list?: Json
        }
        Update: Partial<Omit<Session, 'id' | 'created_at' | 'updated_at'>> & {
          game_list?: Json
        }
      }
      games: {
        Row: Game
        Insert: Omit<Game, 'id' | 'created_at' | 'updated_at'> & {
          draft_settings?: Json
        }
        Update: Partial<Omit<Game, 'id' | 'created_at' | 'updated_at'>> & {
          draft_settings?: Json
        }
      }
      drafts: {
        Row: Draft
        Insert: Omit<Draft, 'id' | 'created_at' | 'updated_at'> & {
          initial_roll?: InitialRoll[]
          draft_history?: Json | DraftHistory
        }
        Update: Partial<Omit<Draft, 'id' | 'created_at' | 'updated_at'>> & {
          initial_roll?: InitialRoll[]
          draft_history?: Json | DraftHistory
        }
      }
      game_invitations: {
        Row: GameInvitation
        Insert: Omit<GameInvitation, 'id' | 'created_at' | 'updated_at' | 'responded_at'>
        Update: Partial<Omit<GameInvitation, 'id' | 'created_at' | 'updated_at'>>
      }
      draft_reset_requests: {
        Row: DraftResetRequest
        Insert: Omit<DraftResetRequest, 'id' | 'created_at' | 'updated_at' | 'responded_at'>
        Update: Partial<Omit<DraftResetRequest, 'id' | 'created_at' | 'updated_at'>>
      }
      draft_ready_checks: {
        Row: DraftReadyCheck
        Insert: DraftReadyCheckInsert
        Update: DraftReadyCheckUpdate
      }
      maps: {
        Row: GameMap
        Insert: Omit<GameMap, 'created_at'>
        Update: Partial<Omit<GameMap, 'created_at'>>
      }
      shared_drafts: {
        Row: SharedDraftRow
        Insert: Omit<SharedDraftRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<SharedDraftRow, 'id' | 'created_at' | 'updated_at'>>
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}

export type UserSubset = Pick<UserProfile, 'id' | 'email' | 'display_name' | 'avatar_url'>;

// Helper types for type-safe database operations
export type UserInsert = Omit<UserProfile, 'id' | 'created_at' | 'updated_at'>
export type UserUpdate = Partial<Omit<UserProfile, 'id' | 'created_at' | 'updated_at'>>
export type FriendshipInsert = Omit<Friendship, 'id' | 'created_at' | 'updated_at'>
export type FriendshipUpdate = Partial<Omit<Friendship, 'id' | 'created_at' | 'updated_at'>>
export type CardInsert = Omit<Card, 'id' | 'created_at' | 'updated_at'>
export type CardUpdate = Partial<Omit<Card, 'id' | 'created_at' | 'updated_at'>>
export type SessionInsert = Omit<Session, 'id' | 'created_at' | 'updated_at'> & {
  game_list?: Json
}
export type SessionUpdate = Partial<Omit<Session, 'id' | 'created_at' | 'updated_at'>> & {
  game_list?: Json
}
export type GameInsert = Omit<Game, 'id' | 'created_at' | 'updated_at'> & {
  draft_settings?: Json
}
export type GameUpdate = Partial<Omit<Game, 'id' | 'created_at' | 'updated_at'>> & {
  draft_settings?: Json
}
export type DraftInsert = Omit<Draft, 'id' | 'created_at' | 'updated_at'> & {
  initial_roll?: InitialRoll[]
  draft_history?: Json | DraftHistory
}
export type DraftUpdate = Partial<Omit<Draft, 'id' | 'created_at' | 'updated_at'>> & {
  initial_roll?: InitialRoll[]
  draft_history?: Json | DraftHistory
}
export type GameInvitationInsert = Omit<GameInvitation, 'id' | 'created_at' | 'updated_at' | 'responded_at'>
export type GameInvitationUpdate = Partial<Omit<GameInvitation, 'id' | 'created_at' | 'updated_at'>>
export type DraftResetRequestInsert = Omit<DraftResetRequest, 'id' | 'created_at' | 'updated_at' | 'responded_at'>
export type DraftResetRequestUpdate = Partial<Omit<DraftResetRequest, 'id' | 'created_at' | 'updated_at'>>
export type DraftReadyCheckInsert = Omit<DraftReadyCheck, 'id' | 'created_at' | 'updated_at'>
export type DraftReadyCheckUpdate = Partial<Omit<DraftReadyCheck, 'id' | 'created_at' | 'updated_at'>>
export type GameMapInsert = Omit<GameMap, 'created_at'>
export type GameMapUpdate = Partial<Omit<GameMap, 'created_at'>>
export type SharedDraftInsert = Omit<SharedDraftRow, 'id' | 'created_at' | 'updated_at'>
export type SharedDraftUpdate = Partial<Omit<SharedDraftRow, 'id' | 'created_at' | 'updated_at'>>
